import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LruCache, makeCacheStore } from '../src/lru.js';
import { createSafeLogger, redactString } from '../src/logger.js';
import { createReconnectPolicy, classifyDisconnect } from '../src/reconnect.js';
import { GroupMetadataCache } from '../src/group-cache.js';
import { MessageStore } from '../src/store.js';
import { AlbumCache } from '../src/album.js';
import { detectViewOnceUnavailable } from '../src/viewonce.js';
import { createLidResolver, normalizeJid } from '../src/lid.js';
import { resolveWaVersion, pickNewestVersion } from '../src/version.js';
import { panelBotPreset } from '../src/preset.js';
import { ChatPacer } from '../src/pacer.js';
import { BIZ_NODE_V9, sendInteractive, ctaUrlContent, normalizeInteractiveContent } from '../src/interactive.js';
import { buildSocketConfig } from '../src/config.js';
import { attachForkFeatures } from '../src/attach.js';

test('LRU respeita teto e TTL', () => {
  let now = 0;
  const c = new LruCache({ max: 2, ttlMs: 100, now: () => now });
  c.set('a', 1); c.set('b', 2); c.get('a'); c.set('c', 3);
  assert.equal(c.get('b'), undefined); // b era o menos recente
  assert.equal(c.get('a'), 1);
  now = 200;
  assert.equal(c.get('a'), undefined); // expirou
  const store = makeCacheStore({ max: 1 });
  store.set('x', 9); store.set('y', 10);
  assert.equal(store.get('x'), undefined);
  assert.equal(store.get('y'), 10);
});

test('logger redige número, JID e segredo', () => {
  const out = redactString('falha 5511999998888@s.whatsapp.net token=abc123 Bearer xyz.123 tel +5511988887777');
  assert.ok(!out.includes('5511999998888'));
  assert.ok(!out.includes('abc123'));
  assert.ok(!out.includes('xyz.123'));
  assert.ok(!out.includes('5511988887777'));
  assert.ok(out.includes('***8888@s.whatsapp.net'));
  const lines = [];
  const log = createSafeLogger({ level: 'warn', sink: (l, p) => lines.push([l, p]) });
  log.info('não deve sair');
  log.warn({ jid: '5511999998888@lid', apiKey: 'segredo' });
  assert.equal(lines.length, 1);
  assert.ok(!JSON.stringify(lines).includes('segredo'));
  assert.ok(!JSON.stringify(lines).includes('5511999998888'));
  // mediaKey/directPath (GHSA-pp2h-42hr-fw78 da base 7.3.1): string e objeto
  const mk = redactString('history mediaKey=abcDEF123+/= directPath=/v/t62/segredo');
  assert.ok(!mk.includes('abcDEF123'));
  assert.ok(!mk.includes('/v/t62/segredo'));
  log.warn({ mediaKey: 'chave-secreta', directPath: '/v/t62/outro', msg: 'ok' });
  assert.ok(!JSON.stringify(lines).includes('chave-secreta'));
  assert.ok(!JSON.stringify(lines).includes('/v/t62/outro'));
});

test('reconexão: fatal para, 515 imediato, backoff com teto', () => {
  const policy = createReconnectPolicy({ random: () => 0.5 }); // jitter zero
  for (const code of [401, 403, 411, 440]) {
    assert.equal(classifyDisconnect(code), 'fatal');
    assert.equal(policy({ statusCode: code, attempt: 1 }), false);
  }
  assert.equal(policy({ statusCode: 515, attempt: 1 }), 0);
  assert.equal(policy({ statusCode: 408, attempt: 1 }), 1000);
  assert.equal(policy({ statusCode: 408, attempt: 3 }), 4000);
  assert.equal(policy({ statusCode: 408, attempt: 30 }), 60000); // teto
});

