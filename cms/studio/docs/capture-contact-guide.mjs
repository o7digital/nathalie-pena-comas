// Read-only account and public contact screens for the Spanish manual.
import {firefox} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const studio=process.env.STUDIO_TEST_URL||'https://studio-dev-4236.up.railway.app';
const site=process.env.STUDIO_GUIDE_SITE_URL||'http://localhost:4322';
if(studio!=='https://studio-dev-4236.up.railway.app'||!['http://localhost:4322','http://127.0.0.1:4322'].includes(site)||!process.env.STUDIO_TEST_PASSWORD)throw Error('Use the authorized dev Studio and local website preview.');
const output='cms/studio/docs/screenshots';await mkdir(output,{recursive:true});
const browser=await firefox.launch();
try{
 const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'});page.setDefaultTimeout(45000);
 await page.route(studio+'/api/**',route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(!['GET','HEAD'].includes(request.method())&&!['/api/login','/api/logout'].includes(path))throw Error('Guide capture must not modify content or send a code.');
  return route.continue();
 });
 await page.goto(studio+'/#account',{waitUntil:'domcontentloaded'});
 await page.locator('#login-form [name=email]').fill(process.env.STUDIO_TEST_USERNAME||'nathalie');
 await page.locator('#login-form [name=password]').fill(process.env.STUDIO_TEST_PASSWORD);
 const login=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/login');
 await page.locator('#login-form [type=submit]').click();
 if((await login).status()!==200)throw Error('The artist handoff login could not be verified.');
 await page.locator('#account-password-request').waitFor();await page.evaluate(()=>document.fonts.ready);
 if(await page.locator('#account-password-request [name=currentPassword]').inputValue())throw Error('Never capture a password.');
 await page.locator('#main').screenshot({path:output+'/35-mi-cuenta.png'});
 await page.request.post(studio+'/api/logout',{headers:{Origin:studio},data:{}});
 const publicPage=await browser.newPage({viewport:{width:1280,height:1100},reducedMotion:'reduce'});
 await publicPage.addInitScript(()=>localStorage.setItem('npc-consent-v1',JSON.stringify({analytics:false,marketing:false,time:Date.now()})));
 await publicPage.route('**/*',route=>{
  if(!['GET','HEAD'].includes(route.request().method()))throw Error('Do not submit a public form while capturing its guide.');
  return route.continue();
 });
 await publicPage.goto(site+'/es/#contact');await publicPage.evaluate(()=>document.fonts.ready);
 await publicPage.locator('#contact .contact-content').screenshot({path:output+'/36-formulario-web.png'});
 await publicPage.locator('[data-olivia-open]').click();await publicPage.locator('[data-olivia-contact-open]').click();
 await publicPage.locator('.olivia-contact-panel').screenshot({path:output+'/37-formulario-nath-ai.png'});
 const manifest=JSON.parse(await readFile(output+'/manifest.json','utf8'));
 const screens=[['35-mi-cuenta','#main'],['36-formulario-web','#contact .contact-content'],['37-formulario-nath-ai','.olivia-contact-panel']].map(([id,screen])=>({id,file:id+'.png',screen}));
 manifest.screenshots=[...manifest.screenshots.filter(row=>!screens.some(screen=>screen.id===row.id)),...screens];
 await writeFile(output+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
 console.log('Guide captures updated: Mi cuenta, Contacto and Nath AI; no content changes, code requests or emails.');
}finally{await browser.close();}
