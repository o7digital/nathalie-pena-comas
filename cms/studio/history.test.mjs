import test from 'node:test';
import assert from 'node:assert/strict';
import {createHistory,HistoryError} from './history.mjs';
const actor={id:'11111111-1111-4111-a111-111111111111',first_name:'Nathalie',last_name:'Peña-Comas',email:'artist@example.test'};
const activity={id:101,timestamp:'2026-12-06T21:25:33.443Z',action:'update',collection:'concerts',item:'concert-1',user:actor,user_agent:'NathalieStudio/1 request=22222222-2222-4222-a222-222222222222 mode=cms'};
function fixture(){
 const calls=[];
 const history=createHistory({request:async path=>{
  calls.push(path);const url=new URL(path,'https://cms.test'),filter=JSON.parse(url.searchParams.get('filter'));
  if(url.pathname==='/activity')return {data:[activity]};
  if(url.pathname==='/revisions'&&filter.activity)return {data:[{id:200,data:{id:'concert-1',title:'Nuevo concierto',ticket_status:'soon',password:'never-return'},delta:{title:'Nuevo concierto',ticket_status:'soon',password:'never-return'}}]};
  if(url.pathname==='/revisions')return {data:[{id:199,data:{id:'concert-1',title:'Concierto anterior',ticket_status:'available',password:'never-return'}}]};
  throw Error('Unexpected request');
 }});
 return {history,calls};
}
test('history returns the recorded actor and exact before/after fields without leaking unlisted data',async()=>{
 const {history,calls}=fixture(),result=await history.detail('101');
 assert.deepEqual(result.entry.actor,{id:actor.id,name:'Nathalie Peña-Comas',email:actor.email});
 assert.equal(result.entry.source,'studio');assert.equal(result.entry.requestId,'22222222-2222-4222-a222-222222222222');
 assert.deepEqual(result.versions[0],{id:200,beforeAvailable:true,changes:[{field:'title',before:'Concierto anterior',after:'Nuevo concierto'},{field:'ticket_status',before:'available',after:'soon'}]});
 assert(!JSON.stringify(result).includes('never-return'));assert(!JSON.stringify(result).includes('user_agent'));
 for(const path of calls){const f=JSON.parse(new URL(path,'https://cms.test').searchParams.get('filter'));assert(f.collection);}
});
test('cursor pagination keeps history stable when new changes arrive and restricts collections',async()=>{
 let requested;
 const history=createHistory({request:async path=>{requested=new URL(path,'https://cms.test');return {data:Array.from({length:26},(_,i)=>({...activity,id:100-i}))};}});
 const result=await history.list(new URLSearchParams({collection:'concerts',before:'102',actor:actor.id}));
 assert.equal(result.entries.length,25);assert.equal(result.next,'76');
 const filter=JSON.parse(requested.searchParams.get('filter'));assert.deepEqual(filter.collection,{_in:['concerts']});assert.deepEqual(filter.id,{_lt:102});assert.deepEqual(filter.user,{_eq:actor.id});
 assert.equal(requested.searchParams.get('sort'),'-id');
 for(const query of ['collection=directus_users','before=-1','source=forged','actor=not-a-user'])await assert.rejects(history.list(new URLSearchParams(query)),error=>error instanceof HistoryError&&error.status===400);
});
test('missing prior revisions are explicit and old entries are never falsely attributed to Studio',async()=>{
 const history=createHistory({request:async path=>{const url=new URL(path,'https://cms.test');if(url.pathname==='/activity')return {data:[{...activity,user:null,user_agent:'undici'}]};const filter=JSON.parse(url.searchParams.get('filter'));return {data:filter.activity?[{id:200,data:{title:'Nuevo'},delta:{title:'Nuevo'}}]:[]};}});
 const result=await history.detail('101');assert.equal(result.entry.source,'unspecified');assert.equal(result.entry.actor.id,null);assert.equal(result.versions[0].beforeAvailable,false);assert.equal(result.versions[0].changes[0].before,null);
});
test('private account activity cannot be read even if the upstream returns an unexpected row',async()=>{
 const history=createHistory({request:async()=>({data:[{...activity,collection:'directus_users'}]})});
 await assert.rejects(history.detail('101'),error=>error.status===404);
});
test('automatic translations retain their language and source attribution',async()=>{
 const history=createHistory({request:async path=>{const url=new URL(path,'https://cms.test');if(url.pathname==='/activity')return {data:[{...activity,collection:'site_texts'}]};const f=JSON.parse(url.searchParams.get('filter'));return {data:f.activity?[{id:200,data:{locale:'fr',value:'Nouveau texte',auto_translated:true},delta:{value:'Nouveau texte',auto_translated:true}}]:[{id:199,data:{locale:'fr',value:'Ancien texte'}}]};}});
 const result=await history.detail('101');assert.equal(result.entry.actor.id,actor.id);assert.deepEqual(result.versions[0].changes[0],{field:'value',before:'Ancien texte',after:'Nouveau texte'});
});
