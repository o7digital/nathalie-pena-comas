import {test, expect} from '@playwright/test';
import {parse} from 'parse5';
import details from '../src/data/concert-details.json' with {type:'json'};
const languages=['es','en','de','fr','it','sv','hu','hr','ru','zh-TW','ja'];
const origin=process.env.TEST_CANONICAL_ORIGIN||'https://www.nathaliepenacomas.net';
type Element={tagName?:string;attrs?:{name:string;value:string}[];childNodes?:Element[];value?:string};
const nodes=(node:Element):Element[]=>[node,...(node.childNodes||[]).flatMap(nodes)];
const attr=(node:Element|undefined,name:string)=>node?.attrs?.find(a=>a.name===name)?.value;
const text=(node:Element):string=>node.value||node.childNodes?.map(text).join('')||'';

test('all concert pages expose local event content, metadata and one consistent MusicEvent before JavaScript',async({request})=>{
 for(const lang of languages){
  const path=`/${lang}/${details.path}`,response=await request.get(path);
  expect(response.status(),path).toBe(200);
  const all=nodes(parse(await response.text()) as Element),meta=(key:string)=>attr(all.find(node=>node.tagName==='meta'&&(attr(node,'name')===key||attr(node,'property')===key)),'content');
  const title=text(all.find(node=>node.tagName==='title')!),h1=all.filter(node=>node.tagName==='h1');
  expect(h1).toHaveLength(1);expect(title).toContain('2027');expect(text(h1[0])).toContain('2027');
  expect(title).toMatch(/Santo Domingo|Saint-Domingue|Санто-Доминго|聖多明哥|サントドミンゴ/);
  expect(title).toContain('Nathalie Peña-Comas');
  expect(meta('description')).toContain('Sala Carlos Piantini');
  expect(meta('og:title')).toBe(title);expect(meta('twitter:title')).toBe(title);
  expect(attr(all.find(node=>attr(node,'rel')==='canonical'),'href')).toBe(origin+path);
  expect(meta('og:url')).toBe(origin+path);
  expect(all.filter(node=>attr(node,'hreflang')&&node.tagName==='link')).toHaveLength(12);
  for(const code of languages)expect(attr(all.find(node=>node.tagName==='link'&&attr(node,'hreflang')===code),'href')).toBe(`${origin}/${code}/${details.path}`);
  expect(attr(all.find(node=>node.tagName==='link'&&attr(node,'hreflang')==='x-default'),'href')).toBe(`${origin}/es/${details.path}`);
  const main=all.find(node=>node.tagName==='main')!,content=text(main);
  for(const phrase of ['Nathalie Peña-Comas','Quinto Elemento: Tierra','Sala Carlos Piantini','Teatro Nacional Eduardo Brito','Máximo Gómez 35','TuBoleta'])expect(content).toContain(phrase);
  expect(attr(nodes(main).find(node=>node.tagName==='time'),'datetime')).toBe('2027-04-07T20:30:00-04:00');
  const graph=JSON.parse(text(all.find(node=>node.tagName==='script'&&attr(node,'type')==='application/ld+json')!))['@graph'];
  const events=graph.filter((node:Record<string,unknown>)=>node['@type']==='MusicEvent');expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({name:'Quinto Elemento: Tierra',url:origin+path,startDate:'2027-04-07T20:30:00-04:00',location:{name:details.venue,address:{streetAddress:details.streetAddress,addressLocality:'Santo Domingo',addressCountry:'DO'}},offers:{url:'https://www.tuboleta.com.do/nathaliepe%C3%B1a-comas'}});
  expect(graph.find((node:Record<string,unknown>)=>node['@type']==='WebPage').mainEntity['@id']).toBe(events[0]['@id']);
  expect(all.find(node=>attr(node,'data-hero-intro')!==undefined)).toBeUndefined();
  const bundle=await(await request.get(`/_studio/pages/${lang}__${details.path.slice(0,-1).replaceAll('/','__')}.json`)).json();
  expect(bundle.page).toBe(path);
  const targets=nodes(parse(bundle.html) as Element).map(node=>attr(node,'data-studio-text')).filter(Boolean).map(value=>JSON.parse(value!).key);
  for(const key of ['heading','intro','programme','ticketsInfo'])expect(targets).toContain(`concertPage:${key}`);
 }
 const sitemap=await(await request.get('/sitemap.xml')).text();
 for(const lang of languages)expect(sitemap).toContain(`<loc>${origin}/${lang}/${details.path}</loc>`);
});

for(const lang of ['es','fr'])test(`${lang}: concert discovery, booking and language switch work on mobile`,async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:390,height:844});
 await page.goto(`/${lang}/#schedule`);
 await page.locator('.concert-details-link').click();
 await expect(page).toHaveURL(new RegExp(`/${lang}/${details.path}$`));
 await expect(page.locator('h1')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.dataset.heroIntro)).toBeUndefined();
 await expect(page.locator('main .btn-gold')).toHaveAttribute('href','https://www.tuboleta.com.do/nathaliepe%C3%B1a-comas');
 const image=page.locator('main img');await expect(image).toBeVisible();expect(await image.evaluate((image:HTMLImageElement)=>image.complete&&image.naturalWidth>0)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.locator('.language-switch summary').click();
 const target=lang==='es'?'fr':'es';await page.locator(`.language-options a[lang="${target}"]`).click();
 await expect(page).toHaveURL(new RegExp(`/${target}/${details.path}$`));
 await expect(page.locator('html')).toHaveAttribute('lang',target);
 await page.locator('main').screenshot({path:`test-results/concert-${target}-mobile.png`});
 await page.setViewportSize({width:1440,height:1000});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.locator('main').screenshot({path:`test-results/concert-${target}-desktop.png`});
});
