// Isolated Firefox fixtures: no customer write, deployment, mail or contact request.
import {firefox} from '@playwright/test';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {createStudioServer} from './server.mjs';
import siteMap from './site-map.json' with {type:'json'};
const server=createStudioServer({cms:'http://unused.test',secret:'isolated-publication-fixture-secret-32-chars'});
server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port,browser=await firefox.launch();
let status={phase:'idle',message:'Los cambios publicados se actualizarán automáticamente al guardar.'},saved=0,retries=0;
const row={id:'recital-fixture',date:'2026-12-02',title:'Recital confirmado',status:'published',venue:'Teatro',city:'Viena',ensemble:'Ensemble',url:'',ticket_status:'free'};
const waiting=()=>({phase:'building',pending:true,message:'Espera unos minutos y luego verifica. Estamos publicando tus cambios.'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(path==='/api/publication')return route.fulfill({json:{...status,url:'https://www.nathaliepenacomas.net/es/'}});
  if(path==='/api/content/concerts/recital-fixture'&&request.method()==='PATCH'){
   Object.assign(row,request.postDataJSON());saved++;status=waiting();return route.fulfill({json:{data:row,publication:status}});
  }
  if(path==='/api/publish'&&request.method()==='POST'){retries++;status=waiting();return route.fulfill({json:{ok:true,publication:status}});}
  if(path==='/api/preview')return route.fulfill({contentType:'text/html',body:'<html><body><section id="schedule">Agenda</section></body></html>'});
  const fixtures={
   '/api/config':{preview:'https://preview.example/es/',publication:{enabled:true,url:'https://www.nathaliepenacomas.net/es/'},translationReady:true},
   '/api/session':{mode:'cms',name:'Isolated fixture'},'/api/site-map':siteMap,
   '/api/content':{content:{concerts:[row],gallery:[],albums:[],videos:[],site_images:[],site_texts:[]}},
  };
  return route.fulfill({status:fixtures[path]?200:404,json:fixtures[path]||{error:'Unexpected fixture route'}});
 });
 await page.goto(origin+'/#concerts');await page.locator('.agenda-month-grid').waitFor();
 assert((await page.locator('.language-page').first().getAttribute('href')).startsWith('https://www.nathaliepenacomas.net/'));
 await page.locator('#agenda-month').selectOption('12');await page.locator('[data-edit=recital-fixture]').click();
 await page.locator('#editor [name=title]').fill('Mi recital actualizado');await page.locator('#editor-form [type=submit]').click();
 const banner=page.locator('#publication-status');await banner.locator('p').filter({hasText:'Espera unos minutos y luego verifica'}).waitFor();
 assert.equal(saved,1);assert.equal(retries,0);assert.equal(await banner.locator('a').count(),0);
 assert.equal(await page.locator('#editor').isVisible(),false);
 await page.screenshot({path:'/tmp/npc-publication-pending.png'});
 await page.reload();await banner.locator('p').filter({hasText:'Espera unos minutos y luego verifica'}).waitFor();
 assert.equal(await banner.getAttribute('data-phase'),'building');
 status={phase:'published',pending:false,publishedAt:'2026-11-29T23:00:00Z',message:'Sitio publicado. Tus últimos cambios ya están visibles.'};
 await banner.locator('a').waitFor({timeout:10000});assert.equal(await banner.getAttribute('data-phase'),'published');
 assert.equal(await banner.locator('a').getAttribute('href'),'https://www.nathaliepenacomas.net/es/');
 await page.screenshot({path:'/tmp/npc-publication-confirmed.png'});
 status={phase:'error',canRetry:true,message:'No se pudo publicar el sitio. Tus cambios están guardados. Pulsa Reintentar publicación.'};
 await page.reload();await banner.getByRole('button',{name:'Reintentar publicación'}).click();
 await banner.locator('p').filter({hasText:'Espera unos minutos'}).waitFor();assert.equal(retries,1);assert.equal(await banner.locator('a').count(),0);
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:'/tmp/npc-publication-mobile.png'});
 await page.evaluate(()=>location.hash='guide');await page.locator('#guide-start').waitFor();
 assert.match(await page.locator('.guide-callout').textContent(),/Guardar y publicar automáticamente/);
 assert.doesNotMatch(await page.locator('#guide-manual').textContent(),/requiere después una publicación del equipo responsable/);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({browser:'Firefox',saveStartsTracking:true,noExtraPublishClick:true,pendingSurvivesReload:true,successOnlyAfterConfirmation:true,retry:true,mobile:true,isolatedRecordWrites:saved,realDeployments:0}));
}finally{await browser.close();server.closeAllConnections();server.close();}
