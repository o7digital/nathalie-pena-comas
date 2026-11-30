import { test, expect } from '@playwright/test';
import sharp from 'sharp';

for (const [width, height, density] of [[390, 844, 1], [390, 844, 2], [844, 390, 1], [1440, 900, 1]]) {
 test.describe(`responsive CMS images at ${width}px, density ${density}`, () => {
  test.use({ viewport: { width, height }, deviceScaleFactor: density });
  test('loads a correctly sized WebP and keeps its preload and full-size source consistent', async ({ page, request }) => {
   await page.emulateMedia({ reducedMotion: 'reduce' });
   await page.goto('/es/');
   const hero = page.locator('.hero-photo');
   test.skip(!(await hero.getAttribute('src'))?.startsWith('/_cms/'), 'Requires a build with CMS images.');
   await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
   const image = await hero.evaluate((image: HTMLImageElement) => ({ src: image.src, selected: image.currentSrc, srcset: image.srcset, sizes: image.sizes, displayWidth: image.getBoundingClientRect().width, displayHeight: image.getBoundingClientRect().height }));
   const preload = page.locator('link[rel="preload"][as="image"]');
   await expect(preload).toHaveAttribute('imagesrcset', image.srcset);
   await expect(preload).toHaveAttribute('imagesizes', image.sizes);
   const candidates = image.srcset.split(', ').map(value => { const [src, size] = value.split(' '); return { src: new URL(src, image.src).href, width: Number(size.slice(0, -1)) }; });
   const selected = candidates.find(candidate => candidate.src === image.selected);
   expect(selected).toBeDefined();
   const response = await request.get(image.selected);
   expect(response.status()).toBe(200);
   expect(response.headers()['content-type']).toContain('image/webp');
   const bytes = await response.body();
   const metadata = await sharp(bytes).metadata();
   expect(metadata.width).toBe(selected!.width);
   const full = await request.get(image.src);
   expect(full.status()).toBe(200);
   const fullBytes = await full.body();
   const original = await sharp(fullBytes).metadata();
   const paintedWidth = Math.max(image.displayWidth, image.displayHeight * original.width! / original.height!);
   expect(metadata.width).toBeGreaterThanOrEqual(paintedWidth * density);
   expect(metadata.width).toBeLessThanOrEqual(paintedWidth * density * 1.65);
   if (width === 390) {
    expect(image.selected).not.toBe(image.src);
    expect(bytes.length).toBeLessThan(fullBytes.length);
   }
   const missing = await page.locator('img[src^="/_cms/"]').evaluateAll(images => images.filter(image => !image.getAttribute('srcset') || !image.getAttribute('sizes')).length);
   expect(missing).toBe(0);
  });
 });
}
