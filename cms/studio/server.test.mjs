import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { createStudioServer } from './server.mjs';
import siteMap from './site-map.json' with {type:'json'};
import {targetLocales,sourceHash} from './translations.mjs';
import {hashSeoPassword} from './seo-access.mjs';
const seoPassword='private-test-SEO-password';
const seoPasswordHash=await hashSeoPassword(seoPassword);

async function setup(t, overrides = {}) {
 const reportingRows=[];const calls=[];const texts=structuredClone(overrides.texts||[]);const translationCalls=[];
 const upstream=http.createServer(async(req,res)=>{
  const chunks=[];for await(const part of req)chunks.push(part);
  const body=Buffer.concat(chunks).toString();
  calls.push({path:req.url,method:req.method,authorization:req.headers.authorization,accountToken:req.headers['x-studio-account-token'],agent:req.headers['user-agent'],body});
  res.setHeader('Content-Type','application/json');
  if(req.url==='/auth/login'&&overrides.invalidLogin){res.statusCode=401;return res.end(JSON.stringify({errors:[{extensions:{code:'INVALID_CREDENTIALS'}}]}));}
  if(req.url==='/auth/login')return res.end(JSON.stringify({data:{access_token:'private-access',refresh_token:'private-refresh',expires:900000}}));
  if(req.url==='/studio-account-password'&&req.method==='POST'){res.statusCode=204;return res.end();}
  if(req.url.startsWith('/users/me')&&overrides.expiredProfile){res.statusCode=401;return res.end(JSON.stringify({errors:[{extensions:{code:'TOKEN_EXPIRED'}}]}));}
  if(req.url.startsWith('/users/me')&&overrides.cmsLimitedProfile)return res.end(JSON.stringify({data:{id:overrides.cmsUserId||'owner'}}));
  if(req.url.startsWith('/users/me'))return res.end(JSON.stringify({data:{id:overrides.cmsUserId||'owner',email:overrides.cmsEmail || 'owner@example.test',first_name:overrides.cmsFirstName||'Owner',last_name:overrides.cmsLastName||''}}));
  if(req.url.startsWith('/activity?'))return res.end(JSON.stringify({data:overrides.historyRows||[]}));
  if(req.url==='/permissions/me')return res.end(JSON.stringify({data:Object.fromEntries(['gallery','albums','videos','concerts','site_images','site_texts','studio_reporting'].map(collection=>[collection,{read:{access:overrides.reportingReadDenied&&collection==='studio_reporting'?'none':'full',fields:['*']},create:{access:overrides.readOnly?'none':'full',fields:['*']},update:{access:overrides.readOnly?'none':'full',fields:['*']}}]))}));
  if(req.url==='/api/auth/login')return res.end(JSON.stringify({token:'private-crm-token',user:{tenantId:overrides.returnedTenant||'tenant-nathalie',email:'artist@example.test',name:'Artist'}}));
  if(req.url==='/api/auth/me')return res.end(JSON.stringify({user:{tenantId:overrides.returnedTenant||'tenant-nathalie',email:'artist@example.test'}}));
  if(req.url.startsWith('/api/editorial/'))return res.end(JSON.stringify(req.method==='GET'?{maps:[]}:{ok:true}));
  if(req.url==='/api/pipelines')return res.end(JSON.stringify([{id:'pipeline-1',name:'Artistic proposals'}]));
  if(req.url==='/api/pipelines/pipeline-1')return res.end(JSON.stringify({id:'pipeline-1',name:'Artistic proposals',stages:[{id:'stage-1',name:'New proposal',position:0}]}));
  if(req.url==='/api/clients')return res.end(JSON.stringify(req.method==='POST'?{id:'contact-1',...JSON.parse(body)}:[]));
  if(req.url.startsWith('/items/studio_reporting')){
   if(req.method==='GET')return res.end(JSON.stringify({data:reportingRows}));
   for(const row of JSON.parse(body)){const previous=reportingRows.find(r=>r.id===row.id);if(previous)Object.assign(previous,row);else reportingRows.push(row);}return res.end(JSON.stringify({data:JSON.parse(body)}));
  }
  if(req.url==='/api/tenant/reporting-plan')return res.end(JSON.stringify({amountMinor:1250,currency:'USD',automaticBilling:false}));
  if(req.url.startsWith('/items/site_texts')){
   if(req.method==='GET')return res.end(JSON.stringify({data:req.url.includes('/site_texts/')?texts.find(row=>row.id===req.url.split('/').at(-1).split('?')[0]):texts}));
   const rows=JSON.parse(body);for(const row of Array.isArray(rows)?rows:[rows]){const current=texts.find(value=>value.id===row.id);if(current)Object.assign(current,row);else texts.push(row);}return res.end(JSON.stringify({data:rows}));
  }
  if(/^\/items\/[^/?]+\//.test(req.url)&&req.method==='GET')return res.end(JSON.stringify({data:overrides.record||{id:'photo-1',title:'Photo',status:'draft'}}));
  if(req.url.startsWith('/items/'))return res.end(JSON.stringify({data:req.method==='GET'?[{id:'photo-1',title:'Photo',status:'draft'}]:{id:'saved'}}));
  if(req.url==='/hook')return res.end(JSON.stringify({job:{state:'PENDING'}}));
  res.statusCode=404;res.end('{}');
 });
 upstream.listen(0,'127.0.0.1');await once(upstream,'listening');
 const provider=`http://127.0.0.1:${upstream.address().port}`;
 const server=createStudioServer({cms:provider,crm:provider+'/api',secret:'test-session-secret-with-more-than-32-characters',secure:false,...(overrides.seoUnlocked?{adminEmail:'owner@example.test',seoPasswordHash}:{}),publishHook:provider+'/hook',translate:async sources=>{translationCalls.push(sources);return Object.fromEntries(targetLocales.map(locale=>[locale,Object.fromEntries(sources.map(row=>[row.key,locale+': '+row.value]))]));},...overrides});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin=`http://127.0.0.1:${server.address().port}`;
 t.after(()=>{server.closeAllConnections();upstream.closeAllConnections();server.close();upstream.close();});
 const request=(path,options={})=>fetch(origin+path,options);
 async function login(mode='cms') {
  const response=await request('/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:'owner@example.test',password:'private-password',mode})});
  let cookie=response.headers.get('set-cookie')?.split(';')[0];
  if(overrides.seoUnlocked&&response.ok&&mode==='cms'){const unlock=await request('/api/seo-access/unlock',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({password:seoPassword})});assert.equal(unlock.status,200);cookie=unlock.headers.get('set-cookie').split(';')[0];}
  return {response,cookie};
 }
 return {request,login,origin,calls,texts,translationCalls};
}

test('the private studio serves its login but never exposes server files or unauthenticated content',async t=>{
 const {request}=await setup(t);
 const page=await request('/');assert.equal(page.status,200);assert.match(await page.text(),/Tu universo/);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.equal((await request('/server.mjs')).status,404);
 assert.equal((await request('/api/content')).status,401);assert.equal((await request('/api/guide.pdf')).status,401);
 assert.equal((await request('/api/image/00000000-0000-4000-a000-000000000000')).status,401);
 assert.equal((await request('/api/session',{headers:{Cookie:'npc_studio=forged'}})).status,401);
});

test('private mail routes enforce Studio authorization and origin, save drafts before connection and seal Olivia cookies',async t=>{
 const rows=[],providerCalls=[];
 const mailDrafts={list:async owner=>structuredClone(rows.filter(row=>row.owner===owner)),save:async(owner,id,draft)=>{const row={id,owner,draft,updated_at:new Date().toISOString()};rows.push(row);return row;}};
 const mailFetch=async(url,options)=>{
  providerCalls.push({url,options});
  if(url.endsWith('/api/auth/login')){const headers=new Headers();headers.append('Set-Cookie','__Host-olivia_session=provider-opaque-session; Secure; HttpOnly; Path=/');headers.append('Set-Cookie','olivia_csrf=provider-csrf; Secure; Path=/');return Response.json({user:{email:'artist@example.test'},csrfToken:'provider-csrf'},{headers});}
  return Response.json({authenticated:true,user:{email:'artist@example.test'}});
 };
 const {request,login,origin}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor',adminEmail:'owner@example.test',serviceEmail:'service@example.test',servicePassword:'service-password',profiles:{ready:async()=>{},list:async()=>[],save:async()=>({})},mailDrafts,mailFetch});
 assert.equal((await request('/api/arm/mail/drafts')).status,401);
 const {cookie}=await login();
 const headers={Cookie:cookie,Origin:origin,'Content-Type':'application/json'};
 assert.equal((await request('/api/arm/mail/status',{headers})).status,200);
 const draft={contactIds:[],subject:'Write now, connect later',html:'<p>Private message</p>'};
 assert.equal((await request('/api/arm/mail/drafts',{method:'POST',headers:{...headers,Origin:'https://foreign.example'},body:JSON.stringify(draft)})).status,403);
 const saved=await request('/api/arm/mail/drafts',{method:'POST',headers,body:JSON.stringify(draft)});assert.equal(saved.status,200);assert.equal(rows[0].owner,'owner');assert.equal(providerCalls.length,0);
 assert.equal((await request('/api/arm/mail/drafts',{method:'POST',headers,body:JSON.stringify({...draft,tenant_id:'foreign'})})).status,400);
 const connected=await request('/api/arm/mail/connect',{method:'POST',headers,body:JSON.stringify({email:'artist@example.test',password:'mailbox-password',privacyAccepted:true})});
 assert.equal(connected.status,200);assert.deepEqual(await connected.json(),{connected:true,email:'artist@example.test'});
 const sealed=connected.headers.get('Set-Cookie');assert.match(sealed,/HttpOnly/);assert.doesNotMatch(sealed,/provider-opaque-session|provider-csrf|mailbox-password/);
 const status=await request('/api/arm/mail/status',{headers:{Cookie:sealed.split(';')[0]}});assert.equal((await status.json()).connected,true);
 assert.equal(providerCalls.at(-1).options.headers.Cookie,'__Host-olivia_session=provider-opaque-session; olivia_csrf=provider-csrf');
});

test('login stores encrypted HttpOnly cookies and only whitelisted content can be changed',async t=>{
 const {request,login,origin,calls}=await setup(t);
 const {response,cookie}=await login();assert.equal(response.status,200);
 assert.match(response.headers.get('set-cookie'),/HttpOnly/);assert.match(response.headers.get('set-cookie'),/SameSite=Strict/);
 assert.doesNotMatch(cookie,/private-access|private-refresh|private-password/);
 assert.deepEqual(await response.json(),{ok:true});
 assert.equal((await request('/api/content',{headers:{Cookie:cookie}})).status,200);
 const write=body=>request('/api/content/gallery/photo-1',{method:'PATCH',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await write({title:'A real edit',status:'draft'})).status,200);
 assert.equal((await write({title:'No',tenantId:'another-customer'})).status,400);
 assert.equal((await request('/api/content/directus_users',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:'{}'})).status,404);
 assert(calls.some(call=>call.method==='PATCH'&&call.body.includes('A real edit')));
});