test('cache de grupo: single-flight, invalidação, callback do usuário manda', async () => {
  let fetches = 0;
  const cache = new GroupMetadataCache({});
  cache.bindFetch(async (jid) => { fetches++; return { id: jid, subject: 'G' }; });
  const [a, b, c] = await Promise.all([cache.get('1@g.us'), cache.get('1@g.us'), cache.get('1@g.us')]);
  assert.equal(fetches, 1);
  assert.equal(a.subject, 'G'); assert.equal(b, a); assert.equal(c, a);
  await cache.get('1@g.us');
  assert.equal(fetches, 1); // serviu do cache
  cache.handleParticipantsUpdate({ id: '1@g.us' });
  await cache.get('1@g.us');
  assert.equal(fetches, 2); // invalidou e buscou de novo

  const mine = new GroupMetadataCache({ userCallback: async () => ({ id: 'x', subject: 'meu' }) });
  mine.bindFetch(async () => { throw new Error('não devia buscar'); });
  assert.equal((await mine.get('1@g.us')).subject, 'meu');
});

test('store fiado no getMessage respeita fromMe e teto', async () => {
  const store = new MessageStore({ maxMessages: 2 });
  store.indexMessage({ key: { remoteJid: 'a@s.whatsapp.net', id: '1', fromMe: true }, message: { conversation: 'oi' } });
  assert.deepEqual(await store.getMessage({ remoteJid: 'a@s.whatsapp.net', id: '1', fromMe: true }), { conversation: 'oi' });
  assert.equal(await store.getMessage({ remoteJid: 'a@s.whatsapp.net', id: '1', fromMe: false }), undefined);
  store.indexMessage({ key: { remoteJid: 'a@s.whatsapp.net', id: '2', fromMe: true }, message: {} });
  store.indexMessage({ key: { remoteJid: 'a@s.whatsapp.net', id: '3', fromMe: true }, message: {} });
  assert.equal(await store.getMessage({ remoteJid: 'a@s.whatsapp.net', id: '1', fromMe: true }), undefined);
});

test('álbum: filhos por parent, ordem, status honesto, expiração', () => {
  let now = 0;
  const album = new AlbumCache({ ttlMs: 1000, now: () => now });
  const chat = '1@g.us';
  album.indexMessage({ key: { remoteJid: chat, id: 'pai' }, message: { albumMessage: { expectedImageCount: 2, expectedVideoCount: 0 } } });
  const child = (id, idx) => ({
    key: { remoteJid: chat, id },
    message: {
      imageMessage: { mediaKey: 'k' },
      messageContextInfo: { messageAssociation: { associationType: 1, parentMessageKey: { id: 'pai' }, messageIndex: idx } }
    }
  });
  album.indexMessage(child('f2', 1));
  let r = album.getAlbumMessages({ remoteJid: chat, id: 'pai' });
  assert.equal(r.status, 'partial');
  assert.equal(r.received, 1); assert.equal(r.expected, 2);
  album.indexMessage(child('f1', 0));
  album.indexMessage(child('f1', 0)); // duplicado não conta
  r = album.getAlbumMessages({ remoteJid: chat, id: 'pai' });
  assert.equal(r.status, 'complete');
  assert.deepEqual(r.messages.map((m) => m.key.id), ['f1', 'f2']);
  assert.equal(album.getAlbumMessages({ remoteJid: 'outro@g.us', id: 'pai' }).status, 'not-found');
  now = 2000;
  assert.equal(album.getAlbumMessages({ remoteJid: chat, id: 'pai' }).status, 'expired');
});

test('view-once indisponível detecta stub e ignora íntegra', () => {
  assert.equal(detectViewOnceUnavailable({ key: { id: '1', isViewOnce: true } }).reason, 'stub-sem-mensagem');
  assert.equal(detectViewOnceUnavailable({
    key: { id: '2' },
    message: { viewOnceMessageV2: { message: { imageMessage: {} } } }
  }).reason, 'envelope-sem-midia');
  assert.equal(detectViewOnceUnavailable({
    key: { id: '3' },
    message: { viewOnceMessageV2: { message: { imageMessage: { mediaKey: 'k' } } } }
  }), null);
  assert.equal(detectViewOnceUnavailable({ key: { id: '4' }, message: { conversation: 'oi' } }), null);
});

