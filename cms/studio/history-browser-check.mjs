// Isolated Firefox fixtures; no customer content or journal is changed.
import {firefox} from '@playwright/test';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {createStudioServer} from './server.mjs';
import siteMap from './site-map.json' with {type:'json'};
const server=createStudioServer({cms:'http://unused.test',secret:'isolated-history-browser-fixture-secret-32-chars'});
server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port,browser=await firefox.launch();
const entry={id:101,timestamp:'2026-12-06T21:25:33.443Z',action:'update',collection:'concerts',item:'concert-fixture',actor:{id:'artist-id',name:'Nathalie Peña-Comas',email:'artist@example.test'},source:'studio',requestId:'request-fixture'};
let allowed=true,fail=false,requests=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;requests.push({path,method:request.method(),query:url.search});
  if(path==='/api/history'&&fail){fail=false;return route.fulfill({status:503,json:{error:'No se pudo leer el historial.'}});}
  if(path==='/api/history')return route.fulfill({json:{entries:[{...entry,id:url.searchParams.has('before')?99:101}],next:url.searchParams.has('before')?null:'100'}});
  if(path==='/api/history/101')return route.fulfill({json:{entry,subject:{title:'Quinto Elemento',locale:null,automatic:false},versions:[{id:200,beforeAvailable:true,changes:[{field:'title',before:'Título anterior',after:'Nuevo <script>window.historyInjected=true</script>'}]}]}});
  const data={
   '/api/config':{preview:'https://preview.example/es/'},'/api/session':{name:'Nathalie Peña-Comas',history:{available:allowed}},'/api/site-map':siteMap,
   '/api/content':{content:{gallery:[],albums:[],videos:[],concerts:[],site_images:[],site_texts:[]}},
  };
  return route.fulfill({status:Object.hasOwn(data,path)?200:404,json:data[path]||{error:'Unexpected fixture request'}});
 });
 await page.goto(origin+'/#history');await page.getByRole('heading',{name:'Historial de cambios',exact:true}).waitFor();
 await page.locator('.history-entry').waitFor();assert.equal(await page.locator('#navigation a[href="#history"]').count(),1);
 await page.getByText('Ver los cambios',{exact:true}).click();await page.getByText('Título anterior',{exact:true}).waitFor();
 assert.match(await page.locator('.history-detail').textContent(),/Nuevo <script>/);assert.equal(await page.evaluate(()=>window.historyInjected),undefined);
 await page.getByRole('button',{name:'Ver cambios anteriores',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.history-entry').length===2);
 assert(requests.some(r=>r.path==='/api/history'&&r.query.includes('before=100')));
 await page.getByLabel('Contenido',{exact:true}).selectOption('concerts');await page.waitForFunction(()=>document.querySelectorAll('.history-entry').length===1);
 assert(requests.some(r=>r.query.includes('collection=concerts')));
 fail=true;await page.getByRole('button',{name:'Actualizar historial',exact:true}).click();await page.getByRole('alert').filter({hasText:'No se pudo leer el historial.'}).waitFor();
 await page.getByRole('button',{name:'Actualizar historial',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-history-error]').textContent);
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('.history-entry details summary').click();await page.getByText('Título anterior',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'/tmp/npc-studio-history-mobile.png',fullPage:true});
 allowed=false;await page.goto(origin+'/#overview');await page.reload();await page.locator('#navigation a[href="#overview"]').waitFor();
 assert.equal(await page.locator('#navigation a[href="#history"]').count(),0);
 assert.deepEqual(errors,[]);assert(requests.every(r=>r.method==='GET'));
 console.log('Firefox history: authors, before/after, escaped content, filters, pagination, recovery, mobile and private navigation verified.');
}finally{await browser.close();server.closeAllConnections();server.close();}
