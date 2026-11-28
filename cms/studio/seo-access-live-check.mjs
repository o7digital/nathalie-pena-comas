// No content mutations: real artist login, SEO authorization, tours and private PDF download.
import {firefox} from '@playwright/test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdir} from 'node:fs/promises';
const origin='https://studio-dev-4236.up.railway.app';
if(!process.env.STUDIO_TEST_PASSWORD||!process.env.STUDIO_TEST_SEO_PASSWORD)throw Error('Provide artist login and dedicated SEO credentials privately.');
const browser=await firefox.launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],blocked=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(60000);
 await page.route(origin+'/api/**',route=>{const r=route.request(),path=new URL(r.url()).pathname;if(!['GET','HEAD'].includes(r.method())&&!['/api/login','/api/logout','/api/seo-access/unlock','/api/seo-access/lock'].includes(path)){blocked.push(path);return route.abort('blockedbyclient');}return route.continue();});
 await page.goto(origin+'/#about');await page.locator('#login-form [name=email]').fill('nathalie');await page.locator('#login-form [name=password]').fill(process.env.STUDIO_TEST_PASSWORD);await page.locator('#login-form [type=submit]').click();await page.locator('[data-section-form=about]').waitFor({state:'attached'});
 const red=page.locator('.copy-field[data-editing-kind=seo] [data-text-key]').first();assert(await red.evaluate(n=>n.readOnly));const status=await(await page.request.get(origin+'/api/seo-access')).json();assert.equal(status.configured,true);assert.equal(status.eligible,true);assert.equal(status.unlocked,false);
 await page.getByRole('button',{name:'Introducir contraseña SEO',exact:true}).click();await page.locator('#seo-unlock input').fill(process.env.STUDIO_TEST_SEO_PASSWORD);await page.locator('#seo-unlock [type=submit]').click();await page.locator('#seo-unlock').waitFor({state:'hidden'});assert(!(await red.evaluate(n=>n.readOnly)));assert.equal(await page.locator('#seo-unlock input').inputValue(),'');
 await page.getByRole('button',{name:'Volver a proteger',exact:true}).click();await page.locator('#seo-elevation').filter({hasText:'requieren tu contraseña'}).waitFor();assert(await red.evaluate(n=>n.readOnly));
 await page.evaluate(()=>location.hash='guide');await page.locator('[data-guide-start=seo]').waitFor();const pdf=await page.request.get(origin+'/api/guide.pdf');assert.equal(pdf.status(),200);assert.match(pdf.headers()['content-type'],/application\/pdf/);assert.match(pdf.headers()['cache-control'],/private/);assert.match(pdf.headers()['x-robots-tag'],/noindex/);const bytes=await pdf.body();assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.equal(createHash('sha256').update(bytes).digest('hex'),createHash('sha256').update(await readFile('cms/studio/docs/Guia-Nathalie-Studio-ES.pdf')).digest('hex'));assert.equal((await fetch(origin+'/api/guide.pdf')).status,401);
 await page.locator('[data-guide-start=seo]').click();await page.locator('.guide-tour-panel:not([hidden])').waitFor();await page.locator('[data-guide-next]').click();assert.match(await page.locator('#guide-step-title').textContent(),/Elige la sección/);await page.locator('[data-guide-exit]').click();
 await page.setViewportSize({width:390,height:844});await page.goto(origin+'/#guide');await page.locator('.guide-learning').waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/seo-guide-live-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);await page.request.post(origin+'/api/logout',{headers:{Origin:origin},data:{}});console.log('Live Firefox artist checks passed: protected red fields, dedicated password, relock, interactive tour, mobile and authenticated PDF matching the reviewed artifact. No content saved or published.');
}finally{await browser.close();}
