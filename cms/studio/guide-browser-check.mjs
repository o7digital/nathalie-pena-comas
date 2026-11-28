import {firefox} from '@playwright/test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createStudioServer} from './server.mjs';
import siteMap from './site-map.json' with {type:'json'};
const server=createStudioServer({cms:'http://unused.test',secret:'isolated-guide-photo-batch-test-32-characters'});server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
const browser=await firefox.launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],content={gallery:[],videos:[],albums:[],concerts:[],site_images:[],site_texts:[]};page.on('pageerror',e=>errors.push(e.message));let uploads=0,release;
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/upload'){uploads++;await new Promise(resolve=>release=resolve);return route.fulfill({status:201,json:{data:{id:'00000000-0000-4000-a000-000000000001'}}});}
  if(path==='/api/content/gallery'&&route.request().method()==='POST'){const row={id:'qa-photo',...route.request().postDataJSON()};content.gallery.push(row);return route.fulfill({status:201,json:{data:row}});}
  const result={'/api/config':{preview:origin+'/es/',translationReady:true},'/api/session':{name:'Guide QA'},'/api/site-map':siteMap,'/api/content':{content,seoRules:[]}};
  return route.fulfill({status:Object.hasOwn(result,path)?200:404,json:result[path]||{error:'Unavailable in isolated guide check'}});
 });
 await page.goto(origin+'/#guide');await page.getByRole('heading',{name:'Guía de Nathalie Studio',exact:true}).waitFor();assert.equal(await page.locator('[data-guide-start]').count(),5);assert.equal(await page.locator('#navigation a[aria-current=page]').textContent(),'Guía de uso');
 await page.evaluate(()=>{window.guidePrintCalls=0;window.print=()=>window.guidePrintCalls++;});await page.getByRole('button',{name:'Imprimir o guardar en PDF'}).click();assert.equal(await page.evaluate(()=>window.guidePrintCalls),1);
 await page.emulateMedia({media:'print'});assert.equal(await page.locator('.sidebar').evaluate(n=>getComputedStyle(n).display),'none');assert.equal(await page.locator('.studio-guide').evaluate(n=>getComputedStyle(n).display),'block');assert.equal(await page.locator('#guide-title').evaluate(n=>getComputedStyle(n).color),'rgb(17, 17, 17)');await page.emulateMedia({media:'screen'});
 await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/studio-guide-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'test-results/studio-guide-mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.locator('#navigation a[href="#gallery"]').click();await page.locator('.page-head [data-action=new]').waitFor();
 const photo={name:'QA portrait.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')};
 await page.locator('#gallery-upload').setInputFiles([photo,{name:'phone.heic',mimeType:'image/heic',buffer:Buffer.from('unsupported')}]);await page.locator('#toast').filter({hasText:'No se ha subido ninguna foto'}).waitFor();assert.equal(uploads,0,'Invalid selection must not create a partial batch');
 await page.locator('#gallery-upload').setInputFiles(photo);await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Subiendo fotografía'));while(!release)await new Promise(r=>setTimeout(r,10));
 await page.locator('#gallery-upload').setInputFiles({...photo,name:'Duplicate attempt.png'});await page.locator('#toast').filter({hasText:'Ya hay fotografías en proceso'}).waitFor();assert.equal(uploads,1,'A repeated selection must not duplicate an in-flight batch');release();await page.locator('#toast').filter({hasText:'fotografía añadida'}).waitFor();assert.equal(content.gallery.length,1);assert.equal(content.gallery[0].status,'draft');assert.deepEqual(errors,[]);
 console.log('Firefox guide and photo batch checks passed: navigation, print layout, mobile, whole-selection validation and duplicate-transfer prevention.');
}finally{await browser.close();server.closeAllConnections();server.close();}
