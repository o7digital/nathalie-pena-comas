// Run after npm run build. Exercise the actual Vercel function in one process
// across a day change, with the same localized build on both requests.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import agenda from '../../api/agenda.js';
import {previewDocument} from '../../cms/studio/preview.mjs';

async function page(lang,view){
 const headers={};
 let body;
 await agenda({method:'GET',query:{lang,view}},{
  setHeader:(key,value)=>headers[key]=value,
  end:content=>body=content,
 });
 assert.match(headers['Cache-Control'],/no-store/);
 assert.equal(headers['Vercel-CDN-Cache-Control'],'no-store');
 const html=view==='studio'?previewDocument(JSON.parse(body),'/'+lang+'/','https://preview.example/'):body;
 const section=parseHTML(html).document.querySelector('#schedule');
 assert(section);
 const upcoming=Array.from(section.querySelectorAll('.concert'));
 if(view==='studio'){
  for(const row of section.querySelectorAll('[data-concert-id]')){
   const field=row.querySelector('[data-concert-field="title"]');
   assert.deepEqual(JSON.parse(field.dataset.studioText),{collection:'concerts',id:row.dataset.concertId,field:'title'});
  }
 }
 const ids=Array.from(section.querySelectorAll('[data-concert-id]'),node=>node.dataset.concertId);
 assert.equal(ids.length,new Set(ids).size);
 const past=Array.from(section.querySelectorAll('[data-official-links="concerts"] li time'),t=>t.getAttribute('datetime'));
 assert.deepEqual(past,past.slice().sort().reverse());
 assert.equal(section.querySelectorAll('.concert-list')[0].querySelectorAll('.concert').length,Math.min(4,upcoming.length));
 assert.equal(section.querySelector('.concert-more small')?.textContent,upcoming.length>4?'+ '+(upcoming.length-4):undefined);
 return {section,upcoming,past};
}

test('all languages and script-free Studio previews archive exactly once with no rebuild',async t=>{
 const start=Date.now();
 t.mock.timers.enable({apis:['Date'],now:start});
 for(const lang of ['es','en','de','fr','it','sv','hu','hr','ru','zh-TW','ja'])for(const view of ['site','studio']){
  t.mock.timers.setTime(start);
  const before=await page(lang,view);
  const dates=before.upcoming.map(row=>row.dataset.concertDate);
  if(!dates.length)continue;
  const end=before.upcoming.map(row=>row.dataset.concertEnd||row.dataset.concertDate).sort().at(-1);
  const midnight=Date.parse(end+'T00:00:00-06:00')+86400000;
  t.mock.timers.setTime(midnight-1);
  const last=await page(lang,view);
  assert(last.upcoming.length>0);
  t.mock.timers.setTime(midnight);
  const after=await page(lang,view);
  assert.equal(after.upcoming.length,0);
  assert.equal(after.section.querySelector('.concert-empty').hidden,false);
  assert.equal(after.section.querySelector('.concert-spotlight'),null);
  assert.deepEqual(after.past,[...dates,...before.past].sort().reverse());
  assert.deepEqual((await page(lang,view)).past,after.past);
 }
});
