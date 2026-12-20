import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';

import {
  createPairingHelper,
  normalizePairingConfig,
  normalizePairingPhoneNumber,
  formatPairingCode,
  validateCustomPairingCode,
  explainPairingError,
  printQrToTerminal,
  PairingError
} from '../src/pairing.js';
import { createReconnectPolicy } from '../src/reconnect.js';

function mockSock({ registered = false } = {}) {
  const ev = new EventEmitter();
  const calls = [];
  return {
    ev,
    calls,
    authState: { creds: { registered } },
    user: registered ? { id: '5511999999999:1@s.whatsapp.net' } : undefined,
    async requestPairingCode(phone, custom) {
      calls.push([phone, custom]);
      return custom || 'ABCD1234';
    }
  };
}

test('número: normaliza formatos reais e rejeita o que não dá pra confiar', () => {
  assert.equal(normalizePairingPhoneNumber('+55 (11) 99999-9999').phone, '5511999999999');
  assert.equal(normalizePairingPhoneNumber('005511999999999').phone, '5511999999999');
  const trunk = normalizePairingPhoneNumber('011999999999');
  assert.equal(trunk.phone, '5511999999999');
  assert.ok(trunk.warnings.length >= 1);
  assert.equal(normalizePairingPhoneNumber('14155552671').phone, '14155552671');
  const sem9 = normalizePairingPhoneNumber('551199999999');
  assert.ok(sem9.warnings.some((w) => w.includes('falta o 9')));
  for (const bad of ['', '123', '55119999999999', '5501999999999', '0abc']) {
    assert.throws(() => normalizePairingPhoneNumber(bad), PairingError, bad);
  }
});

test('código: formata XXXX-XXXX e valida personalizado', () => {
  assert.equal(formatPairingCode('abcd1234'), 'ABCD-1234');
  assert.equal(validateCustomPairingCode('abcd-1234'), 'ABCD1234');
  assert.equal(validateCustomPairingCode(undefined), undefined);
  assert.throws(() => validateCustomPairingCode('curto'), PairingError);
});

test('erro traduzido: 515 não é erro, 408/400/429 têm causa em português', () => {
  assert.match(explainPairingError(515).explanation, /esperado/);
  assert.match(explainPairingError(408).explanation, /QRs acabaram/);
  assert.match(explainPairingError(new Error('bad-request')).explanation, /recusou/);
  assert.match(explainPairingError(new Error('rate-overlimit')).explanation, /Limite/);
  assert.match(explainPairingError(401).explanation, /pareie de novo/);
});

test('QR no terminal: usa qrcode-terminal se existir, senão devolve false', async () => {
  let printed = '';
  const ok = await printQrToTerminal('qr-data', {
    importer: async () => ({ default: { generate: (qr, opts, cb) => cb(`QR:${qr}`) } }),
    write: (s) => { printed += s; }
  });
  assert.equal(ok, true);
  assert.match(printed, /QR:qr-data/);
  const missing = await printQrToTerminal('qr-data', {
    importer: async () => { throw new Error('not found'); }
  });
  assert.equal(missing, false);
});

test('helper: estados QR → pareado → 515 → open, sem vazar listener no dispose', async () => {
  const sock = mockSock();
  const states = [];
  const rendered = [];
  const pairing = createPairingHelper(sock, {
    onState: (s) => states.push(s.status),
    renderQr: (qr) => rendered.push(qr)
  });
  assert.equal(pairing.state.status, 'waiting-qr');
  sock.ev.emit('connection.update', { qr: 'qr-1' });
  sock.ev.emit('connection.update', { qr: 'qr-2' });
  assert.equal(pairing.qrCount, 2);
  assert.equal(pairing.state.expiresInMs, 20_000); // seguintes: 20s
  assert.deepEqual(rendered, ['qr-1', 'qr-2']);
  sock.ev.emit('connection.update', { isNewLogin: true, qr: undefined });
  sock.ev.emit('connection.update', {
    connection: 'close',
    lastDisconnect: { error: { output: { statusCode: 515 } } }
  });
  sock.ev.emit('connection.update', { connection: 'open' });
  assert.deepEqual(states, ['qr', 'qr', 'paired', 'restarting', 'open']);
  pairing.dispose();
  assert.equal(sock.ev.listenerCount('connection.update'), 0);
  sock.ev.emit('connection.update', { qr: 'qr-3' });
  assert.equal(pairing.qrCount, 2); // dispose desligou de verdade
});