test('invalid login credentials are distinguished from an expired authenticated session',async t=>{
 const invalid=await setup(t,{invalidLogin:true});const rejected=await invalid.login();
 assert.equal(rejected.response.status,401);assert.equal(rejected.cookie,undefined);
 const message=(await rejected.response.json()).error;assert.match(message,/usuario o la contraseña no son correctos/);assert.doesNotMatch(message,/sesión ha terminado|private-password/);
 const expired=await setup(t,{expiredProfile:true});const stale=await expired.login();
 assert.equal(stale.response.status,401);assert.match((await stale.response.json()).error,/sesión ha terminado/);
});

test('content can load a single language while the default contract retains every language',async t=>{
 const {request,login,calls}=await setup(t);const {cookie}=await login();
 const headers={Cookie:cookie};
 assert.equal((await request('/api/content?locale=es',{headers})).status,200);
 assert(calls.some(call=>call.path.startsWith('/items/site_texts?')&&new URL(call.path,'https://cms.test').searchParams.get('filter[locale][_eq]')==='es'));
 assert(!calls.some(call=>!call.path.startsWith('/items/site_texts?')&&call.path.includes('filter[locale]')));
 calls.length=0;assert.equal((await request('/api/content',{headers})).status,200);
 assert(calls.some(call=>call.path.startsWith('/items/site_texts?')&&!call.path.includes('filter[locale]')));
 calls.length=0;assert.equal((await request('/api/content?locale=invalid',{headers})).status,400);
 assert(!calls.some(call=>call.path.startsWith('/items/')));
});