test('LID honesto: sem mapa não inventa número', async () => {
  const semMapa = createLidResolver(null);
  const r = await semMapa.resolve('123456789@lid');
  assert.equal(r.known, false); assert.equal(r.phone, null);
  const comMapa = createLidResolver({
    getPNForLID: async () => '5511999998888@s.whatsapp.net',
    getLIDForPN: async () => '123456789@lid'
  });
  const r2 = await comMapa.resolve('123456789:3@lid');
  assert.equal(r2.phone, '5511999998888');
  assert.equal(await comMapa.isSamePerson('123456789@lid', '5511999998888:1@s.whatsapp.net'), true);
  assert.equal(await semMapa.isSamePerson('123456789@lid', '5511999998888@s.whatsapp.net'), false);
  assert.equal(normalizeJid('5511:12@s.whatsapp.net'), '5511@s.whatsapp.net');
});

test('versão WA nunca regride, nem com busca velha', async () => {
  assert.deepEqual(pickNewestVersion([[2, 3000, 1], [2, 3000, 9], null, 'lixo']), [2, 3000, 9]);
  const dir = mkdtempSync(join(tmpdir(), 'fork-ver-'));
  const cacheFile = join(dir, 'versao.json');
  const v1 = await resolveWaVersion({ fallback: [2, 3000, 5], cacheFile, fetchLatest: async () => ({ version: [2, 3000, 9] }) });
  assert.deepEqual(v1, [2, 3000, 9]);
  const v2 = await resolveWaVersion({ fallback: [2, 3000, 5], cacheFile, fetchLatest: async () => ({ version: [2, 3000, 3] }) });
  assert.deepEqual(v2, [2, 3000, 9]); // busca regrediu, cache segura
  const v3 = await resolveWaVersion({ fallback: [2, 3000, 5], cacheFile, fetchLatest: async () => { throw new Error('sem rede'); } });
  assert.deepEqual(v3, [2, 3000, 9]);
});

test('preset bot de painel e respeito ao usuário', () => {
  const cfg = panelBotPreset({});
  assert.equal(cfg.syncFullHistory, false);
  assert.equal(cfg.markOnlineOnConnect, false);
  assert.equal(cfg.shouldIgnoreJid('status@broadcast'), true);
  assert.equal(cfg.shouldIgnoreJid('123@newsletter'), true);
  assert.equal(cfg.shouldIgnoreJid('5511@s.whatsapp.net'), false);
  assert.equal(cfg.shouldSyncHistoryMessage({ syncType: 0 }), true);
  assert.equal(cfg.shouldSyncHistoryMessage({ syncType: 2 }), false); // FULL fora
  const mine = panelBotPreset({ markOnlineOnConnect: true });
  assert.equal(mine.markOnlineOnConnect, true); // usuário vence
});

test('pacer serializa por chat e espaça envios', async () => {
  let now = 0;
  const sleeps = [];
  const pacer = new ChatPacer({
    minIntervalMs: 100, now: () => now,
    sleep: async (ms) => { sleeps.push(ms); now += ms; }
  });
  const order = [];
  await Promise.all([
    pacer.run('a@g.us', async () => order.push(1)),
    pacer.run('a@g.us', async () => order.push(2)),
    pacer.run('b@g.us', async () => order.push(3))
  ]);
  assert.deepEqual(order.filter((n) => n !== 3), [1, 2]);
  assert.ok(sleeps.includes(100));
});