test('helper: código espera o 1º QR, normaliza número e é single-flight', async () => {
  const sock = mockSock();
  const pairing = createPairingHelper(sock, { readyTimeoutMs: 1000 });
  const p1 = pairing.requestCode('+55 (11) 99999-9999');
  const p2 = pairing.requestCode('+55 (11) 99999-9999');
  assert.equal(sock.calls.length, 0); // ainda não pediu: espera prontidão
  sock.ev.emit('connection.update', { qr: 'qr-1' });
  const [c1, c2] = await Promise.all([p1, p2]);
  assert.equal(c1, 'ABCD-1234');
  assert.equal(c2, 'ABCD-1234');
  assert.deepEqual(sock.calls, [['5511999999999', undefined]]); // uma chamada só
  assert.equal(pairing.state.status, 'code');
  assert.ok(!JSON.stringify(pairing.state).includes('5511999999999')); // número mascarado
  pairing.dispose();
});

test('helper: recusa do servidor vira PairingError traduzido; já pareado nem tenta', async () => {
  const sock = mockSock();
  sock.requestPairingCode = async () => {
    const e = new Error('bad-request');
    e.output = { statusCode: 400 };
    throw e;
  };
  const pairing = createPairingHelper(sock);
  sock.ev.emit('connection.update', { qr: 'qr-1' });
  await assert.rejects(pairing.requestCode('5511999999999'), (e) => {
    assert.ok(e instanceof PairingError);
    assert.match(e.message, /recusou/);
    return true;
  });
  pairing.dispose();

  const paired = createPairingHelper(mockSock({ registered: true }));
  await assert.rejects(paired.requestCode('5511999999999'), /já está pareado/);
  paired.dispose();
});

test('helper: limite de tentativas de código e expiração do código', async () => {
  const sock = mockSock();
  let timerFn = null;
  const pairing = createPairingHelper(sock, {
    maxCodeAttempts: 2,
    codeTtlMs: 1000,
    setTimeoutFn: (fn) => { timerFn = fn; return 1; },
    clearTimeoutFn: () => {}
  });
  sock.ev.emit('connection.update', { qr: 'qr-1' });
  await pairing.requestCode('5511999999999');
  assert.equal(pairing.state.status, 'code');
  timerFn(); // expira
  assert.equal(pairing.state.status, 'waiting-qr');
  await pairing.requestCode('5511999999999');
  await assert.rejects(pairing.requestCode('5511999999999'), /Limite de 2/);
  pairing.dispose();
});

test('reconexão no pareamento: QR esgotado não entra em loop, 515 reconecta já (com teto)', () => {
  const policy = createReconnectPolicy({ random: () => 0.5 });
  // QRs acabaram: 408 local, ainda não pareado → para (oficial faz igual).
  assert.equal(policy({ statusCode: 408, attempt: 1, initiatedBy: 'local', isLoggedIn: false }), false);
  // Queda de rede antes de parear também não gira sozinha.
  assert.equal(policy({ statusCode: 428, attempt: 1, initiatedBy: 'transport', isLoggedIn: false }), false);
  // 515 pós-pareamento: imediato nas primeiras, backoff se repetir.
  assert.equal(policy({ statusCode: 515, attempt: 1, initiatedBy: 'server', isLoggedIn: true }), 0);
  assert.equal(policy({ statusCode: 515, attempt: 2, initiatedBy: 'server', isLoggedIn: true }), 0);
  assert.ok(policy({ statusCode: 515, attempt: 3, initiatedBy: 'server', isLoggedIn: true }) > 0);
  // Já pareado, queda comum continua reconectando com backoff.
  assert.equal(policy({ statusCode: 408, attempt: 1, initiatedBy: 'transport', isLoggedIn: true }), 1000);
  // Fechamento local de socket pareado (disconnect) não reconecta.
  assert.equal(policy({ statusCode: 428, attempt: 1, initiatedBy: 'local', isLoggedIn: true }), false);
});

