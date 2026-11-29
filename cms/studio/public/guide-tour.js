const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const guideTours=[
 {id:'photos',title:'Subir y revisar fotografías',description:'Encuentra la carga, los borradores y el editor de imágenes.',steps:[
  ['gallery','.page-head','Tu galería','Aquí organizas tus fotografías. El recorrido señala los controles; no sube archivos ni guarda cambios por ti.'],
  ['gallery','.media-shortcuts','Selecciona una fotografía','Usa Subir fotos desde mi dispositivo. JPG, PNG, WebP o AVIF, hasta 25 MB. Una foto HEIC necesita convertirse a JPG. Si solo estás aprendiendo, puedes continuar sin seleccionar archivos.'],
  ['gallery','.section-tools','Revisa los borradores','Las fotos nuevas se guardan como Borrador. Usa los filtros para encontrarlas; abre Editar en la tarjeta para revisar título, crédito y fotografía.'],
  ['gallery','#items','Comprueba antes de compartir','En una ficha, Subir otra fotografía prepara el reemplazo; Guardar cambios lo aplica. Elige Publicado solo cuando esté lista. El recorrido nunca publica tus fotografías.']
 ]},
 {id:'texts',title:'Editar y traducir textos',description:'Edita títulos, párrafos, nombres y listas en verde, y guarda sus traducciones.',steps:[
  ['about','.page-head','La artista, en tus palabras','Vamos a la sección La artista. Sus textos originales están en español. Tus borradores pendientes se conservan durante el recorrido.'],
  ['about','.editing-legend','Reconoce los colores','Verde: texto editable. Azul: fotografías y vídeos. Los títulos y las listas también son verdes. El rojo se reserva a las reglas y los bloqueos SEO.'],
  ['about','.studio-text-fields','Encuentra los campos de texto','Abre Campos de texto, idiomas y traducciones para ver los formularios. También puedes editar en la vista visual. No necesitas cambiar nada para terminar este recorrido.'],
  ['about','[data-section-form]','Guardar y traducir','Después de una edición real, Guardar y traducir prepara los diez idiomas adicionales. Revisa las traducciones y después actualiza la vista previa. Este recorrido no pulsa Guardar.']
 ]},
 {id:'seo',title:'Desbloquear los campos SEO',description:'Practica el acceso de superusuario y comprende los bloqueos.',steps:[
  ['seo','#seo-elevation','Tu acceso SEO','Pulsa Introducir contraseña SEO si quieres editar. Es una contraseña distinta de la entrada al Studio. El recorrido no conoce, guarda ni completa tu contraseña.'],
  ['seo','.seo-section-grid','Elige la sección','Cada tarjeta muestra sus palabras y su estado. Configurar SEO abre las reglas de esa sección. El acceso dura 15 minutos y puedes volver a protegerlo antes.'],
  ['about','.seo-panel','Revisa las reglas','Con acceso autorizado puedes editar las listas de palabras. Si la sección está Fijada, desmarca Fijar esta sección y guarda sus reglas para habilitar sus contenidos. Mantén las palabras protegidas o ajusta primero su lista.'],
  ['seo','#seo-elevation','Vuelve a proteger','Tras guardar tus cambios, utiliza Volver a proteger. Cuando el acceso caduque, los campos rojos vuelven a quedar protegidos; los borradores permanecen.']
 ]},
 {id:'agenda',title:'Preparar una actuación',description:'Encuentra las fechas, el formulario y los estados de publicación.',steps:[
  ['concerts','.page-head','Tu agenda','Las actuaciones se crean manualmente. Revisa siempre día, mes, año, sala y ciudad.'],
  ['concerts','[data-action=new]','Nueva actuación','Este botón abre el formulario. Puedes usarlo después del recorrido: no se crea ninguna ficha al señalarlo. Añade la taquilla HTTPS y el estado de las entradas.'],
  ['concerts','#items','Calendario y lista','Usa Próximas, Historial o Todas y los filtros de publicación para encontrar una fecha. Guarda un borrador antes de confirmar su publicación.']
 ]},
 {id:'preview',title:'Revisar la vista previa',description:'Comprende qué se guarda y qué se publica.',steps:[
  ['overview','.page-head','Guardar y actualizar son pasos distintos','Guardar conserva las fichas en el Studio. Publicado permite incorporarlas en una futura actualización; ninguno de estos pasos cambia por sí solo el dominio oficial.'],
  ['overview','[data-action=publish]','Actualizar vista previa','Cuando tus contenidos estén listos puedes pulsar este botón. Este recorrido lo señala, pero nunca lo activa. Espera a que termine la actualización.'],
  ['overview','.page-head a','Revisa el resultado','Visitar mi sitio abre la versión de revisión. Comprueba ordenador, móvil, idiomas, imágenes y enlaces. La publicación del dominio oficial se solicita al equipo.']
 ]}
];
export function createGuideTour({navigate,account,onProgress}){
 let active=null,index=0,highlight=null,focusBefore=null,observerTimer;const panel=document.createElement('section');panel.className='guide-tour-panel';panel.hidden=true;panel.setAttribute('aria-label','Recorrido interactivo');document.body.append(panel);
 const key=()=>account()?'npc-guide-v1:'+encodeURIComponent(account()):null;
 function completed(){try{const v=JSON.parse(localStorage.getItem(key())||'[]');return Array.isArray(v)?v.filter(id=>guideTours.some(t=>t.id===id)):[];}catch{return [];}}
 function write(value){try{const k=key();if(k)localStorage.setItem(k,JSON.stringify(value));}catch{}}
 function cards(){const done=completed();return `<section class="guide-learning" aria-label="Aprender con recorridos"><h2>Aprende dentro de tu Studio</h2><p>Elige un recorrido. Te llevamos a cada sección y señalamos sus controles. Tú decides si editas; el guía no guarda, sube archivos ni publica contenido.</p><p class="guide-completion" role="status">${done.length} de ${guideTours.length} recorridos completados</p><div class="guide-tour-cards">${guideTours.map(t=>`<article><h3>${t.title}</h3><p>${t.description}</p><button type="button" class="button quiet" data-guide-start="${t.id}">${done.includes(t.id)?'Repetir recorrido ✓':'Empezar recorrido'}</button></article>`).join('')}</div><button class="button quiet" type="button" data-guide-reset>Reiniciar mi progreso</button><label class="guide-search-label">Buscar en la guía<input id="guide-search" type="search" placeholder="Fotos, contraseña SEO, agenda…" aria-controls="guide-manual"></label><p id="guide-search-status" role="status" aria-live="polite"></p></section>`;}
 function clearHighlight(){highlight?.classList.remove('guide-highlight');highlight=null;}
 function locate(scroll=false){if(!active)return;const step=active.steps[index],target=document.querySelector(step[1])||document.querySelector('.page-head');if(target!==highlight){clearHighlight();highlight=target;highlight?.classList.add('guide-highlight');}if(scroll&&target)target.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
 function show(){if(!active)return;const step=active.steps[index];panel.hidden=false;panel.innerHTML=`<div class="guide-tour-top"><span class="eyebrow">${esc(active.title)} · ${index+1}/${active.steps.length}</span><button type="button" class="icon-button" data-guide-exit aria-label="Cerrar recorrido">✕</button></div><h2 id="guide-step-title" tabindex="-1">${esc(step[2])}</h2><p>${esc(step[3])}</p><p class="guide-tour-position" aria-live="polite">Paso ${index+1} de ${active.steps.length}</p><div class="guide-tour-actions"><button class="button quiet" type="button" data-guide-back ${index===0?'disabled':''}>Anterior</button><button class="button quiet" type="button" data-guide-locate>Ver la zona</button><button class="button primary" type="button" data-guide-next>${index===active.steps.length-1?'Terminar':'Siguiente'}</button></div>`;navigate(step[0]);requestAnimationFrame(()=>{locate(true);panel.querySelector('h2').focus({preventScroll:true});});}
 function stop(){active=null;panel.hidden=true;panel.replaceChildren();clearHighlight();if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});else document.querySelector('#main h1')?.focus({preventScroll:true});}
 document.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.dataset.guideStart){const tour=guideTours.find(t=>t.id===button.dataset.guideStart);if(tour){focusBefore=button;active=tour;index=0;show();}}
  if(button.hasAttribute('data-guide-exit'))stop();
  if(button.hasAttribute('data-guide-back')&&active){index=Math.max(0,index-1);show();}
  if(button.hasAttribute('data-guide-locate'))locate(true);
  if(button.hasAttribute('data-guide-next')&&active){if(index<active.steps.length-1){index++;show();}else{const done=[...new Set([...completed(),active.id])];write(done);stop();navigate('guide');onProgress();}}
  if(button.hasAttribute('data-guide-reset')){write([]);onProgress();}
 });
 const normalize=value=>String(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 document.addEventListener('input',event=>{if(event.target.id!=='guide-search')return;const term=normalize(event.target.value.trim());let count=0;for(const section of document.querySelectorAll('.guide-section')){section.hidden=Boolean(term&&!normalize(section.textContent).includes(term));if(!section.hidden)count++;}document.querySelector('#guide-search-status').textContent=term?`${count} secciones encontradas` :'';});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&active&&!document.querySelector('dialog[open]')){event.preventDefault();stop();}});
 const observer=new MutationObserver(()=>{if(!active)return;clearTimeout(observerTimer);observerTimer=setTimeout(()=>locate(),30);});observer.observe(document.querySelector('#main'),{childList:true,subtree:true});
 return {cards,reset(){stop();},active:()=>Boolean(active)};
}