test('cross-origin mutations are rejected before the CMS is changed',async t=>{
 const {request,login,calls}=await setup(t);const {cookie}=await login();
 const response=await request('/api/content/gallery/photo-1',{method:'PATCH',headers:{Cookie:cookie,Origin:'https://unrelated.example','Content-Type':'application/json'},body:JSON.stringify({title:'Must not save'})});
 assert.equal(response.status,403);assert(!calls.some(call=>call.method==='PATCH'));
});

test('only the verified artist or configured administrator can read the site history with its read-only connector',async t=>{
 const allowed=await setup(t,{historyToken:'private-history-reader',artistUserId:'owner',artistEmail:'owner@example.test'});
 assert.equal((await allowed.request('/api/history')).status,401);
 const {cookie}=await allowed.login(),headers={Cookie:cookie};
 const session=await(await allowed.request('/api/session',{headers})).json();assert.equal(session.history.available,true);
 assert.deepEqual(await(await allowed.request('/api/history',{headers})).json(),{entries:[],next:null});
 assert(allowed.calls.some(c=>c.path.startsWith('/activity?')&&c.authorization==='Bearer private-history-reader'));
 assert(!JSON.stringify(session).includes('private-history-reader'));
 const denied=await setup(t,{historyToken:'private-history-reader',artistUserId:'different-user',artistEmail:'artist@example.test'}),other=await denied.login();
 assert.equal((await denied.request('/api/history',{headers:{Cookie:other.cookie}})).status,403);
 assert(!denied.calls.some(c=>c.path.startsWith('/activity')));
 assert.equal((await allowed.request('/api/history',{method:'POST',headers:{...headers,Origin:allowed.origin},body:'{}'})).status,404);
});

test('CMS content and generated translations keep the actual user token and one Studio request identifier',async t=>{
 const {request,login,origin,calls}=await setup(t);const {cookie}=await login();
 const headers={Cookie:cookie,Origin:origin,'Content-Type':'application/json'};
 const field=siteMap.sections.find(s=>s.id==='about').fields[0];
 const saved=await request('/api/sections/about',{method:'POST',headers,body:JSON.stringify({texts:[{key:field.key,value:'Un original con historial.'}]})});assert.equal(saved.status,200);
 const writes=calls.filter(c=>c.path.startsWith('/items/site_texts')&&c.method!=='GET');assert(writes.length);
 for(const call of writes){assert.equal(call.authorization,'Bearer private-access');assert.match(call.agent,/^NathalieStudio\/1 request=[\da-f-]{36} mode=cms$/);}
 assert.equal(new Set(writes.map(c=>c.agent)).size,1);assert(!writes.some(c=>c.agent.includes('private-')));
 const second=await request('/api/content/gallery/photo-1',{method:'PATCH',headers,body:JSON.stringify({title:'Otro cambio',status:'draft'})});assert.equal(second.status,200);
 const next=calls.find(c=>c.path==='/items/gallery/photo-1'&&c.method==='PATCH');assert.notEqual(next.agent,writes[0].agent);
});
test('password change routes require the artist session, email proof and same-origin requests',async t=>{
 const codes=[];const {request,login,origin,calls}=await setup(t,{artistUserId:'owner',artistEmail:'owner@example.test',accountUpdateToken:'scoped-account-update',sendAccountCode:async(email,code)=>codes.push({email,code})});
 assert.equal((await request('/api/account')).status,401);
 let {cookie}=await login();const headers=()=>({Cookie:cookie,Origin:origin,'Content-Type':'application/json'});
 assert.equal((await(await request('/api/account',{headers:headers()})).json()).available,true);
 assert.equal((await request('/api/account/password/request',{method:'POST',headers:{...headers(),Origin:'https://foreign.test'},body:JSON.stringify({currentPassword:'private-password'})})).status,403);
 const begin=await request('/api/account/password/request',{method:'POST',headers:headers(),body:JSON.stringify({currentPassword:'private-password'})});assert.equal(begin.status,200);cookie=begin.headers.get('set-cookie').split(';')[0];
 assert.equal(codes.length,1);assert.equal(codes[0].email,'owner@example.test');
 const complete=await request('/api/account/password/complete',{method:'POST',headers:headers(),body:JSON.stringify({code:codes[0].code,newPassword:'a-new-personal-password'})});
 assert.equal(complete.status,200);assert.match(complete.headers.get('set-cookie'),/Max-Age=0/);
 assert(calls.some(call=>call.path==='/studio-account-password'&&!call.authorization&&call.accountToken==='scoped-account-update'&&JSON.parse(call.body).password==='a-new-personal-password'));
});

test('concert reservation fields stay editable with validated availability and safe HTTPS links',async t=>{
 const {request,login,origin,calls}=await setup(t);const {cookie}=await login();
 const write=body=>request('/api/content/concerts/concert-fixture',{method:'PATCH',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await write({ticket_status:'soon',url:'https://www.tuboleta.com.do/'})).status,200);
 assert(calls.some(call=>call.method==='PATCH'&&call.path==='/items/concerts/concert-fixture'&&JSON.parse(call.body).ticket_status==='soon'));
 assert.equal((await write({ticket_status:'sold-without-confirmation'})).status,400);
 assert.equal((await write({ticket_status:'available',url:'javascript:alert(1)'})).status,400);
 assert.equal((await write({ticket_status:'free',url:''})).status,200);
});