test('botão interativo delega pro sendMessage oficial (base 7.3.0 já emite v="9")', async () => {
  assert.equal(BIZ_NODE_V9.content[0].content[0].attrs.v, '9');
  let sent = null;
  const sock = {
    user: { id: 'me@s.whatsapp.net' },
    sendMessage: async (jid, content, opts) => { sent = { jid, content, opts }; return { key: { id: 'MSG1' } }; }
  };
  const content = ctaUrlContent({ title: 'Menu', body: 'oi', footer: 'rodapé', buttonText: 'Abrir', url: 'https://exemplo.com' });
  // formato da 7.3.0: body/footer string, botão tipado
  assert.equal(content.interactive.body, 'oi');
  assert.equal(content.interactive.footer, 'rodapé');
  assert.deepEqual(content.interactive.header, { title: 'Menu', subtitle: undefined });
  assert.deepEqual(content.interactive.nativeFlow.buttons[0],
    { type: 'cta_url', text: 'Abrir', url: 'https://exemplo.com', merchantUrl: 'https://exemplo.com' });
  // webview: formato provado em aparelho real (abre dentro do WhatsApp)
  const wv = ctaUrlContent({ body: 'oi', buttonText: 'Abrir', url: 'https://exemplo.com', webview: true });
  assert.deepEqual(wv.interactive.nativeFlow.buttons[0], { name: 'cta_url', params: {
    display_text: 'Abrir', url: 'https://exemplo.com', merchant_url: 'https://exemplo.com',
    webview_interaction: true, webview_presentation: 'full' } });
  const quoted = { key: { id: 'Q1' } };
  const out = await sendInteractive(sock, '1@g.us', content, { quoted });
  assert.equal(out.key.id, 'MSG1');
  assert.equal(sent.jid, '1@g.us');
  assert.equal(sent.opts.quoted, quoted);
  // formato antigo do fork (body/footer { text }) é normalizado
  const legacy = { interactive: {
    header: { title: 'T', hasMediaAttachment: false },
    body: { text: 'corpo' }, footer: { text: 'pé' },
    nativeFlow: { buttons: [{ name: 'cta_url', buttonParamsJson: '{}' }], messageVersion: 1 }
  } };
  const norm = normalizeInteractiveContent(legacy);
  assert.equal(norm.interactive.body, 'corpo');
  assert.equal(norm.interactive.footer, 'pé');
  assert.equal('hasMediaAttachment' in norm.interactive.header, false);
  await sendInteractive(sock, '1@g.us', legacy, {});
  assert.equal(sent.content.interactive.body, 'corpo');
  // compatibilidade: socket sem sendMessage relaya com o nó v="9"
  let relayed = null;
  const relaySock = {
    user: { id: 'me@s.whatsapp.net' },
    waUploadToServer: async () => {},
    relayMessage: async (jid, message, opts) => { relayed = { jid, message, opts }; }
  };
  const generateWAMessage = async (jid, c) => ({ key: { id: 'MSG2', remoteJid: jid }, message: { interactiveMessage: c } });
  await sendInteractive(relaySock, '1@g.us', content, {}, { generateWAMessage });
  assert.equal(relayed.opts.messageId, 'MSG2');
  assert.equal(relayed.opts.additionalNodes[0].content[0].content[0].attrs.v, '9');
});

test('buildSocketConfig liga padrão certo e respeita opt-out', async () => {
  const { config, groupCache, store } = buildSocketConfig({ auth: {} }, { preset: 'panel-bot' });
  assert.equal(config.autoConnect, false);
  assert.equal(typeof config.reconnect, 'function');
  assert.equal(config.syncFullHistory, false);
  assert.equal(typeof config.cachedGroupMetadata, 'function');
  assert.equal(typeof config.getMessage, 'function');
  assert.ok(config.msgRetryCounterCache.get);
  assert.deepEqual(config.transactionOpts, { maxCommitRetries: 10, delayBetweenTriesMs: 3000 });
  const partial = buildSocketConfig({ transactionOpts: { maxCommitRetries: 3 } }, {});
  assert.deepEqual(partial.config.transactionOpts, { maxCommitRetries: 3, delayBetweenTriesMs: 3000 });
  const off = buildSocketConfig({ autoConnect: true }, {});
  assert.equal(off.config.autoConnect, true); // modo compatível
  const noReconnect = buildSocketConfig({}, { reconnect: false });
  assert.equal(noReconnect.config.autoConnect, undefined);
  assert.ok(groupCache && store);
});

