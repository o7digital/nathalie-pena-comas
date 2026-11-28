import {test,expect} from '@playwright/test';
import {parse} from 'parse5';
import {readFileSync} from 'node:fs';
const canonicalOrigin=process.env.TEST_CANONICAL_ORIGIN||'https://www.nathaliepenacomas.net';
const languages=['es','en','de','fr','it','sv','hu','hr','ru','zh-TW','ja'];
type Element={tagName?:string;attrs?:{name:string;value:string}[];childNodes?:Element[];value?:string};
function nodes(node:Element):Element[]{return [node,...(node.childNodes||[]).flatMap(nodes)];}
const attr=(node:Element|undefined,name:string)=>node?.attrs?.find(a=>a.name===name)?.value;
const text=(node:Element):string=>node.value||node.childNodes?.map(text).join('')||'';
test('every language has consistent custom-domain canonical, alternates, social tags and structured data',async({request})=>{
 for(const lang of languages)for(const suffix of ['', 'privacy/']){
  const path=`/${lang}/${suffix}`,r=await request.get(path);expect(r.status(),path).toBe(200);const elements=nodes(parse(await r.text()) as Element),metas=elements.filter(e=>e.tagName==='meta');
  const meta=(key:string)=>attr(metas.find(e=>attr(e,'name')===key||attr(e,'property')===key),'content');
  expect(attr(elements.find(e=>e.tagName==='html'),'lang')).toBe(lang);
  expect(elements.filter(e=>e.tagName==='h1')).toHaveLength(1);
  expect(attr(elements.find(e=>e.tagName==='link'&&attr(e,'rel')==='canonical'),'href')).toBe(canonicalOrigin+path);
  const alternates=elements.filter(e=>e.tagName==='link'&&attr(e,'hreflang'));expect(alternates).toHaveLength(12);
  for(const code of languages)expect(attr(alternates.find(e=>attr(e,'hreflang')===code),'href')).toBe(`${canonicalOrigin}/${code}/${suffix}`);
  expect(attr(alternates.find(e=>attr(e,'hreflang')==='x-default'),'href')).toBe(`${canonicalOrigin}/es/${suffix}`);
  expect(meta('description')?.length).toBeGreaterThan(40);expect(meta('og:url')).toBe(canonicalOrigin+path);expect(meta('twitter:image')).toBe(canonicalOrigin+'/social-v3.jpg');expect(meta('og:image:width')).toBe('1200');
  const ld=elements.find(e=>e.tagName==='script'&&attr(e,'type')==='application/ld+json');expect(ld).toBeDefined();const graph=JSON.parse(text(ld!))['@graph'];
  expect(graph.find((e:Record<string,unknown>)=>e['@type']==='WebPage')).toMatchObject({url:canonicalOrigin+path,inLanguage:lang});
  const artist=graph.find((e:Record<string,unknown>)=>e['@type']==='Person');expect(artist.url).toBe(canonicalOrigin+'/es/');expect(artist.sameAs).not.toContain(canonicalOrigin+'/');
 }
 const home=await request.get('/es/'),privacy=await request.get('/es/privacy/');const description=(html:string)=>attr(nodes(parse(html) as Element).find(e=>e.tagName==='meta'&&attr(e,'name')==='description'),'content');expect(description(await home.text())).not.toBe(description(await privacy.text()));
});
test('robots and sitemap use the official domain and omit private content and printable CVs',async({request})=>{
 const robots=await request.get('/robots.txt');expect(await robots.text()).toContain(`Sitemap: ${canonicalOrigin}/sitemap.xml`);
 const sitemap=await request.get('/sitemap.xml');expect(sitemap.status()).toBe(200);const xml=await sitemap.text(),locations=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);expect(locations).toHaveLength(22);expect(new Set(locations).size).toBe(22);
 for(const location of locations)expect(location.startsWith(canonicalOrigin+'/')).toBe(true);
 expect(xml).not.toMatch(/vercel\.app|\/cv\/|_studio|studio-snapshot/);
 const cv=await request.get('/es/cv/');expect(await cv.text()).toMatch(/name="robots" content="noindex, follow"/);
 const image=await request.get('/social-v3.jpg');expect(image.status()).toBe(200);expect(image.headers()['content-type']).toContain('image/jpeg');
});
test('legacy Wix redirects point to existing sections and preserve the former English content language',async({request})=>{
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 const legacy=config.redirects.filter((r:{destination:string})=>r.destination.startsWith('/en/#'));expect(legacy.length).toBeGreaterThan(15);
 const html=await(await request.get('/en/')).text(),ids=new Set(nodes(parse(html) as Element).map(e=>attr(e,'id')).filter(Boolean));
 for(const row of legacy){expect(row.permanent).toBe(true);expect(ids.has(row.destination.split('#')[1]),row.source).toBe(true);}
});
