import { test, expect } from '@playwright/test';
import { parse } from 'parse5';
import { readFileSync } from 'node:fs';
import concertDetails from '../src/data/concert-details.json' with {type:'json'};
const copy = JSON.parse(readFileSync(new URL('../src/data/footer-discovery-copy.json', import.meta.url), 'utf8')) as Record<string, Record<string, string>>;

type Element = { tagName?: string; attrs?: { name: string; value: string }[]; childNodes?: Element[]; value?: string };
const nodes = (node: Element): Element[] => [node, ...(node.childNodes || []).flatMap(nodes)];
const attr = (node: Element, name: string) => node.attrs?.find(attribute => attribute.name === name)?.value;
const text = (node: Element): string => node.value || node.childNodes?.map(text).join('') || '';
const languages = Object.keys(copy) as (keyof typeof copy)[];

test('all 22 public pages render 15 translated footer links with working destinations in their original HTML', async ({ request }) => {
 for (const lang of languages) {
  const home = await request.get(`/${lang}/`);
  expect(home.status()).toBe(200);
  const homeNodes = nodes(parse(await home.text()) as Element);
  const homeIds = new Set(homeNodes.map(node => attr(node, 'id')).filter(Boolean));
  const concert = homeNodes.find(node => attr(node, 'data-concert-date') === '2027-04-07');
  const ticket = concert && nodes(concert).find(node => node.tagName === 'a' && attr(node, 'href')?.startsWith('https://'));
  for (const suffix of ['', 'privacy/']) {
   const response = suffix ? await request.get(`/${lang}/${suffix}`) : home;
   expect(response.status()).toBe(200);
   const all = nodes(parse(await response.text()) as Element);
   const footer = all.find(node => attr(node, 'data-footer-discovery') !== undefined);
   expect(footer).toBeDefined();
   const content = nodes(footer!);
   const links = content.filter(node => attr(node, 'data-footer-topic'));
   expect(links).toHaveLength(15);
   expect(new Set(links.map(node => attr(node, 'data-footer-topic'))).size).toBe(15);
   expect(text(content.find(node => node.tagName === 'h2')!)).toBe(copy[lang].title);
   for (const link of links) {
    const key = attr(link, 'data-footer-topic') as keyof typeof copy.es;
    expect(text(link)).toBe(copy[lang][key]);
    expect(text(link)).not.toMatch(/Nathalie|Peña[\s-]?Comas/i);
    const destination = new URL(attr(link, 'href')!, `https://www.nathaliepenacomas.net/${lang}/${suffix}`);
    if (destination.origin === 'https://www.nathaliepenacomas.net') {
     if (['live','santoDomingo','date','venue','tickets'].includes(key)) {
      expect(destination.pathname).toBe(`/${lang}/${concertDetails.path}`);
      expect((await request.get(destination.pathname)).status()).toBe(200);
     } else {
      expect(destination.pathname).toBe(`/${lang}/`);
      expect(homeIds.has(destination.hash.slice(1)), `${lang}: ${destination.hash}`).toBe(true);
     }
    } else {
     expect(key).toBe('tickets');
     expect(ticket, 'Ticket link must match the published concert in the agenda').toBeDefined();
     expect(destination.href).toBe(new URL(attr(ticket!, 'href')!).href);
     expect(attr(link, 'rel')).toContain('noopener');
    }
   }
  }
 }
});

test('all 19 localized footer texts keep their editing targets in each Studio page bundle', async ({ request }) => {
 for (const lang of languages) {
  const response = await request.get(`/_studio/pages/${lang}.json`);
  expect(response.status()).toBe(200);
  const bundle = await response.json();
  const footer = nodes(parse(bundle.html) as Element).find(node => attr(node, 'data-footer-discovery') !== undefined);
  expect(footer).toBeDefined();
  const targets = nodes(footer!).map(node => attr(node, 'data-studio-text')).filter(Boolean).map(value => JSON.parse(value!).key).filter((key: string) => key?.startsWith('footer:'));
  expect([...new Set(targets)].sort()).toEqual(Object.keys(copy.es).map(key => `footer:${key}`).sort());
 }
});

for (const lang of languages) test(`${lang}: footer links stay readable and fit a narrow mobile screen`, async ({ page }) => {
 await page.emulateMedia({ reducedMotion: 'reduce' });
 await page.setViewportSize({ width: 360, height: 844 });
 await page.goto(`/${lang}/`);
 const footer = page.locator('[data-footer-discovery]');
 await footer.scrollIntoViewIfNeeded();
 await expect(footer).toBeVisible();
 await expect(footer.locator('a')).toHaveCount(15);
 const invalid = await footer.locator('a').evaluateAll(links => links.filter(link => {
  const box = link.getBoundingClientRect();
  return parseFloat(getComputedStyle(link).fontSize) < 16 || box.height < 44 || box.left < 0 || box.right > innerWidth;
 }).length);
 expect(invalid).toBe(0);
 expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('footer on a utility page returns to the same language and the requested section', async ({ page }) => {
 await page.emulateMedia({ reducedMotion: 'reduce' });
 await page.goto('/fr/privacy/');
 await page.locator('[data-footer-topic="chamber"]').click();
 await expect(page).toHaveURL(/\/fr\/#spirituosi$/);
 await expect(page.locator('#spirituosi')).toBeVisible();
});
