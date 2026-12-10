import { test, expect } from '@playwright/test';
import { parse } from 'parse5';
import { readFileSync } from 'node:fs';
import concertDetails from '../src/data/concert-details.json' with {type:'json'};
const copy = JSON.parse(readFileSync(new URL('../src/data/footer-discovery-copy.json', import.meta.url), 'utf8')) as Record<string, Record<string, string>>;

type Element = { tagName?: string; attrs?: { name: string; value: string }[]; childNodes?: Element[]; value?: string };
const nodes = (node: Element): Element[] => [node, ...(node.childNodes || []).flatMap(nodes)];
const attr = (node: Element, name: string) => node.attrs?.find(attribute => attribute.name === name)?.value;
const text = (node: Element): string => node.value || node.childNodes?.map(text).join('') || '';
const languages = Object.keys(copy);
const suffixes = ['', concertDetails.path, 'privacy/'];

test('all 33 pages serve translated plain-text keywords after the copyright, without links or headings', async ({ request }) => {
 for (const lang of languages) for (const suffix of suffixes) {
  const response = await request.get(`/${lang}/${suffix}`);
  expect(response.status()).toBe(200);
  const all = nodes(parse(await response.text()) as Element);
  const footer = all.find(node => node.tagName === 'footer')!;
  const block = nodes(footer).find(node => attr(node, 'data-footer-discovery') !== undefined)!;
  expect(block).toBeDefined();
  const content = nodes(block);
  expect(content.filter(node => ['a', 'button', 'nav', 'h2', 'h3'].includes(node.tagName || ''))).toHaveLength(0);
  const topics = content.filter(node => attr(node, 'data-footer-topic'));
  expect(topics).toHaveLength(15);
  expect(new Set(topics.map(node => attr(node, 'data-footer-topic'))).size).toBe(15);
  for (const topic of topics) {
   expect(topic.tagName).toBe('span');
   expect(text(topic)).toBe(copy[lang][attr(topic, 'data-footer-topic')!]);
  }
  const paragraphs = content.filter(node => node.tagName === 'p');
  expect(paragraphs).toHaveLength(3);
  for (const paragraph of paragraphs) {
   const phrases = nodes(paragraph).filter(node => attr(node, 'data-footer-topic')).map(text);
   expect(phrases).toHaveLength(5);
   expect(text(paragraph)).toBe(phrases.join(' · '));
  }
  const footerChildren = footer.childNodes!.filter(node => node.tagName);
  expect(footerChildren.at(-1)).toBe(block);
  expect(attr(footerChildren.at(-2)!, 'class')).toBe('footer-bottom');
  expect(text(footerChildren.at(-2)!)).toContain('© 2026');
 }
});

test('the 15 keyword phrases retain their Studio editing targets on every localized page', async ({ request }) => {
 for (const lang of languages) for (const suffix of suffixes) {
  const page = `/${lang}/${suffix}`;
  const bundlePath = `/_studio/pages/${page.slice(1, -1).replaceAll('/', '__')}.json`;
  const response = await request.get(bundlePath);
  expect(response.status()).toBe(200);
  const bundle = await response.json();
  const footer = nodes(parse(bundle.html) as Element).find(node => attr(node, 'data-footer-discovery') !== undefined);
  expect(footer).toBeDefined();
  const targets = nodes(footer!).map(node => attr(node, 'data-studio-text')).filter(Boolean).map(value => JSON.parse(value!).key).filter((key: string) => key?.startsWith('footer:'));
  expect([...new Set(targets)].sort()).toEqual(Object.keys(copy.es).map(key => `footer:${key}`).sort());
 }
});

for (const lang of languages) test(`${lang}: footer keywords remain visible and fit mobile and desktop screens`, async ({ page }) => {
 await page.emulateMedia({ reducedMotion: 'reduce' });
 await page.goto(`/${lang}/`);
 const footer = page.locator('[data-footer-discovery]');
 for (const width of [360, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toBeVisible();
  await expect(footer.locator('a, button')).toHaveCount(0);
  for (const phrase of await footer.locator('[data-footer-topic]').all()) await expect(phrase).toBeVisible();
  const style = await footer.evaluate(element => {
   const css = getComputedStyle(element), box = element.getBoundingClientRect();
   return { fontSize: parseFloat(css.fontSize), textAlign: css.textAlign, left: box.left, right: box.right, opacity: css.opacity };
  });
  expect(style.fontSize).toBe(width === 360 ? 14 : 12);
  expect(style.textAlign).toBe('center');
  expect(style.opacity).toBe('1');
  expect(style.left).toBeGreaterThanOrEqual(0);
  expect(style.right).toBeLessThanOrEqual(width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  const lastLine = await footer.locator('p').last().boundingBox();
  const assistant = await page.locator('.olivia-launcher').boundingBox();
  expect(lastLine!.y + lastLine!.height).toBeLessThanOrEqual(assistant!.y);
 }
});

test.describe('without JavaScript', () => {
 test.use({ javaScriptEnabled: false, storageState: { cookies: [], origins: [] } });
 test('keywords remain readable', async ({ page }) => {
  await page.goto('/es/');
  const footer = page.locator('[data-footer-discovery]');
  await footer.scrollIntoViewIfNeeded();
  for (const phrase of Object.values(copy.es)) await expect(footer.getByText(phrase, { exact: true })).toBeVisible();
 });
});
