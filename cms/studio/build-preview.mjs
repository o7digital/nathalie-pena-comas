import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {agendaTemplate} from './build-agenda.mjs';
import {annotatePreview,previewPath} from './preview.mjs';
import siteMap from './site-map.json' with {type:'json'};
import concertDetails from '../../src/data/concert-details.json' with {type:'json'};
const snapshot=JSON.parse(await readFile('dist/studio-snapshot.json','utf8'));
await mkdir('dist/_studio/pages',{recursive:true});
await mkdir('lib/agenda.generated',{recursive:true});
let count=0;
for(const locale of snapshot.locales)for(const [path,initialSection] of [['','settings'],['privacy/','privacy'],[concertDetails.path,'concert']]){
 const page=`/${locale}/${path}`;
 const html=await readFile(`dist${page}index.html`,'utf8');
 const preview=annotatePreview(html,{texts:snapshot.texts[locale],images:snapshot.images,sections:siteMap.sections,initialSection});
 if(!path){
  for(const [view,source] of [['site',html],['studio',preview]]){
   await writeFile(`lib/agenda.generated/${locale}-${view}.json`,JSON.stringify(agendaTemplate(source)));
  }
 }
 // On Vercel, static files would shadow the calendar function's rewrites.
 // Keep them locally for astro preview and the offline, no-JS fallback.
 if(!path && process.env.VERCEL==='1')await rm(`dist${page}index.html`);
 else await writeFile(`dist${previewPath(page)}`,JSON.stringify({version:1,page,html:preview}));
 count++;
}
await rm('dist/studio-snapshot.json');
console.log(`Studio: ${count} visual page previews generated.`);
