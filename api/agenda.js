import {readFile} from 'node:fs/promises';
import {parseHTML} from 'linkedom';
import {calendarDay} from '../cms/studio/public/calendar.js';
import {refreshSchedule} from '../src/lib/refresh-schedule.js';

export function renderAgenda(parts,day) {
 const schedule=parts.find(part=>part.kind==='schedule');
 const {document}=parseHTML(schedule.html);
 const section=document.querySelector('#schedule');
 const {featuredEnded}=refreshSchedule(section,day);
 return parts.map(part=>{
  if(typeof part==='string')return part;
  if(part.kind==='schedule')return section.outerHTML;
  return featuredEnded?'':part.html;
 }).join('');
}

// Each instance can reuse a day's rendering. Never serve yesterday's HTML,
// even if neither the published records nor the deployment have changed.
const pages=new Map();
export default async function agenda(req,res){
 const {lang,view}=req.query;
 if(typeof lang!=='string'||!/^(es|en|de|fr|it|sv|hu|hr|ru|zh-TW|ja)$/.test(lang)||!['site','studio'].includes(view)){
  res.statusCode=404;return res.end();
 }
 const day=calendarDay(),key=lang+'-'+view;
 let page=pages.get(key);
 if(page?.day!==day){
  const parts=JSON.parse(await readFile('lib/agenda.generated/'+key+'.json','utf8'));
  const html=renderAgenda(parts,day);
  page={day,body:view==='studio'?JSON.stringify({version:1,page:'/'+lang+'/',html}):html};
  pages.set(key,page);
 }
 res.setHeader('Content-Type',view==='studio'?'application/json; charset=utf-8':'text/html; charset=utf-8');
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('Vercel-CDN-Cache-Control','no-store');
 if(view==='studio')res.setHeader('X-Robots-Tag','noindex, nofollow');
 res.end(req.method==='HEAD'?undefined:page.body);
}
