// Tipos do Baileys Protox (pacote baileys-protox). A API do socket é a do
// oficial (@whiskeysockets/baileys), acrescida de sock.fork e
// sock.getAlbumMessages. Tipos soltos de propósito onde o formato é do
// oficial (proto/mensagem), precisos onde é API própria do Protox.

export type WaVersion = [number, number, number];
export type LoggerLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal' | 'silent';

export interface ForkOptions {
  preset?: 'panel-bot';
  reconnect?: boolean | ReconnectPolicyOptions;
  manualConnect?: boolean;
  groupCache?: boolean | GroupMetadataCacheOptions;
  store?: boolean | MessageStoreOptions;
  album?: boolean | AlbumCacheOptions;
  pacer?: boolean | ChatPacerOptions;
  pairing?: boolean | PairingOptions;
  loggerLevel?: LoggerLevel;
  caches?: { max?: number };
  onViewOnceUnavailable?: (stub: ViewOnceStub) => void;
}

/** Pareamento por configuração: mude aqui, sem tocar na biblioteca. */
export interface PairingOptions {
  /** 'qr' (padrão) ou 'code' (código de 8 caracteres, pedido sozinho). */
  method?: 'qr' | 'code';
  /** Obrigatório com method 'code': DDI + DDD + número. */
  phoneNumber?: string;
  /** Alias de phoneNumber. */
  phone?: string;
  /** Opcional: exatamente 8 letras/números. Sem ele, código aleatório. */
  customCode?: string;
  defaultCountryCode?: string;
  onQr?: (qr: string, state: PairingState) => void;
  onCode?: (code: string, state: PairingState) => void;
  onState?: (state: PairingState) => void;
  renderQr?: (qr: string, state: PairingState) => void;
  /** Validade esperada de cada QR, em ms (informativo pro estado). */
  qrTimeoutMs?: number;
  /** Validade do código de pareamento, em ms (padrão 3 min). */
  codeTtlMs?: number;
  /** Máximo de pedidos de código (padrão 3). */
  maxCodeAttempts?: number;
  /** Espera máxima pela prontidão da conexão antes de pedir o código. */
  readyTimeoutMs?: number;
  [key: string]: unknown;
}

export interface PairingState {
  status: 'waiting-qr' | 'qr' | 'code-requested' | 'code' | 'paired'
    | 'restarting' | 'open' | 'closed' | string;
  message: string;
  at?: number;
  [key: string]: unknown;
}

export interface PairingHelper {
  readonly state: PairingState;
  readonly qrCount: number;
  /** Config efetiva, sem expor número inteiro nem o código customizado. */
  readonly config: {
    method: 'qr' | 'code';
    phoneMasked: string | null;
    hasCustomCode: boolean;
  };
  requestCode(
    phoneInput?: string,
    opts?: { customCode?: string; defaultCountryCode?: string }
  ): Promise<string>;
  dispose(): void;
}

export declare class PairingError extends Error {
  code?: string;
  constructor(message: string, opts?: { code?: string });
}

export interface AlbumResult {
  status: 'complete' | 'partial' | 'not-found' | 'expired';
  messages: unknown[];
  expected: number | null;
  received: number;
}

export interface ViewOnceStub {
  key: unknown;
  reason: 'stub-sem-mensagem' | 'envelope-sem-midia' | 'midia-sem-chave' | string;
}

// --- socket ---------------------------------------------------------------

export declare function makeWASocket(config?: Record<string, unknown>, forkOpts?: ForkOptions): any;
export default makeWASocket;

export interface BuiltSocketConfig {
  config: Record<string, unknown>;
  groupCache: GroupMetadataCache | null;
  store: MessageStore | null;
  album: AlbumCache | null;
}
export declare function buildSocketConfig(
  userConfig?: Record<string, unknown>, forkOpts?: ForkOptions
): BuiltSocketConfig;

export declare function attachForkFeatures(sock: any, opts?: {
  groupCache?: GroupMetadataCache | null;
  store?: MessageStore | null;
  album?: AlbumCache | null;
  onViewOnceUnavailable?: (stub: ViewOnceStub) => void;
  pacer?: boolean | ChatPacerOptions;
  pairing?: boolean | PairingOptions;
  generateWAMessage?: (...args: any[]) => Promise<any>;
}): any;

// --- caches ---------------------------------------------------------------

export interface LruCacheOptions {
  max?: number;
  ttlMs?: number;
  now?: () => number;
}

export declare class LruCache<K = unknown, V = unknown> {
  constructor(opts?: LruCacheOptions);
  readonly max: number;
  readonly ttlMs: number;
  readonly size: number;
  get(key: K): V | undefined;
  has(key: K): boolean;
  set(key: K, value: V): this;
  delete(key: K): boolean;
  clear(): void;
  keys(): K[];
}

export interface CacheStore {
  get(key: unknown): unknown;
  set(key: unknown, value: unknown): boolean;
  del(key: unknown): boolean;
  flushAll(): void;
  close(): void;
  _lru: LruCache;
}
export declare function makeCacheStore(opts?: LruCacheOptions): CacheStore;

// --- logger seguro --------------------------------------------------------

