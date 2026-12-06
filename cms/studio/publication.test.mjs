import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublication} from './publication.mjs';
import {publicationRevision} from './publication-data.mjs';

function fixture(t,{persisted=null,productionTarget={id:'already-reviewed-release',readyState:'READY'},alias={},source={}}={}){
 let stored=structuredClone(persisted),revision='revision-one',live=null,readyState='BUILDING',clock=Date.parse('2026-11-29T22:00:00Z');
 const calls=[];let number=0;
 const options={token:'private-project-token',project:'project-one',team:'team-one',site:'https://artist.example/es/',previewHook:'https://hooks.example/private-preview',autoRun:false,
  now:()=>clock,timeoutMs:60000,
  store:{load:async()=>structuredClone(stored),save:async state=>{stored=structuredClone(state);}},
  prepare:async()=>({revision}),
  fetcher:async(input,options={})=>{
   const url=new URL(input);calls.push({url:url.href,...options});
   if(url.hostname==='artist.example')return live?Response.json(live):new Response(null,{status:404});
   if(url.hostname==='hooks.example')return Response.json({job:{state:'PENDING'}});
   assert.equal(url.searchParams.get('teamId'),'team-one');assert.equal(options.headers.Authorization,'Bearer private-project-token');
   if(url.pathname==='/v9/projects/project-one')return Response.json({id:'project-one',name:'artist',targets:{production:productionTarget}});
   if(url.pathname==='/v4/aliases/artist.example')return Response.json({alias:'artist.example',projectId:'project-one',deploymentId:'already-reviewed-release',...alias});
   if(url.pathname==='/v13/deployments/already-reviewed-release')return Response.json({id:'already-reviewed-release',projectId:'project-one',target:'production',readyState:'READY',...source});
   if(url.pathname==='/v13/deployments'){number++;return Response.json({id:'build-'+number,url:`build-${number}.vercel.app`});}
   if(url.pathname.startsWith('/v13/deployments/build-'))return Response.json({readyState});
   throw Error('Unexpected provider request');
  },
 };
 const publisher=createPublication(options);t.after(()=>publisher.stop());
 return {publisher,options,calls,get stored(){return stored;},get builds(){return number;},set revision(value){revision=value;},set ready(value){readyState=value;},set live(value){live=value;},advance:ms=>{clock+=ms;},confirm(build=number){live={schemaVersion:1,revision,builtAt:new Date(clock).toISOString(),deployment:`build-${build}.vercel.app`};readyState='READY';}};
}

test('website revision follows published copy, dates, order and asset replacements, without drafts or private metadata',()=>{
 const data={concerts:[{id:'one',status:'published',title:'Recital',date:'2026-12-02',sort:1}],gallery:[{id:'photo',status:'published',image:{id:'image-1',width:1200}}]};
 const initial=publicationRevision(data);
 assert.equal(initial,publicationRevision({...data,concerts:[...data.concerts,{id:'draft',status:'draft',title:'Private'}],studio_publication:[{secret:'never public'}]}));
 assert.equal(initial,publicationRevision({...data,gallery:[{...data.gallery[0],image:'image-1'}]}));
 for(const change of [{date:'2026-12-08'},{title:'New recital'},{title:'recital'},{title:'Recital '},{sort:2},{status:'archived'}])assert.notEqual(initial,publicationRevision({...data,concerts:[{...data.concerts[0],...change}]}));
 assert.notEqual(initial,publicationRevision({...data,gallery:[{...data.gallery[0],image:'image-2'}]}));
});

