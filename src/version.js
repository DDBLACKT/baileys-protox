// Versão do WhatsApp Web que nunca regride. A versão embutida no oficial
// envelhece e vira loop de erro 405/428; buscar a nova sem guardar pode
// regredir se a fonte responder velha. Aqui: fica sempre a maior entre
// embutida, cache em disco e busca — e o cache só anda pra frente.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function isValidVersion(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isInteger(n) && n >= 0);
}

export function compareVersion(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  }
  return 0;
}

export function pickNewestVersion(candidates = []) {
  let best = null;
  for (const v of candidates) {
    if (isValidVersion(v) && (!best || compareVersion(v, best) > 0)) best = v;
  }
  return best;
}

export function loadCachedVersion(cacheFile) {
  try {
    const parsed = JSON.parse(readFileSync(cacheFile, 'utf8'));
    return isValidVersion(parsed?.version) ? parsed.version : null;
  } catch {
    return null;
  }
}

export function saveCachedVersion(cacheFile, version) {
  if (!isValidVersion(version)) return false;
  const current = loadCachedVersion(cacheFile);
  if (current && compareVersion(version, current) <= 0) return false; // nunca regride
  try {
    mkdirSync(dirname(cacheFile), { recursive: true });
    writeFileSync(cacheFile, JSON.stringify({ version, savedAt: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

// fetchLatest: async () => [x,y,z] | { version: [x,y,z] } (formato do
// fetchLatestWaWebVersion oficial). Falha de rede não derruba: usa o
// melhor que já tem.
export async function resolveWaVersion({ fallback, cacheFile, fetchLatest, onStaleFetch } = {}) {
  const candidates = [fallback];
  if (cacheFile) candidates.push(loadCachedVersion(cacheFile));
  if (fetchLatest) {
    try {
      const result = await fetchLatest();
      // Helpers oficiais nunca lançam: em falha devolvem a versão
      // embutida (a velha) com isLatest:false. Sem checar, try/catch
      // não protege e o loop 405/428 continua sem ninguém saber.
      if (result && !Array.isArray(result) && result.isLatest === false) {
        try { onStaleFetch?.(result); } catch { /* callback não derruba */ }
      }
      candidates.push(Array.isArray(result) ? result : result?.version);
    } catch { /* sem rede: segue com cache/embutida */ }
  }
  const best = pickNewestVersion(candidates);
  if (best && cacheFile) saveCachedVersion(cacheFile, best);
  return best;
}