test('manual concert creation preserves the chosen day and refuses missing or impossible dates before writing',async t=>{
 const {request,login,origin,calls}=await setup(t);const {cookie}=await login();
 const save=(value,path='/api/content/concerts',method='POST')=>request(path,{method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(value)});
 const manual={title:'Recital escrito por Nathalie',date:'2028-02-29',venue:'Mi teatro',city:'Viena',status:'draft',ticket_status:'free',url:''};
 assert.equal((await save(manual)).status,201);
 assert(calls.some(call=>call.method==='POST'&&call.path==='/items/concerts'&&JSON.parse(call.body).date==='2028-02-29'&&JSON.parse(call.body).title===manual.title));
 const writesBefore=calls.filter(call=>call.method==='POST'||call.method==='PATCH').length;
 for(const date of [undefined,null,'','2027-02-29','2028-02-30','2027-04-31','2027-11-00'])assert.equal((await save({...manual,date})).status,400,String(date));
 assert.equal((await save({date:'2027-02-31'},'/api/content/concerts/concert-fixture','PATCH')).status,400);
 assert.equal(calls.filter(call=>call.method==='POST'||call.method==='PATCH').length,writesBefore);
});

test('read-only identities cannot trigger a preview rebuild',async t=>{
 const {request,login,origin,calls}=await setup(t,{readOnly:true});const {cookie}=await login();
 const response=await request('/api/publish',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:'{}'});
 assert.equal(response.status,403);assert(!calls.some(call=>call.path==='/hook'));
});

test('publishing uses the configured preview hook without returning credentials',async t=>{
 const {request,login,origin,calls}=await setup(t);const {cookie}=await login();
 const response=await request('/api/publish',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:'{}'});
 assert.equal(response.status,200);const result=await response.text();assert.doesNotMatch(result,/private-access|private-refresh/);
 assert(calls.some(call=>call.path==='/hook'&&call.method==='POST'&&!call.authorization));
});

test('published edits and archives queue automatic publication, while drafts and failed writes do not',async t=>{
 let requested=0;const publication={enqueue:async()=>{requested++;return {phase:'queued',pending:true};},status:async()=>({phase:'queued'}),resume:async()=>{},stop(){}};
 const {request,login,origin}=await setup(t,{publication});const {cookie}=await login();
 const save=body=>request('/api/content/concerts',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await save({title:'Private draft',date:'2026-12-02',status:'draft'})).status,201);assert.equal(requested,0);
 const saved=await save({title:'Published recital',date:'2026-12-02',status:'published'});assert.equal(saved.status,201);assert.equal((await saved.json()).publication.phase,'queued');assert.equal(requested,1);
 assert.equal((await save({title:'Invalid date',date:'2026-02-31',status:'published'})).status,400);assert.equal(requested,1);
 const archived=await setup(t,{publication,record:{id:'concert-one',title:'Recital',status:'published'}});const auth=await archived.login();
 const response=await archived.request('/api/content/concerts/concert-one',{method:'PATCH',headers:{Cookie:auth.cookie,Origin:archived.origin,'Content-Type':'application/json'},body:JSON.stringify({status:'archived'})});assert.equal(response.status,200);assert.equal(requested,2);
});

test('a publication queue error never turns an already saved record into a failed save',async t=>{
 const publication={enqueue:async()=>{throw Error('Storage temporarily unavailable');},resume:async()=>{},stop(){}};
 const {request,login,origin,calls}=await setup(t,{publication});const {cookie}=await login();
 const response=await request('/api/content/concerts',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({title:'Saved recital',date:'2026-12-02',status:'published'})});
 assert.equal(response.status,201);assert.equal((await response.json()).publication.phase,'error');assert(calls.some(call=>call.path==='/items/concerts'&&call.method==='POST'));
});

test('automatic publication status is private and read-only identities cannot request a production rebuild',async t=>{
 let requested=0;const publication={enqueue:async()=>{requested++;return {phase:'queued'};},status:async()=>({phase:'published',url:'https://artist.example/'}),resume:async()=>{},stop(){}};
 const {request,login,origin}=await setup(t,{publication,readOnly:true});assert.equal((await request('/api/publication')).status,401);const {cookie}=await login();
 assert.equal((await request('/api/publication',{headers:{Cookie:cookie}})).status,200);
 assert.equal((await request('/api/publish',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:'{}'})).status,403);assert.equal(requested,0);
});

test('ARM login rejects another customer tenant and never grants CMS access',async t=>{
 const {login}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token',returnedTenant:'tenant-someone-else'});
 const {response,cookie}=await login('arm');assert.equal(response.status,403);assert.equal(cookie,undefined);
});

test('ARM login binds CMS access to the verified Nathalie workspace',async t=>{
 const {request,login,calls}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token'});
 const {response,cookie}=await login('arm');assert.equal(response.status,200);
 const content=await request('/api/content',{headers:{Cookie:cookie}});assert.equal(content.status,200);
 assert(calls.some(call=>call.path.startsWith('/items/')&&call.authorization==='Bearer private-editor-token'));
 assert(calls.filter(call=>call.path==='/api/auth/me').length>=2);
 assert.doesNotMatch(await content.text(),/private-editor-token|private-crm-token/);
});

test('ARM remains explicitly unavailable before a tenant is linked',async t=>{
 const {request,login,origin}=await setup(t);const config=await(await request('/api/config')).json();assert.equal(config.armReady,false);
 const {cookie}=await login();
 const response=await request('/api/arm/connect',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:'{}'});
 assert.equal(response.status,409);
});

