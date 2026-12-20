// Preset opt-in "bot de painel": uma linha liga o perfil certo pra bot
// rodando em painel/Termux. É opt-in porque muda comportamento visível
// (histórico, online) — nunca entra escondido no padrão.

// HistorySyncType: INITIAL_BOOTSTRAP=0, PUSH_NAME=4, NON_BLOCKING_DATA=5.
// Desligar tudo quebra o mapeamento LID inicial (aviso no código oficial),
// por isso o essencial continua.
const ESSENTIAL_HISTORY_TYPES = new Set([0, 4, 5]);

export function isIgnoredBotJid(jid) {
  return jid === 'status@broadcast'
    || (typeof jid === 'string' && (jid.endsWith('@newsletter') || jid.endsWith('@broadcast')));
}

// Recebe a config do usuário e devolve config nova com o preset aplicado.
// O que o usuário definiu explicitamente sempre vence.
export function panelBotPreset(userConfig = {}) {
  const preset = {
    syncFullHistory: false,
    markOnlineOnConnect: false,
    defaultQueryTimeoutMs: 30_000,
    retryRequestDelayMs: 500
  };
  const config = { ...preset, ...userConfig };

  if (!userConfig.shouldSyncHistoryMessage) {
    config.shouldSyncHistoryMessage = (msg) => ESSENTIAL_HISTORY_TYPES.has(msg?.syncType);
  }
  const userIgnore = userConfig.shouldIgnoreJid;
  config.shouldIgnoreJid = (jid) => isIgnoredBotJid(jid) || (userIgnore ? !!userIgnore(jid) : false);
  return config;
}
