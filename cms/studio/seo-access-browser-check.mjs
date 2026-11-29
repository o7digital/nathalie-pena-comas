import {firefox} from '@playwright/test';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createStudioServer} from './server.mjs';
import siteMap from './site-map.json' with {type:'json'};
const server=createStudioServer({cms:'http://unused.test',secret:'isolated-seo-unlock-guide-check-32-characters'});server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
const browser=await firefox.launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[],content={gallery:[],videos:[],albums:[],concerts:[],site_images:[],site_texts:[]};let access={eligible:true,configured:true,unlocked:false,until:null};page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;if(req.method()==='POST')writes.push(path);
  if(path==='/api/seo-access/unlock'){if(req.postDataJSON().password!=='test-SEO-pass')return route.fulfill({status:403,json:{error:'La contraseña de superusuario SEO no es correcta.'}});access={...access,unlocked:true,until:Date.now()+900000};return route.fulfill({json:access});}
  if(path==='/api/seo-access/lock'){access={...access,unlocked:false,until:null};return route.fulfill({json:access});}
  const data={'/api/config':{preview:origin+'/es/',translationReady:true},'/api/session':{email:'artist@example.test',name:'Nathalie',seoAccess:access},'/api/seo-access':access,'/api/site-map':siteMap,'/api/content':{content,seoRules:[]}};
  return route.fulfill({status:Object.hasOwn(data,path)?200:404,json:data[path]||{error:'Unavailable in isolated guide check'}});
 });
 await page.goto(origin+'/#about');await page.locator('[data-section-form=about]').waitFor({state:'attached'});await page.locator('.studio-text-fields > summary').click();
 const titleKey=siteMap.sections.find(section=>section.id==='about').fields.find(field=>field.label==='Título').key;
 const title=page.locator('[data-text-key='+JSON.stringify(titleKey)+']'),green=page.locator('.copy-field[data-editing-kind=text] textarea').first();
 assert(!(await title.evaluate(n=>n.readOnly)));assert(!(await green.evaluate(n=>n.readOnly)));await green.fill('Borrador verde conservado');await title.fill('Título editable sin contraseña SEO');
 await page.locator('#navigation a[href="#seo"]').click();
 await page.getByRole('button',{name:'Introducir contraseña SEO',exact:true}).click();await page.locator('#seo-unlock input').fill('wrong');await page.locator('#seo-unlock [type=submit]').click();await page.locator('#seo-unlock [role=alert]').filter({hasText:'no es correcta'}).waitFor();assert.equal(await page.locator('#seo-unlock input').inputValue(),'');
 await page.locator('#seo-unlock input').fill('test-SEO-pass');await page.locator('#seo-unlock [type=submit]').click();await page.locator('#seo-unlock').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Volver a proteger',exact:true}).click();await page.locator('#seo-elevation').filter({hasText:'requieren tu contraseña'}).waitFor();
 await page.locator('#navigation a[href="#about"]').click();await page.locator('.studio-text-fields > summary').click();assert(!(await title.evaluate(n=>n.readOnly)));assert.equal(await title.inputValue(),'Título editable sin contraseña SEO');assert.equal(await green.inputValue(),'Borrador verde conservado');
 await page.locator('#navigation a[href="#seo"]').click();await page.locator('.seo-section-grid a[href="#about"]').click();assert(await page.locator('[data-seo-form=about] [name=protected_keywords]').isDisabled());
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Introducir contraseña SEO',exact:true}).click();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/seo-unlock-mobile.png'});await page.keyboard.press('Escape');assert.equal(await page.locator('#seo-unlock input').inputValue(),'');
 await page.goto(origin+'/#guide');await page.locator('[data-guide-start=photos]').waitFor();const before=writes.length;
 for(const [id,steps]of [['photos',4],['texts',4],['seo',4],['agenda',3],['preview',3]]){
  await page.locator(`[data-guide-start=${id}]`).click();await page.locator('.guide-tour-panel:not([hidden])').waitFor();for(let n=0;n<steps;n++)await page.locator('[data-guide-next]').click();await page.locator('.guide-learning').waitFor();
 }
 assert.equal(writes.length,before,'Guided tours must never save or publish');assert.match(await page.locator('.guide-completion').textContent(),/5 de 5/);await page.reload();await page.locator('.guide-completion').filter({hasText:'5 de 5'}).waitFor();
 await page.locator('#guide-search').fill('HEIC');assert((await page.locator('.guide-section:not([hidden])').count())<10);await page.locator('#guide-search').fill('');assert.equal(await page.locator('.guide-section:not([hidden])').count(),10);
 await page.locator('[data-guide-reset]').click();assert.match(await page.locator('.guide-completion').textContent(),/0 de 5/);assert(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes('test-SEO-pass'));assert.deepEqual(errors,[]);
 await page.screenshot({path:'test-results/interactive-guide-mobile.png',fullPage:true});console.log('Firefox SEO and interactive guide passed: wrong/right password, editable titles, separate SEO settings, retained drafts, relock, mobile, five tours without writes, saved progress, search and reset.');
}finally{await browser.close();server.closeAllConnections();server.close();}