test('ARM loads real pipeline stage definitions and prevents tenant injection on contact creation',async t=>{
 const {request,login,origin,calls}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token'});
 const {cookie}=await login('arm');
 const pipelines=await request('/api/arm/pipelines',{headers:{Cookie:cookie}});
 assert.equal(pipelines.status,200);assert.equal((await pipelines.json())[0].stages[0].name,'New proposal');
 const create=body=>request('/api/arm/clients',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await create({name:'A professional contact',email:'contact@example.test'})).status,200);
 assert.equal((await create({name:'Injected',tenantId:'another-tenant'})).status,400);
 assert(!calls.some(call=>call.path==='/api/clients'&&call.body.includes('another-tenant')));
 assert(calls.some(call=>call.path==='/api/clients'&&call.authorization==='Bearer private-crm-token'));
});

test('ARM import keeps authentication, origin and tenant-field checks before writing any contact',async t=>{
 const {request,login,origin,calls}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token'});
 const {cookie}=await login('arm');
 const imported=(body,headers={})=>request('/api/arm/import',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 assert.equal((await imported({rows:[{name:'Private'}]},{Cookie:''})).status,401);
 assert.equal((await imported({rows:[{name:'Private'}]},{Origin:'https://untrusted.test'})).status,403);
 assert.equal((await imported({rows:[{name:'Valid'},{name:'Injected',tenantId:'another-tenant'}]})).status,400);
 assert(!calls.some(row=>row.path==='/api/clients'&&row.method==='POST'));
 const response=await imported({rows:[{name:'Imported contact',companySector:'Festival',notes:'Private notes'}]});
 assert.equal(response.status,200);assert.equal((await response.json()).results[0].status,'created');
 const save=calls.find(row=>row.path==='/api/clients'&&row.method==='POST');assert.equal(save.authorization,'Bearer private-crm-token');assert.equal(JSON.parse(save.body).companySector,'Festival');
});

test('ARM modules and styles are served without stale caching; server modules remain private',async t=>{
 const {request}=await setup(t);
 for(const path of ['/arm.js','/arm-data.js','/arm.css']){const response=await request(path);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');}
 assert.equal((await request('/arm.mjs')).status,404);
});

test('the designated CMS administrator receives tenant-scoped ARM access without changing their CRM account',async t=>{
 const {request,login,calls}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token',adminEmail:'owner@example.test',serviceEmail:'connector@example.test',servicePassword:'private-service-password',includedUntil:'2027-11-08T00:00:00.000Z'});
 const {cookie}=await login();
 const session=await(await request('/api/session',{headers:{Cookie:cookie}})).json();assert.equal(session.armConnected,true);
 const contacts=await request('/api/arm/clients',{headers:{Cookie:cookie}});assert.equal(contacts.status,200);
 assert(calls.some(call=>call.path==='/api/auth/login'&&JSON.parse(call.body).email==='connector@example.test'));
 assert(calls.some(call=>call.path==='/users/me?fields=id,email'));
 assert(calls.some(call=>call.path==='/api/clients'&&call.authorization==='Bearer private-crm-token'));
 const publicConfig=await(await request('/api/config')).text();assert.match(publicConfig,/2027-11-08/);
 assert.doesNotMatch(publicConfig+JSON.stringify(session)+cookie,/private-service-password|connector@example.test|private-crm-token/);
});

test('another CMS editor cannot use the administrator ARM connector',async t=>{
 const {request,login,calls}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token',adminEmail:'different@example.test',serviceEmail:'connector@example.test',servicePassword:'private-service-password'});
 const {cookie}=await login();
 assert.equal((await(await request('/api/session',{headers:{Cookie:cookie}})).json()).armConnected,false);
 assert.equal((await request('/api/arm/clients',{headers:{Cookie:cookie}})).status,401);
 assert(!calls.some(call=>call.path==='/api/auth/login'||call.path==='/api/clients'));
});

test('the nathalie username authenticates the dedicated artist account and grants only its Studio ARM access',async t=>{
 const {request,origin,calls}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token',adminEmail:'administrator@example.test',artistEmail:'artist@example.test',artistUserId:'artist-id',cmsUserId:'artist-id',cmsLimitedProfile:true,cmsEmail:'artist@example.test',cmsFirstName:'Nathalie',cmsLastName:'Peña-Comas',serviceEmail:'connector@example.test',servicePassword:'private-service-password'});
 const login=await request('/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:' Nathalie ',password:'artist-temporary-password',mode:'cms'})});
 assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
 const session=await(await request('/api/session',{headers:{Cookie:cookie}})).json();
 assert.equal(session.name,'Nathalie Peña-Comas');assert.equal(session.armConnected,true);assert.equal(session.reportingOwner,false);
 assert.equal((await request('/api/arm/clients',{headers:{Cookie:cookie}})).status,200);
 const auth=calls.find(row=>row.path==='/auth/login');assert.equal(JSON.parse(auth.body).email,'artist@example.test');
 assert(!calls.some(row=>row.path==='/auth/login'&&row.body.includes('administrator@example.test')));
 assert.doesNotMatch(JSON.stringify(session),/private-service-password|artist-temporary-password|private-crm-token/);
});

test('the artist username and ARM delegation reject another Directus user with the same submitted email',async t=>{
 const {request,origin,login,calls}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token',artistEmail:'artist@example.test',artistUserId:'artist-id',cmsUserId:'other-id',cmsEmail:'artist@example.test',serviceEmail:'connector@example.test',servicePassword:'private-service-password'});
 const denied=await request('/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:'nathalie',password:'test-password',mode:'cms'})});
 assert.equal(denied.status,403);assert.equal(denied.headers.get('set-cookie'),null);
 const {cookie}=await login();assert.equal((await(await request('/api/session',{headers:{Cookie:cookie}})).json()).armConnected,false);
 assert.equal((await request('/api/arm/clients',{headers:{Cookie:cookie}})).status,401);
 assert(!calls.some(row=>row.path==='/api/auth/login'||row.path==='/api/clients'));
});

test('delegated ARM access rejects a service account in another tenant',async t=>{
 const {request,login,calls}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token',adminEmail:'owner@example.test',serviceEmail:'connector@example.test',servicePassword:'private-service-password',returnedTenant:'other-customer'});
 const {cookie}=await login();
 assert.equal((await request('/api/arm/clients',{headers:{Cookie:cookie}})).status,403);
 assert(!calls.some(call=>call.path==='/api/clients'));
});


test('section editing is Spanish-first and updates all ten translations together',async t=>{
 const field=siteMap.sections.find(row=>row.id==='about').fields.find(row=>!row.auxiliary);
 const {request,login,origin,texts,translationCalls}=await setup(t,{seoUnlocked:true,texts:[{id:'spanish-1',key:field.key,locale:'es',value:field.source,status:'published'}]});
 const {cookie}=await login();
 const save=value=>request('/api/sections/about',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({texts:[{key:field.key,value}]})});
 const response=await save('Un nuevo texto en español.');assert.equal(response.status,200);assert.equal((await response.json()).translatedLanguages,10);
 assert.equal(texts.length,11);assert(texts.every(row=>row.source_hash===sourceHash('Un nuevo texto en español.')));assert.equal(texts.find(row=>row.locale==='fr').value,'fr: Un nuevo texto en español.');
 assert.equal((await(await save('Un nuevo texto en español.')).json()).changed,0);assert.equal(translationCalls.length,1);
 const retry=await request('/api/sections/about',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({force:true,texts:[{key:field.key,value:'Un nuevo texto en español.'}]})});assert.equal(retry.status,200);assert.equal(translationCalls.length,2);
 assert.equal((await request('/api/site-map',{headers:{Cookie:cookie}})).status,200);
 const french=texts.find(row=>row.locale==='fr');
 assert.equal((await request('/api/content/site_texts/'+french.id,{method:'PATCH',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({value:'Manual overwrite'})})).status,400);
});

test('a translation failure retains the previous Spanish text and does not write partial changes',async t=>{
 const field=siteMap.sections.find(row=>row.id==='about').fields.find(row=>!row.auxiliary);
 const {request,login,origin,calls,texts}=await setup(t,{seoUnlocked:true,texts:[{id:'spanish-1',key:field.key,locale:'es',value:field.source,status:'published'}],translate:async()=>{throw new Error('Translator unavailable');}});
 const {cookie}=await login();
 const response=await request('/api/sections/about',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({texts:[{key:field.key,value:'Do not partially save this'}]})});
 assert.equal(response.status,503);assert.equal(texts[0].value,field.source);assert(!calls.some(row=>row.path.startsWith('/items/')&&row.method!=='GET'));
});

test('section edits reject unrelated fields and read-only accounts cannot consume translations',async t=>{
 const field=siteMap.sections.find(row=>row.id==='about').fields[0];
 const {request,login,origin,translationCalls}=await setup(t,{seoUnlocked:true,readOnly:true});const {cookie}=await login();
 const save=texts=>request('/api/sections/about',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({texts})});
 assert.equal((await save([{key:'unrelated-key',value:'No'}])).status,400);
 assert.equal((await save([{key:field.key,value:'No'}])).status,403);assert.equal(translationCalls.length,0);
});

