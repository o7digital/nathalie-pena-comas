// Read-only screenshots of the real Studio UI. Never saves content, sends mail or publishes.
import {firefox} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.STUDIO_TEST_URL||'http://127.0.0.1:4380';
if(!['http://127.0.0.1:4380','https://studio-dev-4236.up.railway.app'].includes(origin)||!process.env.STUDIO_TEST_PASSWORD)throw Error('Use an authorized Nathalie Studio session and approved dev Studio.');
const output='cms/studio/docs/screenshots';await mkdir(output,{recursive:true});const browser=await firefox.launch(),manifest=[];
try{
 const page=await browser.newPage({viewport:{width:1280,height:960},reducedMotion:'reduce'});page.setDefaultTimeout(45000);const blocked=[];
 await page.route(origin+'/api/**',route=>{const r=route.request(),path=new URL(r.url()).pathname;if(!['GET','HEAD'].includes(r.method())&&!['/api/login','/api/logout','/api/seo-access/unlock','/api/seo-access/lock'].includes(path)){blocked.push(path);return route.abort('blockedbyclient');}return route.continue();});
 async function capture(id,selector='#main',maxHeight=730){
  await page.evaluate(()=>document.fonts.ready);const node=page.locator(selector).first();await node.waitFor({state:'visible'});await node.evaluate(n=>n.scrollIntoView({block:'start',behavior:'instant'}));await page.waitForLoadState('networkidle',{timeout:10000}).catch(()=>{});
  const frame=page.locator('.visual-editor iframe');if(await frame.count())await frame.evaluate(async node=>{await node.contentDocument?.fonts.ready;await new Promise(resolve=>node.contentWindow.requestAnimationFrame(()=>node.contentWindow.requestAnimationFrame(resolve)));});
  const box=await node.boundingBox(),height=Math.min(box.height,maxHeight,960-Math.max(0,box.y));if(height<40)throw Error('Screenshot region unavailable: '+id);
  await page.screenshot({path:output+'/'+id+'.png',clip:{x:Math.max(0,box.x),y:Math.max(0,box.y),width:Math.min(box.width,1280-Math.max(0,box.x)),height}});manifest.push({id,file:id+'.png',screen:selector});console.log('Captured',id);
 }
 async function section(id){await page.evaluate(id=>location.hash=id,id);await page.waitForFunction(id=>document.querySelector('#navigation a[aria-current=page]')?.getAttribute('href')==='#'+id,id);await page.waitForLoadState('networkidle',{timeout:10000}).catch(()=>{});const loading=page.locator('.visual-loading');if(await loading.count())await loading.waitFor({state:'hidden'});const frame=page.locator('.visual-editor iframe');if(await frame.count())await frame.evaluate(async node=>{await node.contentDocument?.fonts.ready;});}
 await page.goto(origin);await capture('01-acceso','#login-view',900);await page.locator('#login-form [name=email]').fill(process.env.STUDIO_TEST_USERNAME||'nathalie');await page.locator('#login-form [name=password]').fill(process.env.STUDIO_TEST_PASSWORD);await page.locator('#login-form [type=submit]').click();await page.locator('.kpi').first().waitFor();await capture('02-resumen');await capture('03-menu','#sidebar',920);
 await section('about');await capture('04-editor-visual','.visual-editor');await page.locator('.studio-text-fields > summary').click();await capture('05-textos-traducciones','.studio-text-fields');
 const frame=page.frameLocator('.visual-editor iframe'),byKey=key=>'[data-studio-text='+JSON.stringify(JSON.stringify({key}))+']';
 await section('repertorio');await frame.locator(byKey('copy:G. Bizet')).first().click();await capture('33-repertorio','.visual-editor');
 await section('about');await frame.locator(byKey('biography:countries')).first().click();await capture('34-biografia','.visual-editor');
 await section('seo');await page.getByRole('button',{name:'Introducir contraseña SEO',exact:true}).click();await capture('06-clave-seo','#seo-unlock');await page.keyboard.press('Escape');
 await section('seo');await capture('07-seo-secciones');await page.locator('.seo-section-grid a[href="#about"]').click();await capture('08-reglas-seo','[data-seo-panel=about]');
 await section('gallery');await capture('09-galeria');const photo=page.locator('.media-card [data-edit]').first();if(await photo.count()){await photo.click();await capture('10-ficha-foto','#editor');await page.locator('#cancel-editor').click();}
 await section('videos');await capture('11-videos');await page.locator('.page-head [data-action=new]').click();await capture('12-subir-video','#editor');await page.locator('#cancel-editor').click();
 await section('albums');await capture('13-discografia');await page.locator('.media-card [data-edit]').first().click();await capture('14-ficha-album','#editor');await page.locator('#cancel-editor').click();
 await section('concerts');await capture('15-agenda');await page.locator('.page-head [data-action=new]').click();await capture('16-actuacion','#editor');await page.locator('#cancel-editor').click();
 await section('settings');await capture('17-ajustes');await section('privacy');await capture('18-privacidad');
 await section('arm');await page.locator('[data-arm-new=clients]').first().waitFor();await capture('19-relaciones','.arm-head',350);await page.locator('[data-arm-new=clients]').first().click();await capture('20-contacto','#arm-editor');await page.keyboard.press('Escape');
 await page.locator('[data-arm-import]').click();await capture('21-importar','#arm-editor');await page.keyboard.press('Escape');
 await page.locator('[data-arm-tab=deals]').click();await page.locator('[data-arm-new=deals]').click();await capture('22-propuesta','#arm-editor');await page.keyboard.press('Escape');await page.locator('[data-arm-tab=tasks]').click();await page.locator('[data-arm-new=tasks]').click();await capture('23-tarea','#arm-editor');await page.keyboard.press('Escape');
 await page.locator('[data-arm-tab=clients]').click();const query=page.locator('#arm-search');if(await query.count())await query.fill('Manual sin destinatarios 7ba91a');else{const q=page.locator('.arm-search input,input[placeholder*="Buscar"]').first();await q.fill('Manual sin destinatarios 7ba91a');}await page.locator('[data-arm-compose-selection]').click();await page.locator('#olivia-composer').waitFor();if(await page.locator('#olivia-composer .olivia-recipients [name=recipient]').count())throw Error('Do not capture personal recipients.');await capture('24-correo','#olivia-composer');await page.keyboard.press('Escape');
 await section('social');await page.locator('.social-toolbar').waitFor();await capture('25-redes');await page.locator('[data-social-tab=connections]').click();await capture('26-cuentas-sociales');await page.locator('[data-social-tab=composer]').click();await capture('27-publicacion');
 await section('analytics');await page.locator('.reporting-head').waitFor();await capture('28-informes');await section('subscription');await capture('29-suscripcion');
 await section('guide');await capture('30-guia');await page.locator('[data-guide-start=seo]').click();await page.locator('.guide-tour-panel:not([hidden])').waitFor();await capture('31-recorrido','.guide-tour-panel');await page.locator('[data-guide-exit]').click();
 await page.setViewportSize({width:390,height:844});await page.goto(origin+'/#guide');await page.locator('.guide-learning').waitFor();await capture('32-movil','#main',740);
 if(blocked.length)throw Error('A capture tried to write content: '+blocked.join(', '));await page.request.post(origin+'/api/logout',{headers:{Origin:origin},data:{}});await writeFile(output+'/manifest.json',JSON.stringify({source:'Interfaz real de Nathalie Studio en desarrollo; sin guardar contenido, publicar ni enviar mensajes.',screenshots:manifest},null,2)+'\n');
 console.log('Read-only Spanish manual capture complete:',manifest.length,'screenshots.');
}finally{await browser.close();}
