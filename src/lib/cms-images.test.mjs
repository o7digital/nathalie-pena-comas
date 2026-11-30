import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { mirrorImageVariants } from './cms-images.mjs';

test('CMS image candidates match their real dimensions and preserve the full-size file', async t => {
 const directory = await mkdtemp(join(tmpdir(), 'npc-images-'));
 t.after(() => rm(directory, { recursive: true, force: true }));
 const bytes = await sharp({ create: { width: 980, height: 490, channels: 3, background: '#aa6633' } }).webp().toBuffer();
 const image = await mirrorImageVariants(bytes, 'portrait', directory);
 assert.equal(image.width, 980);
 assert.equal(image.height, 490);
 assert.deepEqual(await readFile(join(directory, basename(image.src))), bytes);
 const candidates = image.srcset.split(', ').map(value => value.split(' '));
 assert.deepEqual(candidates.map(([, descriptor]) => Number(descriptor.slice(0, -1))), [160, 320, 480, 640, 800, 960, 980]);
 for (const [src, descriptor] of candidates) {
  const metadata = await sharp(await readFile(join(directory, basename(src)))).metadata();
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, Number(descriptor.slice(0, -1)));
  assert.equal(metadata.height, metadata.width / 2);
 }
 assert.equal(candidates.at(-1)[0], image.src);
 assert.deepEqual(await mirrorImageVariants(bytes, 'portrait', directory), image);
});

test('small CMS images keep their native resolution and changed content gets a new URL', async t => {
 const directory = await mkdtemp(join(tmpdir(), 'npc-images-'));
 t.after(() => rm(directory, { recursive: true, force: true }));
 const input = background => sharp({ create: { width: 100, height: 80, channels: 3, background } }).webp().toBuffer();
 const first = await mirrorImageVariants(await input('#aa6633'), 'cover', directory);
 const second = await mirrorImageVariants(await input('#4466aa'), 'cover', directory);
 assert.equal(first.srcset, `${first.src} 100w`);
 assert.equal(first.width, 100);
 assert.equal(first.height, 80);
 assert.notEqual(first.src, second.src);
});