test('incomplete translations prevent a preview deployment',async t=>{
 const key='copy:Test headline',texts=[{id:'es',key,locale:'es',value:'Original español',status:'published',source_hash:sourceHash('Original español')}];
 const {request,login,origin,calls}=await setup(t,{texts});const {cookie}=await login();
 const response=await request('/api/publish',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:'{}'});
 assert.equal(response.status,409);assert(!calls.some(row=>row.path==='/hook'));
});

test('whole-section translation is batched and keeps all eleven locales coherent',async t=>{
 const {request,login,origin,texts,translationCalls}=await setup(t,{seoUnlocked:true});
 const {cookie}=await login();
 const section=siteMap.sections.find(section=>section.id==='settings');
 assert(section.fields.length>40);
 const input=section.fields.map(field=>({key:field.key,value:field.source}));
 const response=await request('/api/sections/settings',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({force:true,texts:input})});
 assert.equal(response.status,200);assert.equal((await response.json()).translatedLanguages,10);
 assert(translationCalls.length>1);assert(translationCalls.every(batch=>batch.length<=16));
 for(const source of input){const bundle=texts.filter(row=>row.key===source.key);assert.equal(bundle.length,11);assert(bundle.every(row=>row.source_hash===sourceHash(source.value)));}
});

test('every section saves and reloads all its editorial fields with all ten current translations',async t=>{
 const {request,login,origin,texts,calls}=await setup(t,{autoPublish:false});
 const {cookie}=await login();const headers={Cookie:cookie,Origin:origin,'Content-Type':'application/json'};
 const covered=new Set();
 for(const section of siteMap.sections){
  const sources=section.fields.map((field,index)=>({key:field.key,value:field.source.includes('@')&&!field.source.includes(' ')?`qa-${section.id}-${index}@example.test`:`${field.source} [Verificación ${section.id}]`}));
  const saved=await request('/api/sections/'+section.id,{method:'POST',headers,body:JSON.stringify({texts:sources})});
  assert.equal(saved.status,200,'Save '+section.id);const result=await saved.json();
  assert.equal(result.changed,sources.length,section.id);assert.equal(result.translatedLanguages,10);assert.equal(result.publication,undefined);
  const reloaded=await request('/api/content?locale=es',{headers:{Cookie:cookie}});assert.equal(reloaded.status,200);
  const rows=(await reloaded.json()).content.site_texts;
  for(const source of sources){
   covered.add(source.key);assert.equal(rows.find(row=>row.locale==='es'&&row.key===source.key)?.value,source.value,section.id+': '+source.key);
   const bundle=texts.filter(row=>row.key===source.key);assert.equal(bundle.length,11,source.key);
   for(const locale of ['es',...targetLocales]){
    const row=bundle.find(row=>row.locale===locale);assert.equal(row.source_hash,sourceHash(source.value),source.key+' '+locale);
    assert.equal(row.value,locale==='es'?source.value:locale+': '+source.value);assert.equal(row.auto_translated,locale!=='es');
   }
  }
 }
 assert.equal(covered.size,new Set(siteMap.sections.flatMap(section=>section.fields.map(field=>field.key))).size);
 assert(!calls.some(call=>call.path==='/hook'),'An isolated editorial audit must not publish');
});