test('rapid saves form a durable queue and redeploy only the released source with production settings',async t=>{
 const f=fixture(t);await f.publisher.enqueue();await f.publisher.enqueue();await f.publisher.enqueue();
 assert.equal(f.stored.phase,'queued');assert.equal(f.stored.sequence,3);assert.match((await f.publisher.status()).message,/Espera unos minutos y luego verifica/);
 await f.publisher.run();assert.equal(f.builds,1);
 const body=JSON.parse(f.calls.find(call=>call.method==='POST'&&new URL(call.url).hostname==='api.vercel.com').body);
 assert.deepEqual(body,{name:'artist',project:'project-one',deploymentId:'already-reviewed-release',target:'production',withLatestCommit:false});
 assert(!f.calls.find(call=>new URL(call.url).hostname==='hooks.example').headers);
 assert.doesNotMatch(JSON.stringify(await f.publisher.status()),/private-project-token|already-reviewed-release/);
});

for(const readyState of ['ERROR','CANCELED','BLOCKED','BUILDING','READY'])test(`the public domain selects the released source even when the latest production attempt is ${readyState}`,async t=>{
 const f=fixture(t,{productionTarget:{id:'newer-production-attempt',readyState}});
 await f.publisher.enqueue();await f.publisher.run();
 assert.equal(f.builds,1);assert.equal((await f.publisher.status()).phase,'building');
 const request=f.calls.find(call=>new URL(call.url).pathname==='/v13/deployments'&&call.method==='POST');
 assert.equal(JSON.parse(request.body).deploymentId,'already-reviewed-release');
 assert(f.calls.some(call=>new URL(call.url).pathname==='/v4/aliases/artist.example'));
});

for(const [name,options]of [
 ['another alias',{alias:{alias:'another.example'}}],
 ['an alias in another project',{alias:{projectId:'another-project'}}],
 ['a missing release',{alias:{deploymentId:null}}],
 ['a mismatched release',{source:{id:'another-release'}}],
 ['a release in another project',{source:{projectId:'another-project'}}],
 ['a preview release',{source:{target:null}}],
 ['a failed release',{source:{readyState:'ERROR'}}],
])test(`publication refuses ${name} without starting a deployment`,async t=>{
 const f=fixture(t,options);await f.publisher.enqueue();await f.publisher.run();
 assert.equal(f.builds,0);assert.equal((await f.publisher.status()).phase,'error');
 assert.match((await f.publisher.status()).message,/Tus cambios están guardados/);
 assert(!f.calls.some(call=>call.method==='POST'));
});

test('a ready build stays pending until the public domain serves that build and its complete content revision',async t=>{
 const f=fixture(t);await f.publisher.enqueue();await f.publisher.run();f.ready='READY';
 f.live={schemaVersion:1,revision:'revision-one',deployment:'older-build.vercel.app'};
 await f.publisher.run();assert.equal((await f.publisher.status()).phase,'verifying');
 f.live={schemaVersion:1,revision:'old-revision',deployment:'build-1.vercel.app'};
 await f.publisher.run();assert.equal((await f.publisher.status()).phase,'verifying');
 f.confirm();await f.publisher.run();const result=await f.publisher.status();assert.equal(result.phase,'published');assert.match(result.message,/Sitio publicado/);assert(result.publishedAt);assert.equal(f.stored.job,null);
});

test('an existing publication with identical content needs no rebuild',async t=>{
 const f=fixture(t);f.confirm(0);await f.publisher.enqueue();await f.publisher.run();assert.equal(f.builds,0);assert.equal((await f.publisher.status()).phase,'published');
 await f.publisher.enqueue({force:true});await f.publisher.run();assert.equal(f.builds,1);assert.equal((await f.publisher.status()).phase,'building');
});

test('a Studio restart resumes an outstanding deployment without creating another',async t=>{
 const f=fixture(t);await f.publisher.enqueue();await f.publisher.run();f.publisher.stop();
 const restored=createPublication(f.options);t.after(()=>restored.stop());f.confirm();await restored.run();assert.equal((await restored.status()).phase,'published');assert.equal(f.builds,1);
});

test('a newer edit during a build remains pending and gets its own current publication',async t=>{
 const f=fixture(t);await f.publisher.enqueue();await f.publisher.run();f.confirm();f.revision='revision-two';await f.publisher.enqueue();
 await f.publisher.run();assert.equal((await f.publisher.status()).phase,'queued');await f.publisher.run();assert.equal(f.builds,2);
 f.confirm();await f.publisher.run();assert.equal((await f.publisher.status()).phase,'published');
});

