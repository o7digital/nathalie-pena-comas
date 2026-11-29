export function createPublicationUI({api,root,enabled,interval=4000}){
 let timer,active=false,generation=0;
 function stop(){active=false;generation++;clearTimeout(timer);root.hidden=true;}
 function render(status){
  root.hidden=false;root.dataset.phase=status.phase;root.replaceChildren();
  const marker=document.createElement('span');marker.className='publication-marker';marker.setAttribute('aria-hidden','true');marker.textContent=status.phase==='published'?'✓':status.phase==='error'?'!':'↻';
  const copy=document.createElement('div'),title=document.createElement('strong'),message=document.createElement('p');
  title.textContent=status.phase==='published'?'Sitio publicado':status.phase==='error'?'Publicación pendiente':status.pending?'Publicando tus cambios…':'Publicación automática';
  message.textContent=status.message;copy.append(title,message);
  if(status.publishedAt&&!status.pending&&status.phase==='published'){
   const time=document.createElement('small');time.textContent='Última publicación: '+new Intl.DateTimeFormat('es',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(status.publishedAt));copy.append(time);
  }
  root.append(marker,copy);
  if(status.phase==='published'){
   const link=document.createElement('a');link.className='button';link.textContent='Ver sitio publicado ↗';link.href=status.url;link.target='_blank';link.rel='noopener';root.append(link);
  }
  if(status.canRetry){
   const button=document.createElement('button');button.type='button';button.className='button';button.textContent='Reintentar publicación';
   button.onclick=async()=>{button.disabled=true;try{const result=await api('/api/publish',{method:'POST',body:{}});saved(result.publication);}catch(error){render({phase:'error',message:error.message,canRetry:true});}finally{button.disabled=false;}};
   root.append(button);
  }
 }
 async function poll(){
  const current=generation;
  try{const status=await api('/api/publication');if(!active||current!==generation)return;render(status);schedule(status.pending?interval:15000);}
  catch(error){if(!active||current!==generation)return;render({phase:'error',message:error.message,canRetry:true});schedule(15000);}
 }
 function schedule(delay){clearTimeout(timer);if(active)timer=setTimeout(poll,delay);}
 function saved(status){if(!active||!status)return;generation++;render(status);schedule(interval);}
 return {stop,saved,start(){stop();if(enabled()){active=true;poll();}}};
}
