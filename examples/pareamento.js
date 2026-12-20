// Exemplo: pareamento 100% por configuração/variável de ambiente.
// Pra mudar a forma de parear, a pessoa muda a variável — nunca
// precisa entrar no código da biblioteca nem caçar linha pra editar.
//
//   PAIRING_METHOD=qr                                  (padrão)
//   PAIRING_METHOD=code PAIRING_PHONE=5511999999999    (código aleatório)
//   PAIRING_METHOD=code PAIRING_PHONE=5511999999999 PAIRING_CUSTOM_CODE=AB12CD34
//
// Aviso: código personalizado é conveniência, não segurança. Quem
// tiver o código + o número consegue parear um aparelho. Não use
// código óbvio, repetido entre bots ou compartilhado em grupo.
import makeWASocket, { printQrToTerminal } from '../index.js';
import { useSqliteAuthState } from '@whiskeysockets/baileys';

const { state, saveCreds } = await useSqliteAuthState({ dbPath: './sessao.sqlite', driver: 'node:sqlite' });

const sock = makeWASocket(
  { auth: state },
  {
    preset: 'panel-bot',
    pairing: {
      method: process.env.PAIRING_METHOD || 'qr', // 'qr' ou 'code'
      phoneNumber: process.env.PAIRING_PHONE, // DDI + DDD + número
      customCode: process.env.PAIRING_CUSTOM_CODE, // opcional: 8 letras/números
      onQr: (qr) => printQrToTerminal(qr),
      onCode: (code) => console.log('Digite no WhatsApp:', code),
      onState: (s) => console.log(s.message)
    }
  }
);

sock.ev.on('creds.update', saveCreds);
sock.ev.on('connection.update', ({ connection }) => {
  if (connection === 'open') console.log('conectado');
});