for(const failure of ['ERROR','CANCELED','BLOCKED'])test(`a ${failure} deployment preserves saved changes and supports retry`,async t=>{
 const f=fixture(t);await f.publisher.enqueue();await f.publisher.run();f.ready=failure;await f.publisher.run();
 const status=await f.publisher.status();assert.equal(status.phase,'error');assert.equal(status.canRetry,true);assert.match(status.message,/Tus cambios están guardados/);
 await f.publisher.enqueue({force:true});await f.publisher.run();assert.equal(f.builds,2);
});

for(const failure of ['ERROR','CANCELED','BLOCKED','timeout'])test(`a superseded ${failure} build automatically publishes the latest saved corrections`,async t=>{
 const f=fixture(t);await f.publisher.enqueue();await f.publisher.run();
 f.revision='corrected-spaces-and-capitals';await f.publisher.enqueue();
 if(failure==='timeout')f.advance(61000);else f.ready=failure;
 await f.publisher.run();
 const waiting=await f.publisher.status();assert.equal(waiting.phase,'queued');assert.equal(waiting.pending,true);assert.equal(waiting.canRetry,false);
 assert.equal(f.stored.job,null);assert.equal(f.builds,1);
 await f.publisher.run();assert.equal(f.builds,2);assert.equal(f.stored.job.revision,'corrected-spaces-and-capitals');
 f.confirm();await f.publisher.run();assert.equal((await f.publisher.status()).phase,'published');
});

test('a replacement build failure without another save stops instead of retrying indefinitely',async t=>{
 const f=fixture(t);await f.publisher.enqueue();await f.publisher.run();
 f.revision='latest-corrections';await f.publisher.enqueue();f.ready='ERROR';
 await f.publisher.run();await f.publisher.run();assert.equal(f.builds,2);
 await f.publisher.run();assert.equal((await f.publisher.status()).phase,'error');
 await f.publisher.run();assert.equal(f.builds,2);
});

test('an unconfirmed domain switch times out without claiming publication',async t=>{
 const f=fixture(t);await f.publisher.enqueue();await f.publisher.run();f.advance(61000);await f.publisher.run();assert.equal((await f.publisher.status()).phase,'error');assert.equal(f.stored.job,null);
});

test('translation or SEO validation failure prevents deployment after saving',async t=>{
 const f=fixture(t),publisher=createPublication({...f.options,prepare:async()=>{throw Error('Translations incomplete');}});t.after(()=>publisher.stop());
 await publisher.enqueue();await publisher.run();assert.equal(f.builds,0);assert.equal((await publisher.status()).phase,'error');
});

test('a restarted Studio resumes its persisted job and verifies the public domain',async t=>{
 const f=fixture(t);await f.publisher.enqueue();await f.publisher.run();f.publisher.stop();
 const resumed=createPublication(f.options);t.after(()=>resumed.stop());await resumed.resume();assert.equal((await resumed.status()).phase,'building');
 f.confirm();await resumed.run();assert.equal((await resumed.status()).phase,'published');assert.equal(f.builds,1);
});

test('a restart rechecks saved content even when the last persisted state said published',async t=>{
 const f=fixture(t,{persisted:{phase:'published',sequence:4,job:null}});f.confirm(0);f.revision='unpublished-after-storage-failure';
 await f.publisher.resume();assert.equal((await f.publisher.status()).phase,'queued');await f.publisher.run();assert.equal(f.builds,1);
});

test('a queue storage failure remains an error rather than an indefinitely waiting confirmation',async t=>{
 const f=fixture(t),publisher=createPublication({...f.options,store:{load:async()=>null,save:async()=>{throw Error('Unavailable');}}});t.after(()=>publisher.stop());
 await assert.rejects(publisher.enqueue());assert.equal((await publisher.status()).phase,'error');assert.equal(f.builds,0);
});
