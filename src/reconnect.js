// Política de reconexão: backoff exponencial com jitter e classificação
// do código de desconexão. Para de vez em logout/ban/substituição —
// reconectar nesses casos só martela o servidor e arrisca a conta.
// Pluga no `reconnect` oficial (autoConnect: false), sem duplicar o
// gerenciador de conexão que o oficial já tem desde a 7.1.0.

// Códigos em que reconectar com a mesma credencial nunca funciona:
// 401 loggedOut, 403 forbidden, 411 multideviceMismatch, 440 connectionReplaced.
export const FATAL_DISCONNECT_CODES = new Set([401, 403, 411, 440]);

export function classifyDisconnect(statusCode) {
  if (FATAL_DISCONNECT_CODES.has(statusCode)) return 'fatal';
  if (statusCode === 515) return 'restart'; // restartRequired: reconectar já
  if (statusCode === 463) return 'restricted'; // timelock do servidor: esperar muito, não martelar
  return 'retry';
}

// Retorna função no formato ReconnectPolicy do Baileys:
// (context) => delayMs | false.
// context oficial: { error, statusCode, initiatedBy, attempt, isLoggedIn }
//
// Pareamento (auditoria 2026-12-20): a política padrão oficial para
// quando ainda não pareou (isLoggedIn false) e quando o fechamento foi
// local — senão os QRs acabam (408 local) e o socket entra em loop
// gerando QR pra sempre. A primeira versão deste fork ignorava os dois
// campos e tinha exatamente esse loop. O 515 pós-pareamento é exceção:
// reconecta já, mas só nas primeiras tentativas; 515 repetido vira
// backoff normal em vez de martelar o servidor sem espera.
export function createReconnectPolicy({
  baseDelayMs = 1000,
  maxDelayMs = 60_000,
  factor = 2,
  jitterRatio = 0.3,
  maxAttempts = Infinity,
  immediateRestartAttempts = 2,
  restrictedBaseDelayMs = 5 * 60_000,
  restrictedMaxDelayMs = 30 * 60_000,
  random = Math.random,
  onFatal,
  onRestricted
} = {}) {
  return (context = {}) => {
    const { statusCode, attempt = 1, initiatedBy, isLoggedIn } = context;
    const kind = classifyDisconnect(statusCode);
    if (kind === 'fatal') {
      onFatal?.(context);
      return false;
    }
    if (attempt > maxAttempts) return false;
    if (kind === 'restricted') {
      // 463 é restrição temporária do servidor (timelock): reconectar
      // rápido não levanta e pode prolongar. Espera longa e crescente.
      onRestricted?.(context);
      const exp = Math.min(restrictedMaxDelayMs, restrictedBaseDelayMs * factor ** (attempt - 1));
      const jitter = exp * jitterRatio * (random() * 2 - 1);
      return Math.max(restrictedBaseDelayMs, Math.round(exp + jitter));
    }
    if (kind === 'restart') {
      if (attempt <= immediateRestartAttempts) return 0;
      // 515 em sequência não é mais "reinício pós-pareamento": espera.
    } else {
      // Fechamento local (disconnect/logout/QRs esgotados) e socket
      // ainda não pareado não reconectam sozinhos: quem chamou decide
      // gerar um QR novo com connect(). Contexto sem isLoggedIn
      // (chamada manual/teste antigo) mantém o comportamento de retry.
      if (initiatedBy === 'local') return false;
      if (isLoggedIn === false) return false;
    }
    const exp = Math.min(maxDelayMs, baseDelayMs * factor ** (attempt - 1));
    const jitter = exp * jitterRatio * (random() * 2 - 1);
    return Math.max(0, Math.round(exp + jitter));
  };
}
