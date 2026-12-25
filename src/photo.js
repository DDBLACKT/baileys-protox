// Foto de perfil e thumbnail sem sharp/jimp. O updateProfilePicture
// oficial exige uma dessas bibliotecas pesadas só pra recortar quadrado.
// Aqui o corte é no FFmpeg (que painel de bot já tem) gerando JPEG no
// padrão que o servidor aceita (640px, qualidade ~50, yuvj420p), com
// escada de tamanhos se ele recusar com 406 not-acceptable — foi o erro
// real que a Frieren tomou. Sem FFmpeg no ambiente, erro claro.
// protocol_whitelist pipe: entrada/saída são pipe, então um arquivo
// disfarçado (playlist/concat) não faz o ffmpeg ler outro arquivo do
// disco — mesma classe do GHSA-7jgx-6q7c-cxq7 corrigido na base 7.3.1.
import { spawn } from 'node:child_process';

function runFfmpeg(args, input, { ffmpegPath = 'ffmpeg', timeoutMs = 30_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { stdio: ['pipe', 'pipe', 'ignore'] });
    const parts = [];
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.on('data', (d) => parts.push(d));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`ffmpeg não executou (${err.code || err.message}). Instale o FFmpeg ou forneça sharp/jimp.`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const out = Buffer.concat(parts);
      if (code === 0 && out.length) resolve(out);
      else reject(new Error('ffmpeg não conseguiu processar a imagem'));
    });
    child.stdin.on('error', () => {}); // EPIPE: o close rejeita
    child.stdin.end(input);
  });
}

// JPEG quadrado no padrão aceito pelo servidor.
export async function makeProfileJpeg(buffer, { size = 640, quality = 10, ffmpegPath } = {}) {
  return runFfmpeg([
    '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'pipe', '-i', 'pipe:0',
    '-vf', `scale=${size}:${size}:force_original_aspect_ratio=increase,crop=${size}:${size},format=yuvj420p`,
    '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'mjpeg',
    '-q:v', String(quality), '-map_metadata', '-1', 'pipe:1'
  ], buffer, { ffmpegPath });
}

// Thumbnail JPEG mantendo proporção (largura máxima), pra prévia de mídia.
export async function makeThumbnailJpeg(buffer, { width = 192, quality = 12, ffmpegPath } = {}) {
  return runFfmpeg([
    '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'pipe', '-i', 'pipe:0',
    '-vf', `scale='min(${width},iw)':-2,format=yuvj420p`,
    '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'mjpeg',
    '-q:v', String(quality), '-map_metadata', '-1', 'pipe:1'
  ], buffer, { ffmpegPath });
}

const LADDER = [[640, 10], [512, 12], [320, 12], [192, 14]];

// targetJid: grupo ou undefined pro próprio número. Usa o mesmo iq
// w:profile:picture que o oficial usa por dentro.
export async function updateProfilePicture(sock, targetJid, buffer, { ffmpegPath, onRefused } = {}) {
  let lastError;
  for (const [size, quality] of LADDER) {
    const img = await makeProfileJpeg(buffer, { size, quality, ffmpegPath });
    try {
      await sock.query({
        tag: 'iq',
        attrs: {
          to: 's.whatsapp.net',
          type: 'set',
          xmlns: 'w:profile:picture',
          ...(targetJid ? { target: targetJid } : {})
        },
        content: [{ tag: 'picture', attrs: { type: 'image' }, content: img }]
      });
      return { size, bytes: img.length };
    } catch (error) {
      lastError = error;
      onRefused?.({ size, bytes: img.length, error });
      if (!/not-acceptable|406/i.test(String(error?.message || error))) throw error;
    }
  }
  throw lastError;
}
