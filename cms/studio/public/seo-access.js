export function createSeoAccessUI({api,status,onChange,toast}){
 let timer;
 const unlocked=()=>Boolean(status()?.unlocked&&status().until>Date.now());
 const dialog=document.createElement('dialog');dialog.id='seo-unlock';dialog.className='seo-unlock-dialog';dialog.setAttribute('aria-labelledby','seo-unlock-title');
 dialog.innerHTML='<form id="seo-unlock-form"><header><h2 id="seo-unlock-title">Desbloquear edición SEO</h2><button type="button" class="icon-button" data-seo-cancel aria-label="Cerrar">✕</button></header><p>Introduce la contraseña de superusuario SEO, distinta de tu contraseña de entrada. El acceso dura 15 minutos en esta sesión.</p><label>Contraseña de superusuario SEO<input name="password" type="password" autocomplete="off" required maxlength="200"></label><p class="form-error" role="alert"></p><footer><button type="button" class="button quiet" data-seo-cancel>Cancelar</button><button class="button primary" type="submit">Desbloquear campos rojos</button></footer></form>';
 document.body.append(dialog);
 function schedule(){clearTimeout(timer);if(unlocked())timer=setTimeout(async()=>{const previous=status();onChange({...previous,unlocked:false,until:null});toast('El acceso SEO ha caducado. Tus cambios pendientes se conservan.');},Math.max(1,status().until-Date.now()+20));}
 function banner(id='seo-elevation'){const s=status();if(!s)return '';return `<aside id="${id}" class="seo-elevation ${unlocked()?'is-unlocked':''}" role="status"><div><strong>${unlocked()?'Edición SEO autorizada':'Los campos rojos requieren tu contraseña SEO'}</strong><p>${unlocked()?'Acceso hasta las '+new Date(s.until).toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'})+'. Las secciones fijadas se desbloquean en sus reglas SEO.':'Puedes editar los campos verdes y los medios azules. Para cambiar títulos, palabras protegidas o reglas SEO, activa el acceso de superusuario.'}</p></div><button type="button" class="button quiet" ${unlocked()?'data-seo-relock':'data-seo-unlock'} ${!s.eligible||!s.configured?'disabled':''}>${unlocked()?'Volver a proteger':'Introducir contraseña SEO'}</button>${!s.configured?'<small>El acceso SEO está pendiente de configuración.</small>':!s.eligible?'<small>Este acceso está reservado a Nathalie y a su administrador.</small>':''}</aside>`;}
 document.addEventListener('click',async event=>{
  if(event.target.closest('[data-seo-unlock]')){dialog.querySelector('form').reset();dialog.querySelector('[role=alert]').textContent='';dialog.showModal();dialog.querySelector('input').focus();}
  if(event.target.closest('[data-seo-cancel]'))dialog.close();
  if(event.target.closest('[data-seo-relock]'))try{onChange(await api('/api/seo-access/lock',{method:'POST',body:{}}));clearTimeout(timer);toast('Campos SEO protegidos. Tus borradores se conservan.');}catch(e){toast(e.message,true);}
 });
 dialog.addEventListener('close',()=>dialog.querySelector('form').reset());
 dialog.querySelector('form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]');button.disabled=true;error.textContent='';
  try{const result=await api('/api/seo-access/unlock',{method:'POST',body:{password:form.elements.password.value}});form.reset();dialog.close();onChange(result);schedule();toast('Acceso SEO activado durante 15 minutos.');}
  catch(e){error.textContent=e.message;form.elements.password.value='';form.elements.password.focus();}finally{button.disabled=false;}
 });
 async function refresh(){if(!status())return;try{const result=await api('/api/seo-access');if(result.unlocked!==status().unlocked||result.until!==status().until)onChange(result);schedule();}catch{onChange({...status(),unlocked:false,until:null});}}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
 return {banner,unlocked,schedule,refresh,reset(){clearTimeout(timer);dialog.close();}};
}