test('a failure in the final translation batch never persists earlier batches or the new Spanish original',async t=>{
 let calls=0;
 const {request,login,origin,texts}=await setup(t,{seoUnlocked:true,translate:async sources=>{
  if(++calls===2)throw new Error('Translation unavailable');
  return Object.fromEntries(targetLocales.map(locale=>[locale,Object.fromEntries(sources.map(source=>[source.key,locale+': '+source.value]))]));
 }});
 const {cookie}=await login();
 const section=siteMap.sections.find(section=>section.id==='settings');
 const response=await request('/api/sections/settings',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({force:true,texts:section.fields.map(field=>({key:field.key,value:field.source}))})});
 assert.equal(response.status,503);assert.equal(calls,2);assert.equal(texts.length,0);
});


test('reporting imports require the designated verified administrator and reads require explicit permission',async t=>{
 const {request,login,origin,calls}=await setup(t,{editorToken:'editor-token',adminEmail:'owner@example.test',cmsEmail:'editor@example.test'});
 assert.equal((await request('/api/reporting?start=2026-11-01&end=2026-11-02')).status,401);
 const {cookie}=await login();
 const response=await request('/api/reporting/import',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({provider:'instagram',csv:'invalid',source:'Export'})});
 assert.equal(response.status,403);assert(!calls.some(c=>c.path==='/items/studio_reporting'&&c.method==='POST'));
 const denied=await setup(t,{editorToken:'editor-token',reportingReadDenied:true});const noRead=await denied.login();
 assert.equal((await denied.request('/api/reporting?start=2026-11-01&end=2026-11-02',{headers:{Cookie:noRead.cookie}})).status,403);
});

test('owner reporting imports persist and repeated imports update stable IDs; exports remain private',async t=>{
 const {request,login,origin,calls}=await setup(t,{editorToken:'editor-token',adminEmail:'owner@example.test'});const {cookie}=await login();
 const headers={Cookie:cookie,Origin:origin,'Content-Type':'application/json'};
 const input={provider:'apple-music',source:'Distributor',csv:'date,channel,metric,value,currency\n2026-11-01,Apple Music,royalties,20,EUR'};
 for(const amount of [20,30])assert.equal((await request('/api/reporting/import',{method:'POST',headers,body:JSON.stringify({...input,csv:input.csv.replace(',20,',','+amount+',')})})).status,200);
 const report=await (await request('/api/reporting?start=2026-11-01&end=2026-11-02',{headers})).json();
 assert.equal(report.rows.length,1);assert.equal(report.rows[0].value,30);assert.equal(report.rows[0].currency,'EUR');
 assert.equal(calls.filter(c=>c.path==='/items/studio_reporting'&&c.method==='POST').length,1);
 assert.equal(calls.filter(c=>c.path==='/items/studio_reporting'&&c.method==='PATCH').length,1);
 const csv=await request('/api/reporting/export?start=2026-11-01&end=2026-11-02',{headers});assert.match(csv.headers.get('content-type'),/text\/csv/);assert.match(await csv.text(),/EUR/);
 assert.equal((await request('/api/reporting/import',{method:'POST',headers:{...headers,Origin:'https://malicious.test'},body:JSON.stringify(input)})).status,403);
 assert.equal((await request('/api/reporting?start=bad&end=2026-11-02',{headers})).status,400);
});

test('the subscription view uses the bound CRM tenant and never accepts billing mutations',async t=>{
 const {request,login,origin}=await setup(t,{tenant:'tenant-nathalie',editorToken:'editor-token',adminEmail:'owner@example.test',serviceEmail:'technical@example.test',servicePassword:'server-secret'});const {cookie}=await login();const headers={Cookie:cookie,Origin:origin};
 const result=await request('/api/subscription',{headers});assert.equal(result.status,200);assert.deepEqual(await result.json(),{amountMinor:1250,currency:'USD',automaticBilling:false});
 assert.equal((await request('/api/subscription',{method:'PATCH',headers,body:'{}'})).status,404);
});

test('editorial map proxy authenticates, rejects foreign origins and binds the fixed CRM tenant',async t=>{
 const {request,login,origin,calls}=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token'});
 assert.equal((await request('/api/editorial/maps')).status,401);
 const {cookie}=await login('arm');const headers={Cookie:cookie,Origin:origin,'Content-Type':'application/json'};
 assert.equal((await request('/api/editorial/maps',{headers})).status,200);
 assert.equal((await request('/api/editorial/access',{headers})).status,200);
 assert.equal((await request('/api/editorial/access',{method:'POST',headers,body:'{}'})).status,405);
 assert.equal((await request('/api/editorial/administration',{headers})).status,404);
 assert.equal((await request('/api/editorial/maps',{method:'POST',headers:{...headers,Origin:'https://foreign.test'},body:'{}'})).status,403);
 const forwarded=calls.find(c=>c.path==='/api/editorial/maps');assert.equal(forwarded.authorization,'Bearer private-crm-token');
 const other=await setup(t,{tenant:'tenant-nathalie',editorToken:'private-editor-token',returnedTenant:'other-tenant'});assert.equal((await other.login('arm')).response.status,403);
});

test('concert end dates validate against the stored date on partial updates and can be cleared',async t=>{
 const record={id:'concert-fixture',date:'2028-02-27',end_date:'2028-02-29',status:'draft'};
 const {request,login,origin,calls}=await setup(t,{record});
 const {cookie}=await login();
 const save=(body,create=false)=>request('/api/content/concerts'+(create?'':'/concert-fixture'),{
  method:create?'POST':'PATCH',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)
 });
 for(const values of [{date:'2028-03-01'},{end_date:'2028-02-25'},{end_date:'2028-02-30'}]){
  assert.equal((await save(values)).status,400);
 }
 assert.equal((await save({title:'Recital',date:'2028-02-28',end_date:'2028-02-26'},true)).status,400);
 const writes=()=>calls.filter(c=>c.path.startsWith('/items/concerts')&&c.method!=='GET');
 assert.equal(writes().length,0);
 for(const end_date of ['2028-02-27','2028-03-10',null])assert.equal((await save({end_date})).status,200);
 assert.deepEqual(writes().map(c=>JSON.parse(c.body)),[{end_date:'2028-02-27'},{end_date:'2028-03-10'},{end_date:null}]);
 assert(writes().every(c=>c.method==='PATCH'&&c.path==='/items/concerts/concert-fixture'&&c.authorization==='Bearer private-access'));
});

