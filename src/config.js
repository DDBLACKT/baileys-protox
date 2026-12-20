// Monta a config do socket com o padrão certo ligado. Regra de ouro:
// o que o usuário definiu explicitamente sempre vence; o fork só preenche
// o que vinha desligado, sem teto ou exigindo fiação manual.
import { makeCacheStore } from './lru.js';
import { createSafeLogger } from './logger.js';
import { createReconnectPolicy } from './reconnect.js';
import { GroupMetadataCache } from './group-cache.js';
import { MessageStore } from './store.js';
import { AlbumCache } from './album.js';
import { panelBotPreset } from './preset.js';

function deepMerge(base, override) {
  if (!override) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(override)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v)
      && base?.[k] && typeof base[k] === 'object' && !Array.isArray(base[k])
      ? deepMerge(base[k], v)
      : v;
  }
  return out;
}

// forkOpts:
//   preset: 'panel-bot' | undefined
//   reconnect: false pra desligar a reconexão embutida (opt-out)
//   groupCache / store / album: false pra desligar, ou objeto de opções
//   loggerLevel: nível do logger seguro (padrão 'warn')
//   caches: { max } teto padrão dos caches internos
export function buildSocketConfig(userConfig = {}, forkOpts = {}) {
  let config = forkOpts.preset === 'panel-bot' ? panelBotPreset(userConfig) : { ...userConfig };

  const groupCache = forkOpts.groupCache === false ? null : new GroupMetadataCache({
    userCallback: userConfig.cachedGroupMetadata,
    ...(typeof forkOpts.groupCache === 'object' ? forkOpts.groupCache : {})
  });
  const store = forkOpts.store === false ? null : new MessageStore(
    typeof forkOpts.store === 'object' ? forkOpts.store : {}
  );
  const album = forkOpts.album === false ? null : new AlbumCache(
    typeof forkOpts.album === 'object' ? forkOpts.album : {}
  );

  const cacheMax = forkOpts.caches?.max ?? 1000;
  // callOffer/media: padrão menor (200), mas caches.max também alcança
  // os dois quando a pessoa define o teto geral.
  const smallCacheMax = forkOpts.caches?.max ?? 200;
  const defaults = {
    logger: createSafeLogger({ level: forkOpts.loggerLevel || 'warn' }),
    // Tetos LRU em todos os caches que o oficial deixa sem teto de itens.
    msgRetryCounterCache: makeCacheStore({ max: cacheMax, ttlMs: 60 * 60_000 }),
    userDevicesCache: makeCacheStore({ max: cacheMax, ttlMs: 5 * 60_000 }),
    callOfferCache: makeCacheStore({ max: smallCacheMax, ttlMs: 5 * 60_000 }),
    placeholderResendCache: makeCacheStore({ max: cacheMax, ttlMs: 60 * 60_000 }),
    mediaCache: makeCacheStore({ max: smallCacheMax, ttlMs: 60 * 60_000 }),
    scheduledMessageCache: makeCacheStore({ max: cacheMax, ttlMs: 30 * 24 * 60 * 60_000 })
  };
  config = { ...defaults, ...config };

  // Merge profundo onde o oficial faz merge raso e apaga o resto.
  config.transactionOpts = deepMerge(
    { maxCommitRetries: 10, delayBetweenTriesMs: 3000 },
    userConfig.transactionOpts
  );
  config.appStateMacVerification = deepMerge(
    { patch: false, snapshot: false },
    userConfig.appStateMacVerification
  );

  if (groupCache) {
    config.cachedGroupMetadata = (jid) => groupCache.get(jid);
  }
  if (store) {
    const userGetMessage = userConfig.getMessage;
    config.getMessage = async (key) => {
      const own = await store.getMessage(key);
      if (own) return own;
      return userGetMessage ? userGetMessage(key) : undefined;
    };
  }

  // Reconexão embutida: autoConnect false + política do fork.
  // Se o usuário pediu autoConnect true explicitamente, respeita (modo
  // compatível: socket morre na queda, como no oficial).
  if (forkOpts.reconnect !== false && userConfig.autoConnect === undefined) {
    config.autoConnect = false;
    if (userConfig.reconnect === undefined) {
      config.reconnect = createReconnectPolicy(
        typeof forkOpts.reconnect === 'object' ? forkOpts.reconnect : {}
      );
    }
  }

  return { config, groupCache, store, album };
}
