// Read the CMS's transactional audit trail. Never create a parallel, lossy log.
export const historyCollections = {
 gallery:['id','title','credit','image','status','sort'],
 albums:['id','title','detail','url','category','image','status','sort'],
 videos:['id','title','detail','youtube_id','source_type','video_file','category','image','status','sort'],
 concerts:['id','title','date','end_date','ensemble','venue','city','url','ticket_status','status','sort'],
 site_images:['id','title','key','image','status','sort'],
 site_texts:['id','key','locale','value','status','sort','source_hash','auto_translated','translated_at'],
 studio_seo:['id','locked','protected_keywords','required_keywords','revision','locked_hash','updated_at'],
 directus_files:['id','title','filename_download','type','filesize','width','height','duration','folder'],
};
const actions=['create','update','delete'];
const activityFields='id,timestamp,action,collection,item,user,user_agent';
export class HistoryError extends Error {constructor(status,message){super(message);this.status=status;}}
const positive=value=>/^[1-9]\d{0,14}$/.test(String(value||''));
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
const safeData=(collection,value)=>Object.fromEntries(Object.entries(record(value)).filter(([key])=>historyCollections[collection]?.includes(key)));
function safeActivity(row,actors){
 if(!Object.hasOwn(historyCollections,row.collection)||!actions.includes(row.action))throw new HistoryError(404,'Cambio no encontrado.');
 const user=typeof row.user==='string'?{id:row.user,...record(actors[row.user])}:record(row.user),name=user.name||[user.first_name,user.last_name].filter(Boolean).join(' ');
 const agent=String(row.user_agent||'');
 const marker=agent.match(/^NathalieStudio\/1 request=([\da-f-]{36}) mode=(cms|arm)(?: account=([^ ]+))?$/);
 return {id:row.id,timestamp:row.timestamp,action:row.action,collection:row.collection,item:row.item,
  actor:{id:user.id||null,name:name||user.email||(row.user?'Cuenta CMS no identificada':'Sistema / autor no disponible'),email:user.email||null},
  source:marker?'studio':'unspecified',requestId:marker?.[1]||null,
  delegatedAccount:marker?.[2]==='arm'&&marker[3]?Buffer.from(marker[3],'base64url').toString('utf8'):null};
}
export function createHistory({request,actors={}}){
 const query=(path,params)=>request(path+'?'+new URLSearchParams(params));
 return {
  async list(params=new URLSearchParams()){
   const collection=params.get('collection'),before=params.get('before'),actor=params.get('actor');
   if(collection&&!Object.hasOwn(historyCollections,collection))throw new HistoryError(400,'Selecciona un tipo de contenido válido.');
   if(before&&!positive(before))throw new HistoryError(400,'Página del historial no válida.');
   if(actor&&!/^[a-f\d-]{36}$/i.test(actor))throw new HistoryError(400,'Cuenta no válida.');
   const filter={collection:{_in:collection?[collection]:Object.keys(historyCollections)},action:{_in:actions},...(before?{id:{_lt:Number(before)}}:{}),...(actor?{user:{_eq:actor}}:{})};
   if(params.get('source')==='studio')filter.user_agent={_starts_with:'NathalieStudio/1 '};
   else if(params.has('source')&&params.get('source')!=='all')throw new HistoryError(400,'Origen no válido.');
   const rows=(await query('/activity',{fields:activityFields,sort:'-id',limit:'26',filter:JSON.stringify(filter)})).data;
   if(!Array.isArray(rows))throw new HistoryError(502,'No se pudo leer el historial.');
   return {entries:rows.slice(0,25).map(row=>safeActivity(row,actors)),next:rows.length>25?String(rows[24].id):null};
  },
  async detail(id){
   if(!positive(id))throw new HistoryError(400,'Cambio no válido.');
   // Apply the collection restriction even if a more privileged token is supplied.
   const activity=(await query('/activity',{fields:activityFields,limit:'1',filter:JSON.stringify({id:{_eq:Number(id)},collection:{_in:Object.keys(historyCollections)},action:{_in:actions}})})).data?.[0];
   if(!activity)throw new HistoryError(404,'Cambio no encontrado.');
   const entry=safeActivity(activity,actors);
   const revisions=(await query('/revisions',{fields:'id,collection,item,data,delta',sort:'id',limit:'-1',filter:JSON.stringify({activity:{_eq:Number(id)},collection:{_eq:entry.collection},item:{_eq:entry.item}})})).data;
   if(!Array.isArray(revisions))throw new HistoryError(502,'No se pudo leer la revisión.');
   const versions=[];
   for(const revision of revisions){
    const previous=(await query('/revisions',{fields:'id,data',sort:'-id',limit:'1',filter:JSON.stringify({collection:{_eq:entry.collection},item:{_eq:entry.item},id:{_lt:revision.id}})})).data;
    if(!Array.isArray(previous))throw new HistoryError(502,'No se pudo leer la versión anterior.');
    const before=entry.action!=='create'&&previous[0]?safeData(entry.collection,previous[0].data):null;
    const after=entry.action==='delete'?null:safeData(entry.collection,revision.data);
    const keys=entry.action==='delete'?Object.keys(before||{}):Object.keys(safeData(entry.collection,revision.delta));
    versions.push({id:revision.id,beforeAvailable:entry.action==='create'||Boolean(previous[0]),changes:keys.filter(key=>!before||!after||JSON.stringify(before[key])!==JSON.stringify(after[key])).map(field=>({field,before:before?.[field]??null,after:after?.[field]??null}))});
   }
   const latest=safeData(entry.collection,revisions.at(-1)?.data);
   return {entry,subject:{title:latest.title||latest.key||entry.item,locale:latest.locale||null,automatic:Boolean(latest.auto_translated)},versions};
  },
 };
}
