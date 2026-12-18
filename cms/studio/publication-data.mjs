import {createHash} from 'node:crypto';

// Only published website inputs participate. No drafts, account data or credentials.
export const publicationFields={
 gallery:['id','sort','title','credit','image'],
 albums:['id','sort','title','detail','url','category','image'],
 videos:['id','sort','title','detail','youtube_id','source_type','video_file','category','image'],
 concerts:['id','sort','title','date','ensemble','venue','city','url','ticket_status','end_date'],
 site_images:['id','sort','title','key','image'],
 site_texts:['id','sort','key','locale','value'],
};
export function publicationRevision(content){
 const snapshot=Object.entries(publicationFields).map(([collection,fields])=>[collection,
  (content[collection]||[]).filter(row=>row.status==='published').map(row=>{
   // Keep the released revision stable when the optional field is empty.
   const keys=collection==='concerts'&&!row.end_date?fields.filter(key=>key!=='end_date'):fields;
   return keys.map(field=>{
    const value=row[field];
    return field==='image'||field==='video_file'?(typeof value==='object'?value?.id:value)||null:value??null;
   });
  }).sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'en')),
 ]);
 return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
}
