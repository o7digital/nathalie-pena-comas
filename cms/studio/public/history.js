const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={gallery:'Fotografías',albums:'Discografía',videos:'Vídeos',concerts:'Agenda',site_images:'Imágenes del sitio',site_texts:'Textos y traducciones',studio_seo:'Protecciones SEO',directus_files:'Archivos subidos'};
const actions={create:'Creación',update:'Modificación',delete:'Eliminación'};
const value=v=>v===null?'—':typeof v==='object'?JSON.stringify(v,null,2):String(v);
export function createHistoryUI({api,current,root}){
 let generation=0,collection='',source='all',next=null;
 const host=()=>root();
 const cards=entries=>entries.map(entry=>`<article class="history-entry panel"><header><div><span class="eyebrow">${escape(labels[entry.collection])} · ${escape(actions[entry.action])}</span><h2>${escape(entry.actor.name)}</h2><p>${escape(entry.actor.email||'')}${entry.delegatedAccount?` · Cuenta ARM: ${escape(entry.delegatedAccount)}`:''}</p></div><time datetime="${escape(entry.timestamp)}">${escape(new Intl.DateTimeFormat('es',{dateStyle:'medium',timeStyle:'short'}).format(new Date(entry.timestamp)))}</time></header><p>${entry.source==='studio'?'Studio':'Origen no registrado (historial anterior u otro acceso CMS)'} · <span class="history-record">${escape(entry.item)}</span></p><details data-history-id="${entry.id}"><summary>Ver los cambios</summary><div class="history-detail" aria-live="polite"></div></details></article>`).join('');
 async function load(append=false){
  const turn=++generation,params=new URLSearchParams({source});if(collection)params.set('collection',collection);if(append&&next)params.set('before',next);
  const button=host().querySelector('[data-history-more]');if(button)button.disabled=true;
  try{
   const result=await api('/api/history?'+params);if(turn!==generation||!current())return;
   const list=host().querySelector('[data-history-list]');if(!append)list.innerHTML='';
   list.insertAdjacentHTML('beforeend',cards(result.entries));if(!list.children.length)list.innerHTML='<p class="panel">No hay cambios para este filtro.</p>';
   next=result.next;button.hidden=!next;host().querySelector('[data-history-error]').textContent='';
  }catch(error){if(turn===generation&&current())host().querySelector('[data-history-error]').textContent=error.message;}
  finally{if(turn===generation&&current())button.disabled=false;}
 }
 async function show(){
  host().innerHTML=`<header class="page-head"><div><span class="eyebrow">MI SITIO</span><h1>Historial de cambios</h1><p>Quién cambió qué y cuándo. Registro de los cambios guardados del sitio, incluidas las traducciones automáticas.</p></div></header><section class="panel history-intro"><p>El historial se conserva en la base de datos. Aquí puedes consultarlo, sin modificarlo ni borrarlo. Las fechas se muestran en tu zona horaria.</p><p>Incluye los registros anteriores disponibles. Cuando no existe una versión anterior, se indica expresamente. Los cambios de código se consultan por separado en Git.</p><div class="history-filters"><label>Contenido<select data-history-collection aria-label="Contenido"><option value="">Todo el sitio</option>${Object.entries(labels).map(([key,label])=>`<option value="${key}" ${collection===key?'selected':''}>${label}</option>`).join('')}</select></label><label>Origen<select data-history-source aria-label="Origen"><option value="all" ${source==='all'?'selected':''}>Todos, incluido el historial anterior</option><option value="studio" ${source==='studio'?'selected':''}>Studio identificado</option></select></label><button type="button" class="button quiet" data-history-refresh>Actualizar historial</button></div></section><p class="form-error" data-history-error role="alert"></p><div data-history-list aria-live="polite"></div><button type="button" class="button" data-history-more hidden>Ver cambios anteriores</button>`;
  host().querySelector('[data-history-collection]').onchange=event=>{collection=event.target.value;next=null;load();};
  host().querySelector('[data-history-source]').onchange=event=>{source=event.target.value;next=null;load();};
  host().querySelector('[data-history-refresh]').onclick=()=>load();host().querySelector('[data-history-more]').onclick=()=>load(true);
  host().querySelector('[data-history-list]').addEventListener('toggle',async event=>{
   const details=event.target;if(!details.matches('details[data-history-id]')||!details.open||details.dataset.loaded)return;
   const target=details.querySelector('.history-detail');target.textContent='Cargando revisión…';
   try{const result=await api('/api/history/'+details.dataset.historyId);if(!current()||!details.isConnected)return;
    target.innerHTML=`<p>${escape(result.subject?.title||result.entry.item)}${result.subject?.locale?' · Idioma: '+escape(result.subject.locale):''}${result.subject?.automatic?' · Traducción automática':''}</p>`+(result.versions.length?result.versions.map(version=>`${version.beforeAvailable?'':'<p class="history-note">La versión anterior no está disponible. No se puede reconstruir el valor previo.</p>'}<div class="history-table-wrap"><table><caption>Revisión ${version.id}</caption><thead><tr><th>Campo</th><th>Antes</th><th>Después</th></tr></thead><tbody>${version.changes.map(change=>`<tr><th scope="row">${escape(change.field)}</th><td><pre>${escape(value(change.before))}</pre></td><td><pre>${escape(value(change.after))}</pre></td></tr>`).join('')}</tbody></table></div>`).join(''):'<p>La actividad está registrada, pero sus valores de revisión no están disponibles.</p>');details.dataset.loaded='true';
   }catch(error){target.textContent=error.message;}
  },true);
  await load();
 }
 return {show,reset(){generation++;collection='';source='all';next=null;}};
}