test('attach: indexa mensagens, álbum e view-once via eventos', async () => {
  const { groupCache, store, album } = buildSocketConfig({}, {});
  const stubs = [];
  const sock = {
    ev: new EventEmitter(),
    user: { id: 'me@s.whatsapp.net' },
    groupMetadata: async (jid) => ({ id: jid, subject: 'Grupo' }),
    sendMessage: async () => ({})
  };
  attachForkFeatures(sock, {
    groupCache, store, album,
    onViewOnceUnavailable: (s) => stubs.push(s),
    generateWAMessage: async () => ({ key: { id: 'x' }, message: {} })
  });
  sock.ev.emit('messages.upsert', {
    messages: [
      { key: { remoteJid: '1@g.us', id: 'pai', fromMe: false }, message: { albumMessage: { expectedImageCount: 1 } } },
      {
        key: { remoteJid: '1@g.us', id: 'f1', fromMe: false },
        message: { imageMessage: { mediaKey: 'k' }, messageContextInfo: { messageAssociation: { associationType: 1, parentMessageKey: { id: 'pai' } } } }
      },
      { key: { remoteJid: '1@g.us', id: 'vo', isViewOnce: true } }
    ]
  });
  assert.equal(sock.getAlbumMessages({ remoteJid: '1@g.us', id: 'pai' }).status, 'complete');
  assert.equal(stubs.length, 1);
  assert.equal((await groupCache.get('1@g.us')).subject, 'Grupo');
  sock.ev.emit('groups.update', [{ id: '1@g.us' }]);
  assert.equal(groupCache.size, 0);
  assert.equal(sock.fork.health().storeSize >= 2, true);
});

test('caches.max alcança callOfferCache e mediaCache', () => {
  const padrao = buildSocketConfig({}, {}).config;
  assert.equal(padrao.callOfferCache._lru.max, 200);
  assert.equal(padrao.mediaCache._lru.max, 200);
  assert.equal(padrao.msgRetryCounterCache._lru.max, 1000);
  const ajustado = buildSocketConfig({}, { caches: { max: 42 } }).config;
  for (const nome of ['msgRetryCounterCache', 'userDevicesCache', 'callOfferCache',
    'placeholderResendCache', 'mediaCache', 'scheduledMessageCache']) {
    assert.equal(ajustado[nome]._lru.max, 42, nome);
  }
});

test('bindings iniciais do logger seguro passam pela redação', () => {
  const linhas = [];
  const log = createSafeLogger({
    level: 'info',
    sink: (nivel, payload) => linhas.push(payload),
    bindings: { dono: '5511999991234@s.whatsapp.net', apiKey: 'segredo' }
  });
  log.info('oi');
  assert.equal(linhas[0].dono, '***1234@s.whatsapp.net');
  assert.equal(linhas[0].apiKey, '***');
});

import { extractChannelInvite, channelJidFromMexResult, resolveChannelJid } from '../src/newsletter.js';
import { SeenMessages } from '../src/dedupe.js';
import { detectDecryptStub, classifyDecryptError } from '../src/decrypt.js';
import { createLidResolver as criarLid } from '../src/lid.js';

test('canal por link: extrai convite e resolve com fallback MEX (#3174)', async () => {
  assert.equal(extractChannelInvite('https://whatsapp.com/channel/0029Vb9Sh8BB4hdb2umDP93p'), '0029Vb9Sh8BB4hdb2umDP93p');
  assert.equal(extractChannelInvite('oi'), null);
  const binario = { content: [{ tag: 'result', content: Buffer.from('\x04lixo120363123456789012@newsletterfim', 'latin1') }] };
  assert.equal(channelJidFromMexResult(binario), '120363123456789012@newsletter');
  const json = { content: [{ tag: 'result', content: JSON.stringify({ data: { xwa2_newsletter: { id: '120363999999999999' } } }) }] };
  assert.equal(channelJidFromMexResult(json), '120363999999999999@newsletter');
  // oficial retorna null (bug relatado) -> MEX manual resolve
  const sock = {
    newsletterMetadata: async () => null,
    generateMessageTag: () => 'tag1',
    query: async (node) => {
      assert.equal(node.content[0].attrs.query_id, '123');
      return binario;
    }
  };
  assert.equal(await resolveChannelJid(sock, 'https://whatsapp.com/channel/0029Vb9Sh8BB4hdb2umDP93p', { queryId: '123' }),
    '120363123456789012@newsletter');
  // sem query_id não chuta
  assert.equal(await resolveChannelJid(sock, 'https://whatsapp.com/channel/0029Vb9Sh8BB4hdb2umDP93p'), null);
  assert.equal(await resolveChannelJid(sock, '120363111111111111@newsletter'), '120363111111111111@newsletter');
});

