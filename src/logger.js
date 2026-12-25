// Logger seguro por padrão: nível warn e redação de número/JID/segredo.
// O log padrão do oficial é verboso e vaza número e metadado (o próprio
// SECURITY.md deles avisa). Aqui nada de número inteiro, JID, token ou
// chave chega no destino do log.

const LEVELS = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60, silent: Infinity };

// 5511999999999@s.whatsapp.net, 123456789@lid, 120363...@g.us, com device :12
const JID_RE = /\b(\d{5,})(?::\d+)?@(s\.whatsapp\.net|lid|g\.us|newsletter|broadcast|bot)\b/g;
// número solto longo (telefone com DDI), 10 a 15 dígitos seguidos
const PHONE_RE = /(?<![\w.])\+?\d{10,15}(?![\w.])/g;
// segredos nomeados: token=..., "apiKey": "...", Authorization: Bearer ...
// mediaKey/directPath entram na lista: na base <=7.3.0 o oficial logava a
// media key do history sync (GHSA-pp2h-42hr-fw78, corrigido na 7.3.1); aqui
// a redacao cobre mesmo se algum log futuro voltar a trazer o campo.
const SECRET_KV_RE = /((?:token|api[-_]?key|media[-_]?key|direct[-_]?path|secret|password|senha|authorization|cookie|session)["']?\s*[:=]\s*["']?)([^\s"',}]+)/gi;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/g;

function maskDigits(digits) {
  return digits.length <= 4 ? '****' : `***${digits.slice(-4)}`;
}

export function redactString(text) {
  return String(text)
    .replace(JID_RE, (_m, digits, domain) => `${maskDigits(digits)}@${domain}`)
    .replace(BEARER_RE, 'Bearer ***')
    .replace(SECRET_KV_RE, '$1***')
    .replace(PHONE_RE, (m) => maskDigits(m.replace(/\D/g, '')));
}

export function redactValue(value, depth = 0) {
  if (depth > 6) return '[profundo]';
  if (typeof value === 'string') return redactString(value);
  if (value instanceof Error) {
    return { name: value.name, message: redactString(value.message) };
  }
  if (Array.isArray(value)) return value.map((v) => redactValue(v, depth + 1));
  if (value && typeof value === 'object') {
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) return `[bytes ${value.length}]`;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = /token|api[-_]?key|media[-_]?key|direct[-_]?path|secret|password|senha|authorization|cookie|creds|private/i.test(k)
        ? '***'
        : redactValue(v, depth + 1);
    }
    return out;
  }
  return value;
}

// Logger compatível com o ILogger do Baileys (trace/debug/info/warn/error/
// fatal/child). sink recebe (nivel, objetoOuMensagemRedigido).
export function createSafeLogger({ level = 'warn', sink, bindings: rawBindings = {} } = {}) {
  // Bindings iniciais passam pela mesma redação dos do child():
  // número/JID/segredo não vaza nem vindo da criação do logger.
  const bindings = redactValue(rawBindings) || {};
  const min = LEVELS[level] ?? LEVELS.warn;
  const emit = sink || ((lvl, payload) => {
    const line = typeof payload === 'string' ? payload : JSON.stringify(payload);
    (lvl === 'error' || lvl === 'fatal' ? console.error : console.warn)(`[${lvl}] ${line}`);
  });
  const logger = { level };
  for (const name of Object.keys(LEVELS)) {
    if (name === 'silent') continue;
    logger[name] = (...args) => {
      if (LEVELS[name] < min) return;
      const redacted = args.map((a) => redactValue(a));
      const payload = redacted.length === 1 ? redacted[0] : redacted;
      emit(name, Object.keys(bindings).length ? { ...bindings, msg: payload } : payload);
    };
  }
  logger.child = (childBindings = {}) =>
    createSafeLogger({ level, sink: emit, bindings: { ...bindings, ...redactValue(childBindings) } });
  return logger;
}
