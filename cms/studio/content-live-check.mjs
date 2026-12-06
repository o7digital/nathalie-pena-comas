// Read-only artist audit. Never saves a section or triggers a publication.
import {firefox} from '@playwright/test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';

const origin=process.env.STUDIO_TEST_URL||'https://studio-dev-4236.up.railway.app';
if(origin!=='https://studio-dev-4236.up.railway.app'||!process.env.STUDIO_TEST_PASSWORD)throw Error('Use the Nathalie Studio artist test credentials.');
const browser=await firefox.launch(),coverage=[],errors=[],failures=[],blockedWrites=[],pageLinks=new Set();
try{
 const page=await browser.newPage({viewport:{width:1500,height:1000}});page.setDefaultTimeout(60000);
 page.on('pageerror',error=>errors.push(error.message));
 page.on('response',response=>{const url=new URL(response.url());if(url.origin===origin&&url.pathname.startsWith('/api/')&&response.status()>=400)failures.push({path:url.pathname,status:response.status()});});
 await page.route('**/api/**',route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===origin&&!['GET','HEAD'].includes(request.method())){blockedWrites.push(url.pathname);return route.abort('blockedbyclient');}
  return route.continue();
 });
 // APIRequestContext is used only for these explicit authentication requests.
 const login=await page.request.post(origin+'/api/login',{headers:{Origin:origin},data:{email:process.env.STUDIO_TEST_USERNAME||'nathalie',password:process.env.STUDIO_TEST_PASSWORD,mode:'cms'}});
 assert.equal(login.status(),200,'Artist login');
 const mapResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/site-map');
 const contentResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/content'&&new URL(r.url()).searchParams.get('locale')==='es');
 await page.goto(origin+'/#home',{waitUntil:'domcontentloaded'});
 const siteMap=await(await mapResponse).json(),initial=await(await contentResponse).json();
 const spanish=new Map(initial.content.site_texts.filter(row=>row.locale==='es').map(row=>[row.key,row.value]));
 const frozenSections=new Set((initial.seoRules||[]).filter(rule=>rule.locked).map(rule=>rule.id));
 const frozenKeys=new Set(siteMap.sections.filter(section=>frozenSections.has(section.id)).flatMap(section=>section.fields.map(field=>field.key)));
 const allKeys=new Set();
 for(const section of siteMap.sections){
  await page.evaluate(id=>{location.hash=id;},section.id);
  const form=page.locator(`[data-section-form="${section.id}"]`);await form.waitFor({state:'attached'});
  await page.locator(`[data-text-tools="${section.id}"]`).evaluate(details=>{details.open=true;});
  const fields=await form.locator('[data-text-key]').evaluateAll(inputs=>inputs.map(input=>({key:input.dataset.textKey,value:input.value,disabled:input.disabled,readOnly:input.readOnly,valid:input.checkValidity()})));
  assert.equal(fields.length,section.fields.length,section.id+' field count');
  const byKey=new Map(fields.map(field=>[field.key,field]));assert.equal(byKey.size,fields.length);
  for(const field of section.fields){
   allKeys.add(field.key);const actual=byKey.get(field.key);assert(actual,section.id+': '+field.key);
   assert.equal(actual.value,spanish.get(field.key)??field.source,section.id+': saved value '+field.key);
   assert.equal(actual.disabled,frozenKeys.has(field.key),section.id+': edit permission '+field.key);
   assert.equal(actual.readOnly,false,section.id+': editable input '+field.key);
   assert(actual.valid,section.id+': invalid saved form field '+field.key);
  }
  assert.equal(await page.locator('[data-preview-locale]').count(),11,section.id+' language links');
  const links=await page.locator('[data-preview-locale]').evaluateAll(anchors=>anchors.map(anchor=>({locale:anchor.dataset.previewLocale,url:anchor.href})));
  const privatePage=section.page&&!['home','privacy'].includes(section.page);
  for(const link of links){
   const url=new URL(link.url);url.hash='';pageLinks.add(url.href);
   if(privatePage){assert.equal(url.origin,origin);assert.equal(url.pathname,'/api/preview');assert.equal(url.searchParams.get('page'),`/${link.locale}/${section.page}`);assert.equal(url.searchParams.get('view'),'1');}
   else assert.equal(url.pathname,`/${link.locale}/${section.page==='privacy'?'privacy/':''}`);
  }
  await page.waitForFunction(()=>document.querySelector('[data-visual-retry]')||document.querySelector('.visual-editor iframe')?.contentDocument?.querySelector('[data-studio-editable]'));
  assert.equal(await page.locator('[data-visual-retry]').count(),0,section.id+' visual preview');
  const editable=await page.locator('.visual-editor iframe').evaluate(frame=>frame.contentDocument.querySelectorAll('[data-studio-editable]').length);
  assert(editable>0,section.id+' visual editing targets');
  coverage.push({section:section.id,title:section.title,fields:fields.length,editable:fields.filter(field=>!field.disabled).length,visualTargets:editable,languageLinks:11});
  console.log(section.title+': '+fields.length+' fields and visual preview verified.');
 }
 for(const url of pageLinks){const response=await page.request.get(url);assert.equal(response.status(),200,'Page link '+new URL(url).pathname);if(new URL(url).origin===origin)assert(!/<(?:img|source)\b[^>]*\sdata-studio-src(?:set)?=/.test(await response.text()),'Standalone preview images must load without the visual editor');}
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile layout');
 assert.deepEqual(blockedWrites,[]);assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
 const result={browser:'Firefox',realArtistAccount:true,sections:coverage.length,uniqueFields:allKeys.size,coverage,pageLinksChecked:pageLinks.size,mobile:true,customerContentWrites:0,publicationRequests:0,consoleErrors:errors,failedRequests:failures};
 if(process.env.STUDIO_AUDIT_OUTPUT)await writeFile(process.env.STUDIO_AUDIT_OUTPUT,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result));
 await page.request.post(origin+'/api/logout',{headers:{Origin:origin},data:{}});
}finally{await browser.close();}