async function concertFixture(t, options={}) {
 const log=[];
 const studio=await setup(t,{...options,concertLog:line=>log.push(JSON.parse(line))});
 const {cookie}=await studio.login();
 const save=(input,id='')=>studio.request('/api/content/concerts'+(id?'/'+id:''),{
  method:id?'PATCH':'POST',headers:{Cookie:cookie,Origin:studio.origin,'Content-Type':'application/json'},
  body:JSON.stringify(input)
 });
 const writes=()=>studio.calls.filter(c=>c.path.startsWith('/items/')&&c.method!=='GET');
 return {...studio,log,save,writes};
}
const fixtureDate='2027-06-21';
test('private concert survives a translator outage without publishing or fabricating translations',async t=>{
 let published=0;
 const ctx=await concertFixture(t,{translate:async()=>{throw Error('offline')},
  publication:{enqueue:async()=>{published++;return {}},stop(){}}});
 const res=await ctx.save({title:'Ensayo privado',date:fixtureDate,status:'draft'});
 assert.equal(res.status,201);
 assert.equal((await res.json()).translationDeferred,true);
 assert.deepEqual(ctx.writes().map(x=>x.path),['/items/concerts']);
 assert.equal(JSON.parse(ctx.writes()[0].body).status,'draft');
 assert.equal(ctx.texts.length,0);assert.equal(published,0);
 assert.deepEqual(ctx.log.map(x=>x.event),['concert.draft_saved','concert.response']);
 assert.equal(ctx.log[0].requestId,res.headers.get('x-studio-request-id'));
 assert(!JSON.stringify(ctx.log).includes('Ensayo privado'));
});
test('a status-only promotion translates saved concert data before publishing',async t=>{
 const ctx=await concertFixture(t,{record:{id:'c1',title:'Recital',date:fixtureDate,venue:'Teatro',status:'draft'}});
 const res=await ctx.save({status:'published'},'c1');
 assert.equal(res.status,200);
 assert.equal(ctx.texts.length,22);
 assert(ctx.texts.every(r=>r.status==='published'));
 assert.equal(ctx.texts.find(r=>r.locale==='fr'&&r.key.endsWith(':title')).value,'fr: Recital');
 assert.deepEqual(ctx.writes().map(r=>r.path),['/items/site_texts','/items/concerts/c1']);
});
test('a failed concert promotion remains private and logs only safe details',async t=>{
 const ctx=await concertFixture(t,{record:{id:'c1',title:'Dato privado',date:fixtureDate,status:'draft'},
  translate:async()=>{throw Object.assign(new Error('secret-1234'),{kind:'insufficient_quota',providerStatus:429})}});
 const res=await ctx.save({status:'published'},'c1'),message=(await res.json()).error;
 assert.equal(res.status,503);assert.match(message,/borrador/);
 assert(message.includes(res.headers.get('x-studio-request-id')));
 assert.equal(ctx.log[0].kind,'insufficient_quota');assert.equal(ctx.log[0].providerStatus,429);
 assert.equal(ctx.log.at(-1).status,503);
 assert.doesNotMatch(JSON.stringify([ctx.log,message]),/secret-1234|Dato privado|private-access|@example/);
 assert.equal(ctx.writes().length,0);
});
test('failed direct publication automatically writes one private concert',async t=>{
 const ctx=await concertFixture(t,{translate:async()=>{throw Error('offline')}});
 const item={title:'Canto',date:fixtureDate};
 const res=await ctx.save({...item,status:'published'});
 assert.equal(res.status,201);assert.equal((await res.json()).translationFailed,true);
 assert.equal(ctx.writes().length,1);
 assert.equal(JSON.parse(ctx.writes()[0].body).status,'draft');
});
test('a published concert is not demoted on a translation error',async t=>{
 const ctx=await concertFixture(t,{record:{id:'c1',title:'Original',date:fixtureDate,status:'published'},
  translate:async()=>{throw Error('offline')}});
 const res=await ctx.save({title:'Cambio'},'c1');
 assert.equal(res.status,503);
 assert.match((await res.json()).error,/se conserva/);
 assert.deepEqual(ctx.writes(),[]);
});
test('draft guard retains date validation, write permissions and logging correlation',async t=>{
 const ctx=await concertFixture(t,{readOnly:true});
 const r=await ctx.save({title:'Sin acceso',date:fixtureDate,status:'draft'});
 assert.equal(r.status,403);assert.equal(ctx.writes().length,0);
 const r2=await ctx.save({title:'Sin fecha',date:'2027-02-29',status:'draft'});
 assert.equal(r2.status,400);assert.equal(ctx.writes().length,0);
 assert.deepEqual(ctx.log.filter(x=>x.event==='concert.response').map(x=>x.status),[403,400]);
 assert.notEqual(ctx.log[0].requestId,ctx.log.at(-1).requestId);
});
test('translation outage keeps edits on the same draft and never queues publication',async t=>{
 const ctx=await concertFixture(t,{record:{id:'c1',title:'Antes',date:fixtureDate,status:'draft'},
  translate:async()=>{throw Error('offline')}});
 const res=await ctx.save({title:'Después',status:'published'},'c1');
 assert.equal(res.status,200);
 assert.equal((await res.json()).translationFailed,true);
 assert.deepEqual(ctx.writes().map(x=>x.path),['/items/concerts/c1']);
 assert.deepEqual(JSON.parse(ctx.writes()[0].body),{title:'Después',status:'draft'});
 assert.equal(ctx.log.at(-1).publication,'none');
});
