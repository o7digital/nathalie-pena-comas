// Isolated CMS fixtures: build the real pages without touching customer data.
import http from 'node:http';
import {once} from 'node:events';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import {parse} from 'parse5';
import {renderAgenda} from '../../api/agenda.js';
import {agendaTemplate} from './build-agenda.mjs';
import sharp from 'sharp';

const root=process.env.CALENDAR_BUILD_ROOT||fileURLToPath(new URL('../../',import.meta.url)),output=await mkdtemp(join(tmpdir(),'nathalie-calendar-cms-'));
const image=await sharp(await readFile(join(root,'src/assets/esclavo-cover.jpg'))).resize({width:320}).webp().toBuffer();
const album={id:'fixture-album',status:'published',sort:0,title:'Álbum de prueba',detail:'Fixture',category:'contemporary',url:'https://music.example/album',image:{id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',width:1200,height:1200,type:'image/jpeg'}};
let event;
const fixture=http.createServer((req,res)=>{
 assert.equal(req.headers.authorization,'Bearer isolated-calendar-build');
 const path=new URL(req.url,'http://fixture.test').pathname;
 if(path.startsWith('/assets/')){res.setHeader('Content-Type','image/webp');res.end(image);return;}
 const translations=['title','ensemble','venue','city'].map((field,index)=>({id:'fixture-'+field,status:'published',sort:index,locale:'en',key:`content:concerts:${event.id}:${field}`,value:event[field]}));
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:path==='/items/concerts'?[event]:path==='/items/albums'?[album]:path==='/items/site_texts'?translations:[]}));
});
fixture.listen(0,'127.0.0.1');await once(fixture,'listening');
const nodes=node=>[node,...(node.childNodes||[]).flatMap(nodes)];
const attr=(node,key)=>node.attrs?.find(row=>row.name===key)?.value;
const hasClass=(node,value)=>(attr(node,'class')||'').split(/\s+/).includes(value);
const text=node=>node.nodeName==='#text'?node.value:(node.childNodes||[]).map(text).join('');
try{
 for(const [status,url]of [['soon','https://tickets.example/edited'],['none',''],['free',''],['available','https://tickets.example/new-booking']]){
  event={id:'concert-2027-04-07',status:'published',sort:0,title:'Actuación editada en Studio',date:'2031-04-09',end_date:'2031-04-11',ensemble:'Ensemble editado',venue:'Teatro editado',city:'Ciudad editada',url,ticket_status:status};
  await promisify(execFile)(process.execPath,[join(root,'node_modules/astro/astro.js'),'build','--outDir',output],{cwd:root,env:{...process.env,DIRECTUS_URL:'http://127.0.0.1:'+fixture.address().port,DIRECTUS_READ_TOKEN:'isolated-calendar-build'},timeout:120000,maxBuffer:4*1024*1024});
  for(const locale of ['es','en']){
   const template=agendaTemplate(await readFile(join(output,locale,'index.html'),'utf8'));
   const page=nodes(parse(renderAgenda(template,'2031-04-11')));
   const after=nodes(parse(renderAgenda(template,'2031-04-12')));
   assert(!after.some(node=>['concert','concert-spotlight','booking-link'].some(name=>hasClass(node,name))));
   const archive=after.find(node=>attr(node,'data-official-links')==='concerts');
   assert.equal(attr(archive,'hidden'),undefined);
   assert(text(archive).includes(event.title));
   assert.deepEqual(nodes(archive).filter(node=>node.tagName==='a').map(node=>attr(node,'href')),url?[url]:[]);
   assert.equal(attr(after.find(node=>hasClass(node,'concert-empty')),'hidden'),undefined);
   const row=page.find(node=>hasClass(node,'concert'));assert(row);assert.equal(attr(row,'data-concert-date'),event.date);
   const rowNodes=nodes(row);assert.equal(text(rowNodes.find(node=>node.tagName==='h3')),event.title);
   assert(text(row).includes(event.venue));assert(text(row).includes(event.city));
   const ticketLinks=rowNodes.filter(node=>node.tagName==='a');
   const headerLinks=page.filter(node=>hasClass(node,'booking-link'));
   const featured=nodes(page.find(node=>hasClass(node,'concert-spotlight'))).filter(node=>hasClass(node,'btn-gold'));
   for(const links of [ticketLinks,headerLinks,featured])assert.deepEqual(links.map(node=>attr(node,'href')),status==='available'?[url]:[]);
   if(status==='soon')assert(text(row).includes(locale==='es'?'Entradas próximamente':'Tickets coming soon'));
   if(status==='free')assert(text(row).includes(locale==='es'?'Entrada libre':'Free admission'));
  }
 }
 console.log(JSON.stringify({cmsCalendarBuild:'passed',statuses:['soon','none','free','available'],editedDatesAndCopy:true,clearedAndChangedTicketLinks:true,headerAndFeaturedRespectAvailability:true,locales:['es','en'],customerWrites:0}));
}finally{fixture.closeAllConnections();fixture.close();await rm(output,{recursive:true,force:true});}