test('config declarativa: method code + customCode pede sozinho e passa o código ao oficial', async () => {
  const sock = mockSock();
  const codes = [];
  const pairing = createPairingHelper(sock, {
    method: 'code',
    phoneNumber: '+55 (11) 99999-9999',
    customCode: 'ab12-cd34',
    onCode: (code) => codes.push(code)
  });
  assert.deepEqual(pairing.config, { method: 'code', phoneMasked: '****9999', hasCustomCode: true });
  assert.equal(sock.calls.length, 0); // espera a conexão ficar pronta
  sock.ev.emit('connection.update', { qr: 'qr-1' });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(sock.calls, [['5511999999999', 'AB12CD34']]); // normalizado, 8 chars
  assert.deepEqual(codes, ['AB12-CD34']);
  assert.equal(pairing.state.status, 'code');
  pairing.dispose();
});

test('config declarativa: method code sem customCode = código aleatório do oficial', async () => {
  const sock = mockSock();
  const pairing = createPairingHelper(sock, { method: 'code', phoneNumber: '5511999999999' });
  sock.ev.emit('connection.update', { qr: 'qr-1' });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(sock.calls, [['5511999999999', undefined]]); // undefined = aleatório
  assert.equal(pairing.state.code, 'ABCD-1234');
  pairing.dispose();
});

test('config declarativa: method qr nunca pede código; onQr recebe o QR', async () => {
  const sock = mockSock();
  const qrs = [];
  const pairing = createPairingHelper(sock, { method: 'qr', onQr: (qr) => qrs.push(qr) });
  sock.ev.emit('connection.update', { qr: 'qr-1' });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(qrs, ['qr-1']);
  assert.equal(sock.calls.length, 0);
  pairing.dispose();
});

test('config inválida é recusada na criação, antes de falar com o servidor', () => {
  const sock = mockSock();
  // customCode fora do formato (oficial exige exatamente 8 chars)
  for (const bad of ['curto', 'longodemais9', 'AB12-CD!', 'AB12 CD']) {
    assert.throws(
      () => createPairingHelper(sock, { method: 'code', phoneNumber: '5511999999999', customCode: bad }),
      (e) => e instanceof PairingError && /exatamente 8/.test(e.message),
      bad
    );
  }
  assert.throws(() => createPairingHelper(sock, { method: 'code' }), /phoneNumber/);
  assert.throws(() => createPairingHelper(sock, { method: 'pombo' }), /method inválido/);
  // customCode guardado com method 'qr' é válido: só entra se pedirem código.
  assert.equal(normalizePairingConfig({ method: 'qr', customCode: 'ab12cd34' }).customCode, 'AB12CD34');
  assert.equal(sock.calls.length, 0); // nada foi pedido
  assert.deepEqual(normalizePairingConfig({}), { method: 'qr', phone: undefined, phoneWarnings: [], customCode: undefined });
});

test('requestCode sem argumentos usa a config; inválido manual também é recusado antes', async () => {
  const sock = mockSock({ registered: false });
  const pairing = createPairingHelper(sock, {
    method: 'qr', // manual: não dispara sozinho
    phoneNumber: '5511999999999',
    customCode: 'FRIEREN1'
  });
  sock.ev.emit('connection.update', { qr: 'qr-1' });
  assert.equal(await pairing.requestCode(), 'FRIE-REN1');
  assert.deepEqual(sock.calls, [['5511999999999', 'FRIEREN1']]);
  await assert.rejects(pairing.requestCode('5511999999999', { customCode: 'x' }), /exatamente 8/);
  assert.equal(sock.calls.length, 1); // inválido nem chegou ao oficial
  pairing.dispose();
});