test('dedupe: reentrega da mesma mensagem é duplicada, outro chat não', () => {
  const seen = new SeenMessages({ max: 10 });
  const msg = { key: { remoteJid: '1@g.us', participant: '2@s.whatsapp.net', id: 'ABC', fromMe: false } };
  assert.equal(seen.isDuplicate(msg), false);
  assert.equal(seen.isDuplicate({ key: { ...msg.key, fromMe: true } }), true);
  assert.equal(seen.isDuplicate({ key: { ...msg.key, remoteJid: '3@g.us' } }), false);
  assert.equal(seen.filter([msg, { key: { remoteJid: '1@g.us', id: 'XYZ' } }]).length, 1);
  assert.equal(seen.isDuplicate({}), false);
});

test('463 restricted: espera longa crescente, não martela nem desiste', () => {
  assert.equal(classifyDisconnect(463), 'restricted');
  let avisou = 0;
  const policy = createReconnectPolicy({ random: () => 0.5, onRestricted: () => avisou++ });
  const d1 = policy({ statusCode: 463, attempt: 1, isLoggedIn: true });
  const d2 = policy({ statusCode: 463, attempt: 2, isLoggedIn: true });
  assert.ok(d1 >= 5 * 60_000 && d2 > d1 && d2 <= 30 * 60_000);
  assert.equal(avisou, 2);
});

test('isMe: compara número e LID do próprio bot, sem chutar', async () => {
  const lid = criarLid(null, () => ({ id: '5511999998888:3@s.whatsapp.net', lid: '123456789@lid' }));
  assert.equal(await lid.isMe('5511999998888@s.whatsapp.net'), true);
  assert.equal(await lid.isMe('123456789:1@lid'), true);
  assert.equal(await lid.isMe('5511000000000@s.whatsapp.net'), false);
  const semSelf = criarLid(null, () => undefined);
  assert.equal(await semSelf.isMe('5511999998888@s.whatsapp.net'), false);
});

test('decrypt stub: BadMac novo e Bad MAC antigo, mensagem normal passa', () => {
  assert.equal(classifyDecryptError('Session error: Bad MAC'), 'bad-mac');
  assert.equal(classifyDecryptError('BadMac'), 'bad-mac');
  assert.equal(classifyDecryptError('No matching sessions found'), 'no-session');
  const stub = detectDecryptStub({ messageStubType: 2, messageStubParameters: ['BadMac'],
    key: { remoteJid: '1@g.us', participant: '2@lid', id: 'X' } });
  assert.equal(stub.type, 'bad-mac');
  assert.equal(stub.participant, '2@lid');
  assert.equal(detectDecryptStub({ message: { conversation: 'oi' }, key: { id: 'Y' } }), null);
});

import { createSessionRefresher } from '../src/session-refresh.js';
test('refreshSession: força assertSessions uma vez, freio de cooldown e single-flight', async () => {
  let calls = 0; let t = 1_000_000;
  const sock = { assertSessions: async (jids, force) => { calls++; assert.deepEqual(jids, ['123@lid']); assert.equal(force, true); return true; } };
  const { refreshSession } = createSessionRefresher(sock, { cooldownMs: 60_000, now: () => t });
  assert.deepEqual(await refreshSession('123@lid'), { refreshed: true, ok: true });
  const again = await refreshSession('123@lid');
  assert.equal(again.refreshed, false); assert.equal(again.reason, 'cooldown'); assert.equal(calls, 1);
  t += 61_000;
  assert.equal((await refreshSession('123@lid')).refreshed, true); assert.equal(calls, 2);
  await assert.rejects(() => refreshSession('sem-arroba'), TypeError);
  await assert.rejects(() => createSessionRefresher({}).refreshSession('1@lid'), /assertSessions/);
});
