// Tests only synthetic draft photos in Nathalie's dev Studio; cleans up its own records/files.
import {firefox} from '@playwright/test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
const origin=process.env.STUDIO_TEST_URL||'https://studio-dev-4236.up.railway.app';
const cms=process.env.PUBLIC_URL;
if(cms!=='https://directus-dev-9ae1.up.railway.app'||!process.env.ADMIN_TOKEN||!process.env.STUDIO_TEST_PASSWORD)throw Error('Use Nathalie dev cleanup credentials and the artist test password.');
if(!['https://studio-dev-4236.up.railway.app','http://127.0.0.1:4380'].includes(origin))throw Error('Unexpected Studio test target.');
const prefix='Photo QA '+randomUUID().replaceAll('-',''),files=new Set(),records=new Set(),errors=[];
async function directus(path,method='GET',body){
 const r=await fetch(cms+path,{method,headers:{Authorization:'Bearer '+process.env.ADMIN_TOKEN,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error(`Photo QA cleanup ${method} ${path.split('?')[0]}: ${r.status}`);
 return r.status===204?null:(await r.json()).data;
}
const browser=await firefox.launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
 page.on('response',async r=>{try{if(r.ok()&&r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/upload'){const data=await r.json();if(data.data?.id)files.add(data.data.id);}}catch{}});
 await page.goto(origin+'/#gallery');await page.locator('#login-form [name=email]').fill(process.env.STUDIO_TEST_USERNAME||'nathalie');await page.locator('#login-form [name=password]').fill(process.env.STUDIO_TEST_PASSWORD);await page.locator('#login-form [type=submit]').click();
 await page.locator('.page-head [data-action=new]').waitFor();assert.match(await page.locator('#account-name').textContent(),/Nathalie/);console.log('Artist login and gallery verified in Firefox.');
 const png=Buffer.from(await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=320;c.height=240;const x=c.getContext('2d');x.fillStyle='#244d82';x.fillRect(0,0,320,240);return Array.from(new Uint8Array(await(await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer()));}));
 const saved=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/content/gallery');
 const chooser=page.waitForEvent('filechooser');await page.locator('.page-head [data-action=new]').click();await(await chooser).setFiles({name:prefix+'.png',mimeType:'image/png',buffer:png});
 const created=await saved;assert.equal(created.status(),201,'Artist photo draft creation');const row=(await created.json()).data;records.add(row.id);files.add(row.image);assert.equal(row.status,'draft');console.log('Photo uploaded and saved as a draft.');
 await page.getByRole('button',{name:'Editar '+prefix,exact:true}).click();
 await page.waitForFunction(()=>{const i=document.querySelector('#editor-photo img');return i?.complete&&i.naturalWidth>0;});
 await page.locator('#editor [name=credit]').fill('Temporary synthetic verification');
 const uploaded=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/upload');await page.locator('#editor-upload').setInputFiles({name:prefix+' replacement.png',mimeType:'image/png',buffer:png});const replacement=await uploaded;assert.equal(replacement.status(),201);const image=(await replacement.json()).data.id;files.add(image);
 await page.waitForFunction(id=>document.querySelector('#editor-photo img')?.src.includes(id),image);
 const updated=page.waitForResponse(r=>r.request().method()==='PATCH'&&new URL(r.url()).pathname==='/api/content/gallery/'+row.id);await page.locator('#editor-form [type=submit]').click();assert.equal((await updated).status(),200);await page.locator('#editor').waitFor({state:'hidden'});
 await page.reload();await page.getByRole('button',{name:'Editar '+prefix,exact:true}).click();assert.equal(await page.locator('#editor [name=credit]').inputValue(),'Temporary synthetic verification');assert((await page.locator('#editor-photo img').getAttribute('src')).includes(image));
 await page.waitForFunction(()=>{const i=document.querySelector('#editor-photo img');return i?.complete&&i.naturalWidth>0;});
 const imageUrl=await page.locator('#editor-photo img').getAttribute('src');assert.equal((await fetch(origin+imageUrl)).status,401,'Photo preview requires authentication');
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/studio-photo-live-mobile.png'});await page.locator('#cancel-editor').click();
 if(process.env.STUDIO_CHECK_GUIDE==='1'){
  await page.goto(origin+'/#guide');await page.getByRole('heading',{name:'Guía de Nathalie Studio',exact:true}).waitFor();assert(await page.getByRole('button',{name:'Imprimir o guardar en PDF'}).isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'test-results/studio-guide-live-mobile.png',fullPage:true});
 }
 await page.request.post(origin+'/api/logout',{headers:{Origin:origin},data:{}});assert.equal((await page.request.get(origin+'/api/content')).status(),401);assert.deepEqual(errors,[]);
 console.log('Firefox artist photo checks passed: upload, private preview, draft, replacement, credit persistence after reload, mobile and logout'+(process.env.STUDIO_CHECK_GUIDE==='1'?', user guide.':'.'));
}finally{
 await browser.close();const failures=[];
 try{const filter=encodeURIComponent(JSON.stringify({title:{_starts_with:prefix}}));for(const r of await directus('/items/gallery?limit=-1&filter='+filter)){records.add(r.id);if(r.image)files.add(r.image);}}catch(e){failures.push(e.message);}
 for(const id of records)try{const filter=encodeURIComponent(JSON.stringify({key:{_starts_with:`content:gallery:${id}:`}}));const texts=await directus('/items/site_texts?limit=-1&fields=id&filter='+filter);if(texts.length)await directus('/items/site_texts','DELETE',texts.map(r=>r.id));await directus('/items/gallery/'+encodeURIComponent(id),'DELETE');}catch(e){failures.push(e.message);}
 for(const id of files)try{await directus('/files/'+encodeURIComponent(id),'DELETE');}catch(e){failures.push(e.message);}
 if(failures.length)throw Error('Photo QA cleanup needs attention: '+failures.join('; '));
 console.log('Only synthetic QA drafts and their uploaded files were removed; no publication triggered.');
}
