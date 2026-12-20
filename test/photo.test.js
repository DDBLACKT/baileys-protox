import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { makeProfileJpeg, makeThumbnailJpeg, updateProfilePicture } from '../src/photo.js';

// Gera um PNG de teste com o próprio FFmpeg (sem arquivo binário no repo).
function testPng() {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=teal:s=800x600', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', 'pipe:1'],
      { stdio: ['ignore', 'pipe', 'ignore'] });
    const parts = [];
    child.stdout.on('data', (d) => parts.push(d));
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(Buffer.concat(parts)) : reject(new Error('ffmpeg png')));
  });
}

test('foto de perfil vira JPEG quadrado sem sharp/jimp', async () => {
  const png = await testPng();
  const jpeg = await makeProfileJpeg(png, { size: 640 });
  assert.equal(jpeg[0], 0xff); assert.equal(jpeg[1], 0xd8); // magic JPEG
  const thumb = await makeThumbnailJpeg(png, { width: 192 });
  assert.equal(thumb[0], 0xff); assert.equal(thumb[1], 0xd8);
  assert.ok(thumb.length < jpeg.length);
});

test('updateProfilePicture desce a escada em 406 e para em outro erro', async () => {
  const png = await testPng();
  const attempts = [];
  const sock = {
    query: async (node) => {
      attempts.push(node.content[0].content.length);
      if (attempts.length < 3) throw new Error('not-acceptable');
      return {};
    }
  };
  const result = await updateProfilePicture(sock, '1@g.us', png);
  assert.equal(attempts.length, 3);
  assert.equal(result.size, 320);

  const sockFatal = { query: async () => { throw new Error('forbidden'); } };
  await assert.rejects(() => updateProfilePicture(sockFatal, undefined, png), /forbidden/);
});
