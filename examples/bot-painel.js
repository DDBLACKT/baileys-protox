// Exemplo: bot de painel com o preset ligado.
// A sessão é a mesma do Baileys oficial — quem já usa não repareia.
import makeWASocket from '../index.js';
import { useSqliteAuthState } from '@whiskeysockets/baileys';

const { state, saveCreds } = await useSqliteAuthState({ dbPath: './sessao.sqlite', driver: 'node:sqlite' });

const sock = makeWASocket(
  { auth: state },
  {
    preset: 'panel-bot', // history essencial, sem marcar online, ignora status/canais
    pacer: { minIntervalMs: 800 }, // ritmo por chat (não é anti-ban)
    onViewOnceUnavailable: ({ key }) =>
      console.log('view-once chegou indisponível em', key.remoteJid)
  }
);

sock.ev.on('creds.update', saveCreds);
sock.ev.on('connection.update', ({ connection, qr }) => {
  if (qr) console.log('QR pra parear:', qr);
  if (connection === 'open') console.log('conectado');
});

sock.ev.on('messages.upsert', async ({ messages }) => {
  for (const msg of messages) {
    if (msg.key.fromMe) continue;
    const texto = msg.message?.conversation || '';
    if (texto === '!album') {
      // Álbum citado: o quote vem vazio, o cache do fork resolve.
      const quotedId = msg.message?.extendedTextMessage?.contextInfo?.stanzaId;
      const album = sock.getAlbumMessages({ remoteJid: msg.key.remoteJid, id: quotedId });
      await sock.sendMessage(msg.key.remoteJid, {
        text: `Álbum: ${album.status}, ${album.received} foto(s).`
      });
    }
    if (texto === '!botao') {
      await sock.fork.sendCtaUrl(msg.key.remoteJid, {
        body: 'Botão que renderiza no celular:',
        buttonText: 'Abrir',
        url: 'https://example.com'
      });
    }
  }
});
