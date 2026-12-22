// Stub de mensagem que não decifrou (Bad MAC / sem sessão): classificar
// pra diagnosticar sem apagar sessão. Na 7.1+ o log virou BadMac /
// SessionNotFound (antes era "Bad MAC") — filtro antigo por texto para
// de pegar. Apagar a pasta de auth por um contato quebrado transforma
// problema de um remetente em re-pareamento forçado; aqui só detecta e
// avisa, quem decide é o usuário.
const PADROES = [
  ['bad-mac', /bad ?mac/i],
  ['no-session', /no (matching )?sessions? found|session ?not ?found|no session/i],
  ['key-reused', /key used already|never filled/i],
  ['prekey', /pre-?key/i],
  ['decrypt', /decrypt|failed to decrypt|invalid.*ciphertext/i]
];

export function classifyDecryptError(texto) {
  const t = String(texto || '');
  for (const [tipo, re] of PADROES) if (re.test(t)) return tipo;
  return null;
}

// msg: WAMessage. Stub de ciphertext tem messageStubType CIPHERTEXT
// (2 no proto) e/ou parâmetros com o erro; mensagem normal retorna null.
export function detectDecryptStub(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const params = Array.isArray(msg.messageStubParameters)
    ? msg.messageStubParameters.join(' ')
    : '';
  const tipo = classifyDecryptError(params) ||
    classifyDecryptError(msg.messageStubType === 2 || msg.messageStubType === 'CIPHERTEXT' ? 'decrypt' : '');
  const ehCiphertext = msg.messageStubType === 2 || msg.messageStubType === 'CIPHERTEXT';
  if (!ehCiphertext && !tipo) return null;
  if (msg.message && Object.keys(msg.message).length && !ehCiphertext) return null;
  return {
    type: tipo || 'decrypt',
    key: msg.key || null,
    remoteJid: msg.key?.remoteJid || null,
    participant: msg.key?.participant || msg.participant || null,
    stubParameters: msg.messageStubParameters || []
  };
}
