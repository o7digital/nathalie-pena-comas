import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const widths = [160, 320, 480, 640, 800, 960, 1280, 1440, 1920];

/**
 * Derive responsive files locally from the single, bounded CMS download.
 * The full image stays unchanged for gallery links and large displays.
 * @param {Uint8Array} bytes
 * @param {string} id
 * @param {string} directory
 */
export async function mirrorImageVariants(bytes, id, directory) {
 const source = Buffer.from(bytes);
 const { width, height, format } = await sharp(source).metadata();
 if (!width || !height || format !== 'webp') throw new Error('CMS image must be a valid WebP image.');
 await mkdir(directory, { recursive: true });
 const variants = [];
 for (const size of [...widths.filter(size => size < width), width]) {
  const output = size === width ? source : await sharp(source).resize({ width: size, withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  const hash = createHash('sha256').update(output).digest('hex').slice(0, 16);
  const filename = `${id}-${hash}.webp`;
  await writeFile(resolve(directory, filename), output);
  variants.push({ src: `/_cms/${filename}`, width: size });
 }
 return {
  src: variants[variants.length - 1].src,
  width, height,
  srcset: variants.map(image => `${image.src} ${image.width}w`).join(', '),
 };
}