export interface SafeLogger {
  level: LoggerLevel | string;
  trace(...args: unknown[]): void;
  debug(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
  fatal(...args: unknown[]): void;
  child(bindings?: Record<string, unknown>): SafeLogger;
}
export declare function createSafeLogger(opts?: {
  level?: LoggerLevel;
  sink?: (level: string, payload: unknown) => void;
  bindings?: Record<string, unknown>;
}): SafeLogger;
export declare function redactString(text: unknown): string;
export declare function redactValue(value: unknown, depth?: number): unknown;

// --- reconexão ------------------------------------------------------------

export declare const FATAL_DISCONNECT_CODES: Set<number>;
export declare function classifyDisconnect(statusCode?: number): 'fatal' | 'restart' | 'restricted' | 'retry';

export interface ReconnectContext {
  error?: unknown;
  statusCode?: number;
  initiatedBy?: string;
  attempt?: number;
  isLoggedIn?: boolean;
  [key: string]: unknown;
}
export interface ReconnectPolicyOptions {
  baseDelayMs?: number;
  maxDelayMs?: number;
  factor?: number;
  jitterRatio?: number;
  maxAttempts?: number;
  immediateRestartAttempts?: number;
  random?: () => number;
  restrictedBaseDelayMs?: number;
  restrictedMaxDelayMs?: number;
  onFatal?: (ctx: ReconnectContext) => void;
  onRestricted?: (ctx: ReconnectContext) => void;
}
export declare function createReconnectPolicy(
  opts?: ReconnectPolicyOptions
): (ctx?: ReconnectContext) => number | false;

// --- cache de grupo -------------------------------------------------------

export interface GroupMetadataCacheOptions {
  max?: number;
  ttlMs?: number;
  userCallback?: (jid: string) => Promise<unknown> | unknown;
  now?: () => number;
}
export declare class GroupMetadataCache {
  constructor(opts?: GroupMetadataCacheOptions);
  readonly size: number;
  bindFetch(fetchFn: (jid: string) => Promise<unknown>): void;
  get(jid: string): Promise<unknown>;
  set(jid: string, meta: unknown): void;
  invalidate(jid: string): void;
  clear(): void;
  handleGroupsUpdate(updates?: Array<{ id?: string }>): void;
  handleParticipantsUpdate(update?: { id?: string }): void;
}

// --- store / álbum --------------------------------------------------------

export interface MessageStoreOptions {
  maxMessages?: number;
  ttlMs?: number;
  now?: () => number;
}
export declare class MessageStore {
  constructor(opts?: MessageStoreOptions);
  readonly size: number;
  indexMessage(msg: unknown): boolean;
  indexMessages(messages?: unknown[]): number;
  getMessage(key: { remoteJid?: string; id?: string; fromMe?: boolean }): Promise<unknown>;
  clear(): void;
}

export interface AlbumCacheOptions {
  maxAlbums?: number;
  maxChildrenPerAlbum?: number;
  ttlMs?: number;
  now?: () => number;
}
export declare class AlbumCache {
  constructor(opts?: AlbumCacheOptions);
  readonly size: number;
  indexMessage(msg: unknown): boolean;
  indexMessages(messages?: unknown[]): number;
  getAlbumMessages(key: { remoteJid?: string; id?: string }): AlbumResult;
}

// --- view-once ------------------------------------------------------------

export declare function detectViewOnceUnavailable(msg: unknown): ViewOnceStub | null;

// --- LID ------------------------------------------------------------------

export type JidType = 'lid' | 'pn' | 'group' | 'newsletter' | 'broadcast' | 'other';
export declare function jidType(jid: unknown): JidType;
export declare function normalizeJid(jid: string): string;
export declare function normalizeJid(jid: unknown): unknown;
export declare function phoneFromPnJid(jid: unknown): string | null;

export interface LidResolution {
  jid: string;
  type: JidType;
  pn: string | null;
  lid: string | null;
  phone: string | null;
  known: boolean;
  source: string | null;
}
export interface LidResolver {
  resolve(jid: string): Promise<LidResolution>;
  isSamePerson(a: string, b: string): Promise<boolean>;
  isMe(jid: string): Promise<boolean>;
}
export declare function createLidResolver(
  lidMappingOrFn: unknown | (() => unknown),
  getSelf?: { id?: string; lid?: string } | (() => { id?: string; lid?: string } | undefined)
): LidResolver;

// --- versão do WhatsApp Web ------------------------------------------------

export declare function isValidVersion(v: unknown): v is WaVersion;
export declare function compareVersion(a: WaVersion, b: WaVersion): -1 | 0 | 1;
export declare function pickNewestVersion(candidates?: unknown[]): WaVersion | null;
export declare function loadCachedVersion(cacheFile: string): WaVersion | null;
export declare function saveCachedVersion(cacheFile: string, version: WaVersion): boolean;
export declare function resolveWaVersion(opts?: {
  fallback?: WaVersion;
  cacheFile?: string;
  fetchLatest?: () => Promise<WaVersion | { version: WaVersion; isLatest?: boolean }>;
  onStaleFetch?: (result: { version: WaVersion; isLatest?: boolean }) => void;
}): Promise<WaVersion | null>;

// --- preset bot de painel --------------------------------------------------

export declare function isIgnoredBotJid(jid: unknown): boolean;
export declare function panelBotPreset(
  config?: Record<string, unknown>
): Record<string, unknown>;

// --- pacer ----------------------------------------------------------------

export interface ChatPacerOptions {
  minIntervalMs?: number;
  maxQueuePerChat?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}
export declare class ChatPacer {
  constructor(opts?: ChatPacerOptions);
  run<T>(jid: string, fn: () => Promise<T> | T): Promise<T>;
}
export declare function pacedSendMessage(sock: any, pacer: ChatPacer): () => void;

// --- foto de perfil / thumbnail -------------------------------------------

export declare function makeProfileJpeg(
  buffer: Buffer,
  opts?: { size?: number; quality?: number; ffmpegPath?: string }
): Promise<Buffer>;
export declare function makeThumbnailJpeg(
  buffer: Buffer,
  opts?: { width?: number; quality?: number; ffmpegPath?: string }
): Promise<Buffer>;
export declare function updateProfilePicture(
  sock: any,
  targetJid: string | undefined,
  buffer: Buffer,
  opts?: {
    ffmpegPath?: string;
    onRefused?: (info: { size: number; bytes: number; error: unknown }) => void;
  }
): Promise<{ size: number; bytes: number }>;

// --- botões interativos ----------------------------------------------------

export interface BizNode {
  tag: string;
  attrs: Record<string, string>;
  content?: BizNode[];
}
/** @deprecated Na base 7.3.0 o oficial já emite este nó no sendMessage. */
export declare const BIZ_NODE_V9: BizNode;

/** Normaliza o formato antigo do fork (body/footer { text }) pro da base 7.3.0. */
export declare function normalizeInteractiveContent(
  content: Record<string, unknown>
): Record<string, unknown>;

export declare function sendInteractive(
  sock: any,
  jid: string,
  content: Record<string, unknown>,
  options?: Record<string, unknown>,
  deps?: { generateWAMessage?: (...args: any[]) => Promise<any> }
): Promise<unknown>;

export declare function ctaUrlContent(card: {
  title?: string;
  subtitle?: string;
  body: string;
  footer?: string;
  buttonText: string;
  url: string;
  /** true: botão abre no navegador interno do WhatsApp (formato provado em aparelho real; na base 7.4.0 o oficial tem webview tipado, mas sem webview_presentation — ver docs). */
  webview?: boolean;
}): Record<string, unknown>;

// --- pareamento ------------------------------------------------------------

export declare function createPairingHelper(sock: any, opts?: PairingOptions): PairingHelper;
export declare function normalizePairingConfig(opts?: PairingOptions): {
  method: 'qr' | 'code';
  phone?: string;
  phoneWarnings: string[];
  customCode?: string;
};
export declare function validateCustomPairingCode(code?: string | null): string | undefined;
export declare function normalizePairingPhoneNumber(
  input: string,
  opts?: { defaultCountryCode?: string }
): { phone: string; warnings: string[] };
export declare function formatPairingCode(code: string): string;
export declare function explainPairingError(
  errorOrCode: unknown
): { statusCode?: number; explanation: string };
export declare function printQrToTerminal(
  qr: string,
  opts?: {
    importer?: (module: string) => Promise<unknown>;
    write?: (text: string) => void;
  }
): Promise<boolean>;

// --- canal por link e dedupe (correções da comunidade) ---------------------

export declare function extractChannelInvite(input: string): string | null;
export declare function channelJidFromMexResult(result: unknown): string | null;
export declare function resolveChannelJid(
  sock: any, input: string, opts?: { queryId?: string }
): Promise<string | null>;
export declare function messageDedupeKey(msg: any): string | null;
export declare class SeenMessages {
  constructor(opts?: { max?: number; ttlMs?: number });
  isDuplicate(msg: any): boolean;
  filter(messages?: any[]): any[];
}

// --- stub de decrypt (Bad MAC) ----------------------------------------------

export interface DecryptStub {
  type: 'bad-mac' | 'no-session' | 'key-reused' | 'prekey' | 'decrypt';
  key: unknown;
  remoteJid: string | null;
  participant: string | null;
  stubParameters: unknown[];
}
export declare function classifyDecryptError(texto: unknown): DecryptStub['type'] | null;
export declare function detectDecryptStub(msg: unknown): DecryptStub | null;

// --- refresh manual de sessão (legado opt-in) -------------------------------
// Nasceu como workaround do retry que não entregava na base 7.3.x
// (WhiskeySockets/Baileys#3556). Na base 7.4.0 o oficial corrigiu no
// núcleo; o helper fica por compatibilidade e recuperação manual.
export interface SessionRefresher {
  refreshSession(
    jid: string,
    opts?: { force?: boolean }
  ): Promise<
    | { refreshed: true; ok: boolean }
    | { refreshed: false; reason: 'cooldown'; retryInMs: number }
  >;
}
export declare function createSessionRefresher(
  sock: any,
  opts?: { cooldownMs?: number; now?: () => number }
): SessionRefresher;
