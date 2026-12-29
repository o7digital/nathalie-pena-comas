const pending=new Set(['queued','building','verifying']);
const waiting='Espera unos minutos y luego verifica. Estamos publicando tus cambios.';

// The durable outbox survives browser closures and Studio restarts. Rebuild only
// the currently released source: development pushes never become public here.
export function createPublication({store,prepare,token,project,team,site,previewHook,fetcher=fetch,now=Date.now,debounceMs=3000,pollMs=4000,timeoutMs=600000,autoRun=true}){
 let state,initializing,timer,running=false,stopped=false,saveTail=Promise.resolve();
 const date=()=>new Date(now()).toISOString();
 async function init(){
  if(!initializing)initializing=(async()=>{
   state=await store.load()||{phase:'idle',sequence:0,job:null};
   // Never trust an old green badge after a restart: recheck the actual source.
   if(state.phase==='published'){state={...state,phase:'queued',sequence:state.sequence+1,force:false};schedule(0);}
  })().catch(error=>{initializing=null;throw error;});
  await initializing;
 }
 function publicState(){
  const phase=state.phase;
  return {phase,url:site,requestedAt:state.requestedAt||null,publishedAt:state.publishedAt||null,
   message:pending.has(phase)?waiting:phase==='published'?'Sitio publicado. Tus últimos cambios ya están visibles.':phase==='error'?state.error:'Los cambios publicados se actualizarán automáticamente al guardar.',
   canRetry:phase==='error',pending:pending.has(phase)};
 }
 async function update(patch){
  state={...state,...patch};const snapshot=structuredClone(state);
  saveTail=saveTail.catch(()=>{}).then(()=>store.save(snapshot));await saveTail;
 }
 function schedule(delay=pollMs){
  if(!autoRun||stopped)return;clearTimeout(timer);
  timer=setTimeout(()=>run().catch(()=>{}),delay);timer.unref?.();
 }
 async function api(path,body){
  const url=new URL(path,'https://api.vercel.com');url.searchParams.set('teamId',team);
  const response=await fetcher(url,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000),redirect:'error'});
  if(!response.ok)throw Error('No se pudo comunicar con el servicio de publicación. Tus cambios están guardados. Pulsa Reintentar publicación.');
  return response.json();
 }
 async function manifest(){
  const url=new URL('/site-version.json',site);url.searchParams.set('check',String(now()));
  const response=await fetcher(url,{cache:'no-store',signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!response.ok)return null;
  const value=await response.json();return value.schemaVersion===1?value:null;
 }
 async function enqueue({force=false}={}){
  await init();
  try{await update({sequence:state.sequence+1,requestedAt:date(),force:state.force||force,error:null,...(!state.job?{phase:'queued'}:{})});}
  catch{state={...state,phase:'error',job:null,error:'Tus cambios están guardados. No se pudo iniciar la publicación. Pulsa Reintentar publicación.'};throw Error(state.error);}
  schedule(debounceMs);return publicState();
 }
 async function run(){
  await init();if(running||stopped||!pending.has(state.phase))return;running=true;
  try{
   if(!state.job){
    const sequence=state.sequence,content=await prepare();
    const live=await manifest();
    if(sequence!==state.sequence)return;
    if(!state.force&&live?.revision===content.revision){
     await update({phase:'published',revision:content.revision,publishedAt:live.builtAt,error:null});return;
    }
    // A failed production attempt can replace targets.production while the public
    // domain still serves the previous release. Resolve that domain explicitly.
    const unavailable='No se encontró una versión pública disponible para actualizar. Tus cambios están guardados.';
    const released=await api(`/v9/projects/${project}`),hostname=new URL(site).hostname;
    if(released.id!==project)throw Error(unavailable);
    const alias=await api(`/v4/aliases/${encodeURIComponent(hostname)}`);
    if(alias.alias!==hostname||alias.projectId!==project||!alias.deploymentId)throw Error(unavailable);
    const source=await api(`/v13/deployments/${encodeURIComponent(alias.deploymentId)}`);
    if(source.id!==alias.deploymentId||source.projectId!==project||source.target!=='production'||source.readyState!=='READY')throw Error(unavailable);
    const job=await api('/v13/deployments',{name:released.name,project,deploymentId:source.id,target:'production',withLatestCommit:false});
    if(!job.id||!job.url)throw Error('No se confirmó el inicio de la publicación. Tus cambios están guardados.');
    await update({phase:'building',job:{id:job.id,url:job.url,sequence,revision:content.revision,startedAt:now()},force:false,error:null});
    // This hook updates the private visual editor separately from the public release.
    if(previewHook)await fetcher(previewHook,{method:'POST',signal:AbortSignal.timeout(20000),redirect:'error'}).catch(()=>{});
   }else{
    const job=state.job;
    const superseded=()=>state.sequence!==job.sequence;
    const queueLatest=()=>update({phase:'queued',job:null,error:null});
    // A save can replace translations while an older build is reading the CMS.
    // That build may fail its consistency check. Keep the newer save queued;
    // only failures of the latest request should require a manual retry.
    if(now()-job.startedAt>timeoutMs&&superseded()){await queueLatest();return;}
    if(now()-job.startedAt>timeoutMs)throw Error('La publicación tarda más de lo previsto y todavía no está confirmada. Tus cambios están guardados. Pulsa Reintentar publicación.');
    const deployment=await api(`/v13/deployments/${job.id}`);
    if(['ERROR','CANCELED','BLOCKED'].includes(deployment.readyState)&&superseded()){await queueLatest();return;}
    if(['ERROR','CANCELED','BLOCKED'].includes(deployment.readyState))throw Error('No se pudo publicar el sitio. Tus cambios están guardados. Pulsa Reintentar publicación.');
    if(deployment.readyState==='READY'){
     await update({phase:'verifying'});
     const sequence=state.sequence,content=await prepare(),live=await manifest();
     if(sequence!==state.sequence)return;
     if(live?.deployment===job.url&&live.revision===content.revision){
      await update({phase:'published',job:null,revision:content.revision,publishedAt:live.builtAt,error:null});
     }else if(sequence!==job.sequence){
      // A newer save arrived during the build. Publish the complete latest state.
      await update({phase:'queued',job:null});
     }
    }
   }
  }catch(error){console.info(JSON.stringify({event:'publication.failed',at:date(),phase:state?.phase==='building'?'building':'processing'}));await update({phase:'error',job:null,error:error.message.startsWith('No se')||error.message.startsWith('La publicación')?error.message:'Tus cambios están guardados, pero la publicación no pudo completarse. Pulsa Reintentar publicación.'});}
  finally{running=false;if(pending.has(state.phase))schedule();}
 }
 return {
  enqueue,run,
  async status(){await init();return publicState();},
  async resume(){await init();if(pending.has(state.phase))schedule();else await enqueue();},
  stop(){stopped=true;clearTimeout(timer);},
 };
}
