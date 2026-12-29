import {mountMindMap} from './mindmap.js';
let mindmapUI=null,mindmapDirty=false;
import {createArmUI} from './arm.js';
import {createSocialUI} from './social.js';
import {createReportingUI} from './reporting.js';
import {agendaToolbar,calendarMarkup,dateFields,syncDateFields,moveMonth,dateFromParts,calendarDay as today,isPastConcert,watchCalendarDay,concertBadge,concertVisibility} from './calendar.js';
import {visualEditorMarkup,mountVisualEditor,targetKey} from './visual-editor.js';
import {createSeoUI} from './seo.js';
import {proposedContent,sectionRecords} from './seo-data.js';
import {editingKinds,guidanceBadge,editingLegend} from './editor-guidance.js';
import {uploadPhoto} from './media-upload.js';
import {validatePhotoFile} from './photo-data.js';
import {userGuideMarkup} from './guide.js';
import {createSeoAccessUI} from './seo-access.js';
import {createGuideTour} from './guide-tour.js';
import {createVideoUploadUI} from './video-upload.js';
import {createAccountUI} from './account.js';
import {videoSourceType} from './video-data.js';
import {createPublicationUI} from './publication.js';
import {createHistoryUI} from './history.js';
export {};
const $=s=>document.querySelector(s);
const icons={home:'<path d="m3 10 9-7 9 7v10H3Z"/><path d="M9 20v-8h6v8"/>',photo:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',video:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3Z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>',album:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 6a6 6 0 0 1 6 6"/>',text:'<path d="M4 5h16M12 5v15M8 20h8M5 12h4m6 0h4"/>',layout:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 9v12"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m2-15a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 4v2"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',pin:'<path d="M19 10c0 6-7 11-7 11S5 16 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',check:'<path d="m5 12 4 4L19 6"/>',briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 13h18m-11 0v3h4v-3"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'};
icons.globe='<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a17 17 0 0 1 0 18 17 17 0 0 1 0-18Z"/>';
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.photo}</svg>`;
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain=value=>String(value??'').replace(/<[^>]*>/g,'');
const language={es:'Español',en:'English',de:'Deutsch',fr:'Français',it:'Italiano',sv:'Svenska',hu:'Magyar',hr:'Hrvatski',ru:'Русский','zh-TW':'繁體中文',ja:'日本語'};
let nav=[['overview','Resumen','home'],['arm','Relaciones · ARM','people']];
const collectionFor={gallery:'gallery',videos:'videos',concerts:'concerts',albums:'albums',texts:'site_texts',sections:'site_images'};
const labels={gallery:'Fotografías',videos:'Vídeos',concerts:'Actuaciones',albums:'Discografía',site_texts:'Textos e idiomas',site_images:'Mi sitio'};
const state={data:null,session:null,config:{},filter:'all',agendaPeriod:'upcoming',agendaView:'calendar',agendaMonth:'',search:'',locale:'es',editor:null,editorImage:'',site:{sections:[]},seoRules:[],drafts:{},recordDrafts:{},photoDrafts:{},visualPrefs:{device:'desktop'},reviewLocale:'en',translating:false};
let visualUI=null,editorSaving=false,editorPhotoBusy=false,editorPhotoController=null,galleryPhotoBusy=false;
const textToolsOpen={};
const loadedLocales=new Set(),localeRequests=new Map();
let contentGeneration=0;
watchCalendarDay(()=>{
 if(state.data&&route()==='concerts'&&$('#items'))renderItems();
 if($('#editor').open&&state.editor?.collection==='concerts')syncDateFields($('#editor-form'));
});
const route=()=>{const key=location.hash.slice(1),alias={music:'albums',schedule:'concerts',media:'videos',texts:'settings',sections:'home'};return ['mindmap','arm','overview','analytics','subscription','social','seo','guide','account','history'].includes(key)||state.site.sections.some(row=>row.id===(alias[key]||key))?(alias[key]||key):'overview';};
const imageId=row=>typeof row?.image==='string'?row.image:row?.image?.id;
const image=(row,width=640)=>imageId(row)?`/api/image/${encodeURIComponent(imageId(row))}?w=${width}`:'/artist.webp';
const badge=status=>`<span class="badge ${escapeHtml(status)}">${({published:'Publicado',draft:'Borrador',archived:'Archivado'})[status]||'Borrador'}</span>`;
function closeNav(){$('#sidebar').classList.remove('open');$('#nav-backdrop').hidden=true;$('#mobile-menu').setAttribute('aria-expanded','false');}
let toastTimer;
function toast(message,error=false,persistent=false){const el=$('#toast');el.textContent=message;el.classList.toggle('error',error);el.hidden=false;clearTimeout(toastTimer);if(!persistent)toastTimer=setTimeout(()=>el.hidden=true,5500);}
async function api(path,options={}){
 const response=await fetch(path,{...options,headers:{...(options.body instanceof FormData?{}:options.body?{'Content-Type':'application/json'}:{}),...options.headers},body:options.body instanceof FormData?options.body:options.body===undefined?undefined:JSON.stringify(options.body)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok){const error=new Error(data.error||'No se pudo completar la solicitud.');error.status=response.status;if(data.savedContactId)error.savedContactId=data.savedContactId;throw error;}if(data.publication)publicationUI.saved(data.publication);return data;
}
function resetLocales(){contentGeneration++;localeRequests.clear();loadedLocales.clear();loadedLocales.add('es');}
function showLogin(error=''){hideLoginPassword();mindmapUI?.destroy();mindmapUI=null;mindmapDirty=false;publicationUI.stop();visualUI?.destroy();visualUI=null;resetLocales();seoAccessUI.reset();guideTour.reset();accountUI.reset();historyUI.reset();seoUI.reset();socialUI.reset();reportingUI.reset();armUI.reset();state.session=null;state.data=null;state.editor=null;state.seoRules=[];state.drafts={};state.recordDrafts={};state.photoDrafts={};$('#editor').close();closeNav();$('#studio-view').hidden=true;$('#login-view').hidden=false;$('#login-error').textContent=error;}
function acceptContent(result){resetLocales();state.data=result.content;for(const row of state.data.site_texts)loadedLocales.add(row.locale);state.seoRules=result.seoRules||[];}
async function reload(){acceptContent(await api('/api/content?locale=es'));renderNavigation();render();}
function renderNavigation(){
 $('#navigation').innerHTML=nav.map(([key,title,glyph])=>`<a class="nav-item ${route()===key?'active':''} ${key==='arm'?'arm':''}" href="#${key}" ${route()===key?'aria-current="page"':''}>${icon(glyph)}<span>${title}</span>${['gallery','videos','albums'].includes(key)?`<small class="nav-count">${state.data?.[collectionFor[key]]?.filter(r=>r.status!=='archived').length??''}</small>`:''}</a>`).join('');
 $('#navigation').insertAdjacentHTML('beforeend','<a class="nav-item" href="#mindmap">Mapa mental · Temas</a>');
 $('#breadcrumb').textContent=route()==='mindmap'?'Mapa mental · Temas':nav.find(row=>row[0]===route())?.[1]||'Inicio';
}
function actions(add=true){return `<div class="head-actions"><a class="button quiet" href="${escapeHtml(state.config.publication?.enabled?state.config.publication.url:state.config.preview)}" target="_blank" rel="noopener">Ver sitio ↗</a><button class="button gold" data-action="publish">${state.config.publication?.enabled?'Actualizar sitio ↗':'Actualizar vista previa ↗'}</button>${add?`<button class="button primary" ${['gallery','videos'].includes(route())?'data-editing-kind="media"':''} data-action="new">＋ ${route()==='gallery'?'Subir fotos':route()==='videos'?'Subir vídeo':route()==='concerts'?'Nueva actuación':'Nuevo álbum'}</button>`:''}</div>`;}
function heading(title,subtitle,add=true){
 const index=state.site.sections.findIndex(section=>section.id===route());
 return `<header class="page-head editorial-head"><div class="page-head-copy"><span class="eyebrow"><span class="heading-rule" aria-hidden="true"></span> MI UNIVERSO ARTÍSTICO</span><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></div>${actions(add)}${index>=0?`<span class="section-edition" aria-hidden="true">${String(index+1).padStart(2,'0')}</span>`:''}</header>`+(route()==='seo'?seoAccessUI.banner():'');
}
function render(){
 mindmapUI?.destroy();mindmapUI=null;
 if(!state.data)return;
 const current=route(),definition=state.site.sections.find(section=>section.id===current);
 if(!definition||!visualUI?.canReuse(definition,state.visualPrefs)){visualUI?.destroy();visualUI=null;}
 renderNavigation();
 closeNav();
 if(current==='mindmap'){$('#main').innerHTML='<div id="mindmap-host"></div>';mindmapUI=mountMindMap($('#mindmap-host'),{brand:'Temas de Nathalie Studio',topics:['Música y conciertos','Prensa y noticias','Redes y newsletter'],authors:['Nathalie Peña-Comas'],transport:(path,body,method)=>api('/api/editorial/'+path,{method:method||(body===undefined?'GET':'POST'),...(body===undefined?{}:{body})}),onDirty:value=>{mindmapDirty=value;},editorLinks:[{label:'Prensa y noticias',href:'#news'},{label:'Redes sociales',href:'#social'},{label:'Newsletter',href:'#newsletter'}]});return;}
 if(current==='overview')return dashboard();
 if(current==='account')return accountUI.show();
 if(current==='history')return historyUI.show();
 if(current==='guide'){$('#main').innerHTML=userGuideMarkup(guideTour.cards(),Boolean(state.config.publication?.enabled));return;}
 if(current==='arm')return renderArm();
 if(current==='social')return socialUI.show();
 if(current==='analytics')return reportingUI.show();
 if(current==='subscription')return reportingUI.subscription();
 if(current==='seo'){$('#main').innerHTML=heading('SEO de tu sitio','Conserva las palabras importantes y prepara el contenido de cada sección.',false)+editingLegend()+seoUI.overview();return;}
 if(!definition)return dashboard();
 if(!definition.collection)return renderSiteSection(definition);
 const descriptions={gallery:'Momentos que cuentan tu historia. Elige cómo quieres compartirlos.',videos:'Tu voz, en imágenes. Organiza tus interpretaciones y vídeos oficiales.',concerts:state.config.publication?.enabled?'Cada cambio guardado en una actuación publicada actualiza automáticamente tu sitio. Espera la confirmación «Sitio publicado».':'Guarda tus actuaciones y pulsa «Actualizar vista previa» para actualizar la agenda de revisión. La publicación del sitio público se realiza por separado.',albums:'Las obras que forman tu universo musical.',texts:'Tu voz también está en las palabras. Cuida cada idioma de tu sitio.',sections:'La imagen de cada espacio de tu sitio, en un solo lugar.'};
 const currentCollection=collectionFor[current];
 const filters=current==='concerts'
  ? [['all','Todos'],['published','Públicos'],['draft','Borradores'],['archived','Retirados']]
  : [['all','Todo'],['published','Publicado'],['draft','Borradores'],['archived','Archivado']];
 const editorialTools=visualEditorMarkup()+seoUI.markup(definition)+textTools(definition);
 renderSiteMarkup(heading(definition.title,descriptions[current],true)+editingLegend()+(['gallery','videos'].includes(current)?`<div class="media-shortcuts" data-editing-kind="media">${guidanceBadge('media')}<button type="button" class="button" data-action="${current==='gallery'?'upload':'new'}">${current==='gallery'?'Subir fotos desde mi dispositivo':'Subir un archivo de vídeo'}</button><a class="button quiet" href="#${current==='gallery'?'videos':'gallery'}">${current==='gallery'?'Añadir vídeos':'Añadir fotografías'}</a></div>`:'')+(current==='concerts'?'':editorialTools)+
 `<div class="section-tools">${current==='texts'?`<label class="locale-label">Idioma de edición <select class="locale-picker" id="locale">${Object.entries(language).map(([key,label])=>`<option value="${key}" ${state.locale===key?'selected':''}>${label}</option>`).join('')}</select></label>`:`<div class="tabs" role="group" aria-label="Filtrar contenido">${filters.map(([key,label])=>`<button class="tab ${state.filter===key?'active':''}" data-filter="${key}">${label}</button>`).join('')}</div>`}${current==='concerts'?`<label class="locale-label">Fechas<select id="agenda-period"><option value="upcoming" ${state.agendaPeriod==='upcoming'?'selected':''}>Próximas</option><option value="history" ${state.agendaPeriod==='history'?'selected':''}>Historial</option><option value="all" ${state.agendaPeriod==='all'?'selected':''}>Todas</option></select></label>`:''}<label class="search">${icon('search')}<input id="search" type="search" aria-label="Buscar contenido" placeholder="Buscar en ${labels[currentCollection].toLowerCase()}…" value="${escapeHtml(state.search)}"></label></div><div id="items"></div>${current==='gallery'?`<button class="upload-zone" data-editing-kind="media" id="dropzone" data-action="upload">${icon('upload')}<span><strong>Un nuevo momento para tu galería</strong><small>Arrastra tus fotos aquí o haz clic para seleccionarlas.</small></span></button>`:''}`+(current==='concerts'?editorialTools:''));
 renderItems();renderTranslationReview();mountSectionVisual(definition);
}
function filtered(day=today()){return(state.data[collectionFor[route()]]||[]).filter(row=>(state.filter==='all'||row.status===state.filter)&&(route()!=='texts'||row.locale===state.locale)&&(route()!=='concerts'||state.agendaView==='calendar'||state.agendaPeriod==='all'||((state.agendaPeriod==='history')===isPastConcert(row,day)))&&(!state.search||[row.title,row.detail,row.credit,row.city,row.venue,row.value].some(value=>plain(value).toLowerCase().includes(state.search.toLowerCase()))));}
function renderItems(){
 queueMicrotask(applySeoLocks);
 const current=route(),day=today(),rows=filtered(day);
 if(current==='concerts'){
  state.agendaMonth||=today().slice(0,7);
  $('#agenda-period').closest('label').hidden=state.agendaView!=='list';
  const toolbar=agendaToolbar(state.agendaView,state.agendaMonth);
  if(state.agendaView==='calendar'){
   $('#items').innerHTML=toolbar+calendarMarkup(state.agendaMonth,rows,{escapeHtml,today:day});return;
  }
  const sorted=[...rows].sort((a,b)=>{const ap=isPastConcert(a,day),bp=isPastConcert(b,day);return ap!==bp?Number(ap)-Number(bp):ap?b.date.localeCompare(a.date):a.date.localeCompare(b.date);});
  $('#items').innerHTML=toolbar+(!rows.length?'<div class="empty-state"><h2>No hay actuaciones con estos filtros.</h2><p>Cambia las fechas, la búsqueda o la visibilidad.</p></div>':`<div class="panel table-panel"><table class="content-table"><thead><tr><th>Fecha</th><th>Actuación</th><th>Lugar</th><th>Visibilidad</th><th></th></tr></thead><tbody>${sorted.map(row=>`<tr class="${isPastConcert(row,day)?'past':''}"><td><strong>${escapeHtml(new Intl.DateTimeFormat('es',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(row.date+'T12:00:00Z')))}</strong><small>${isPastConcert(row,day)?'Actuación pasada':'Próxima actuación'}</small></td><td><strong>${escapeHtml(row.title)}</strong><small>${escapeHtml(row.ensemble)}</small></td><td>${escapeHtml(row.venue)}<small>${escapeHtml(row.city)}</small></td><td>${concertBadge(concertVisibility(row,day))}</td><td><button class="text-link" data-edit="${escapeHtml(row.id)}">Editar ↗</button></td></tr>`).join('')}</tbody></table></div>`);return;
 }
 if(!rows.length){$('#items').innerHTML=`<div class="empty-state">${icon(current==='concerts'?'calendar':current==='texts'?'text':'photo')}<h2>${state.search?'No encontramos ese contenido.':'Un espacio para lo que viene.'}</h2><p>${state.search?'Prueba con otra palabra o cambia el filtro.':'Añade tu contenido y elige cuándo estará listo para compartir.'}</p></div>`;return;}
 if(current==='texts'){
  $('#items').innerHTML=`<div class="panel table-panel"><table class="content-table"><thead><tr><th>Contenido</th><th>Tu texto · ${language[state.locale]}</th><th></th></tr></thead><tbody>${rows.slice(0,80).map(row=>`<tr><td><strong>${escapeHtml(textName(row))}</strong><small>${language[row.locale]}</small></td><td class="text-cell"><span>${escapeHtml(plain(row.value))}</span></td><td><button class="text-link" data-edit="${escapeHtml(row.id)}">Editar ↗</button></td></tr>`).join('')}</tbody></table></div><p class="list-note">${rows.length} textos en ${language[state.locale]}.${rows.length>80?' Usa la búsqueda para encontrar un texto concreto.':''}</p>`;return;
 }
 $('#items').innerHTML=`<div class="media-grid">${rows.map(row=>`<article class="media-card"><button class="media-cover ${current==='albums'?'album':''}" data-edit="${escapeHtml(row.id)}" aria-label="Editar ${escapeHtml(row.title)}"><img src="${image(row)}" alt="${escapeHtml(row.title)}" loading="lazy">${badge(row.status)}${current==='videos'?'<span class="play-icon">▶</span>':''}</button><div class="media-meta"><h3>${escapeHtml(row.title)}</h3><p>${escapeHtml(row.credit||row.detail||({hero:'Imagen de inicio',story:'Biografía',press:'Prensa',spirituosi:'Ensemble Spirituosi'})[row.key]||current==='videos'&&(videoSourceType(row)==='upload'?'Vídeo subido':'Vídeo de YouTube')||'Nathalie Peña-Comas')}</p><div class="media-bottom"><button class="text-link" data-edit="${escapeHtml(row.id)}">Editar ${current==='gallery'?'fotografía':current==='videos'?'vídeo':current==='albums'?'álbum':'imagen'} ↗</button><div class="reorder">${!['sections','texts'].includes(current)?`<button data-move="${escapeHtml(row.id)}" data-direction="-1" aria-label="Mover antes">↑</button><button data-move="${escapeHtml(row.id)}" data-direction="1" aria-label="Mover después">↓</button>`:''}<button data-archive="${escapeHtml(row.id)}" aria-label="${row.status==='archived'?'Recuperar':'Archivar'} ${escapeHtml(row.title)}">${row.status==='archived'?'↶':'⋯'}</button></div></div></div></article>`).join('')}</div>`;
}
function textName(row){
 const known={storyP1:'La artista · Presentación',storyP2:'La artista · Trayectoria',contactTitle:'Contacto · Título',contactDesc:'Contacto · Presentación',storyTitle:'Biografía · Título',heroDesc:'Inicio · Presentación',heroSub:'Inicio · Subtítulo',privacy:'Privacidad',play:'Reproducir vídeos',announcement:'Anuncio principal',footerNote:'Pie de página'};
 if(row.key?.startsWith('translation:'))return known[row.key.slice(12)]||'Texto del sitio';
 const value=plain(row.value);return value.length>65?value.slice(0,65)+'…':value||'Texto de una sección';
}
function dashboard(){
 const visible=key=>(state.data[key]||[]).filter(row=>row.status!=='archived');
 const events=visible('concerts').filter(row=>row.status==='published'&&row.date>=today()).sort((a,b)=>a.date.localeCompare(b.date));
 const photos=visible('gallery');const next=events[0];
 const stats=[['Fotografías',photos.length,'momentos en tu galería','photo'],['Vídeos',visible('videos').length,'interpretaciones para compartir','video'],['Próximas actuaciones',events.length,'encuentros con tu público','calendar'],['Idiomas',Object.keys(language).length,'formas de conectar','text']];
 const date=next?new Date(next.date+'T12:00:00Z'):null;
 $('#main').innerHTML=`<header class="page-head"><div><span class="eyebrow">BIENVENIDA A TU STUDIO</span><h1>Tu espacio creativo.</h1><p>Todo lo que necesitas para cuidar tu universo artístico.</p></div>${actions(false)}</header>${editingLegend()}<section class="kpis" aria-label="Resumen del contenido">${stats.map(([label,value,description,glyph])=>`<article class="kpi"><div><label>${label}</label><strong>${value}</strong><small>${description}</small></div><span class="kpi-icon">${icon(glyph)}</span></article>`).join('')}</section><div class="dashboard-grid"><div><section class="panel artist-card"><div class="artist-copy"><span class="eyebrow">UNA VOZ, MUCHAS HISTORIAS</span><h2>El arte de crear.<br>El placer de compartir.</h2><p>Tu música, tus escenarios y los instantes que hacen única tu trayectoria.</p><a class="button primary" href="#home">Editar mi sitio <span>↗</span></a></div><div class="artist-photo"><img src="/artist.webp" alt="Nathalie Peña-Comas — retrato oficial"><small>NATHALIE PEÑA-COMAS</small></div></section><section class="panel recent-panel"><div class="panel-heading"><h2>Instantes de tu galería</h2><a href="#gallery">Ver todas ↗</a></div><div class="recent-grid">${photos.slice(0,3).map(row=>`<a class="recent-photo" href="#gallery"><img src="${image(row,480)}" alt="${escapeHtml(row.title)}"><span>${escapeHtml(row.title)}</span></a>`).join('')}</div></section></div><aside class="dashboard-side"><section class="panel"><div class="panel-heading"><h2>Tu próximo escenario</h2><span class="badge accent">AGENDA</span></div><div class="next-event">${next?`<div class="event-date"><div class="date-square"><strong>${date.getUTCDate()}</strong><span>${new Intl.DateTimeFormat('es',{month:'short',timeZone:'UTC'}).format(date)}</span></div><span class="eyebrow">${new Intl.DateTimeFormat('es',{weekday:'long',timeZone:'UTC'}).format(date)}</span></div><h3>${escapeHtml(next.title)}</h3><p>${escapeHtml(next.ensemble)}</p><div class="event-place">${icon('pin')}<span>${escapeHtml(next.venue)}<br>${escapeHtml(next.city)}</span></div>`:'<h3>Lo próximo está por escribir.</h3><p>Añade una actuación a tu agenda para tenerla siempre a mano.</p>'}<a href="#concerts" class="text-link">Ver mi agenda ↗</a></div></section><section class="panel arm-teaser"><span class="arm-symbol">${icon('people')}</span><h2>Las relaciones que te impulsan.</h2><p>Programadores, representantes y nuevas propuestas. Tu gestión artística, conectada con O7 Pulse.</p><a class="text-link" href="#arm">Entrar en mi ARM <span>↗</span></a></section></aside></div>${languagePages()}<section class="panel site-outline"><div class="panel-heading"><h2>Tu sitio, sección por sección</h2><span class="badge accent">ES → 10 IDIOMAS</span></div><div class="site-outline-grid">${state.site.sections.filter(section=>section.id!=='settings').map((section,index)=>`<a href="#${section.id}"><small>${String(index+1).padStart(2,'0')}</small>${escapeHtml(section.title)}<span>↗</span></a>`).join('')}</div></section>`;
}

function spanishValue(field){return state.data.site_texts.find(row=>row.key===field.key&&row.locale==='es')?.value??field.source;}
function previewUrl(locale,section){
 if(!Object.hasOwn(language,locale))return '';
 const page=section?.page||'home';
 if(!['home','privacy'].includes(page)){
  const url=new URL('/api/preview',location.origin);url.searchParams.set('page',`/${locale}/${page}`);url.searchParams.set('view','1');url.hash=section?.anchor||'';return url.href;
 }
 const url=new URL(state.config.publication?.enabled?state.config.publication.url:state.config.preview,location.origin);
 url.pathname=`/${locale}/${page==='privacy'?'privacy/':''}`;url.search='';url.hash=section?.anchor||'';
 return url.href;
}
function languagePages(section){
 const privatePage=section?.page&&!['home','privacy'].includes(section.page);
 return `<section class="panel language-pages" aria-label="Páginas del sitio en otros idiomas"><div class="language-intro"><span class="language-symbol">${icon('globe')}</span><div><span class="eyebrow">TU SITIO EN 11 IDIOMAS</span><h2>${section?'Versiones de esta página':'Tu sitio, sin fronteras'}</h2></div><p>${privatePage?'Vista previa de esta página.<br>Disponible desde tu sesión Studio.':'El original en español.<br>Diez maneras más de compartirlo.'}</p></div><nav aria-label="Ver páginas por idioma">${Object.entries(language).map(([locale,name])=>`<a href="${escapeHtml(previewUrl(locale,section))}" data-preview-locale="${locale}" target="_blank" rel="noopener noreferrer" class="language-page ${locale==='es'?'source-page':''}" lang="${locale}"><span>${locale==='zh-TW'?'ZH':locale.toUpperCase()}</span>${name}<small>${locale==='es'?'Original':'↗'}</small></a>`).join('')}</nav></section>`;
}
function sectionEditor(section,collapsed=false){
 const picture=section.image?state.data.site_images.find(row=>row.key===section.image):null;
 const input=field=>{const kind=guidanceFor({key:field.key});const value=state.drafts[field.key]??spanishValue(field),email=field.source.includes('@')&&!field.source.includes(' '),short=email||['Título','Antetítulo','Texto del enlace'].includes(field.label)&&value.length<160;return `<label class="copy-field" data-editing-kind="${kind}"><span>${email?'Correo electrónico':escapeHtml(field.label)} ${guidanceBadge(kind)}</span>${short?`<input type="${email?'email':'text'}" data-text-key="${escapeHtml(field.key)}" value="${escapeHtml(value)}" required>`:`<textarea data-text-key="${escapeHtml(field.key)}" rows="${value.length>250?5:value.length>85?3:2}">${escapeHtml(value)}</textarea>`}<small class="editing-field-help">${editingKinds[kind].help}</small></label>`;};
 const main=section.fields.filter(field=>!field.auxiliary),extra=section.fields.filter(field=>field.auxiliary);
 const body=`<div class="section-editor-layout ${picture?'with-photo':''}"><form class="section-copy" data-section-form="${section.id}"><div class="language-banner"><span class="source-language">ES</span><div><strong>Escribe en español.</strong><p>Al guardar, se actualizan automáticamente los otros 10 idiomas.</p></div><span class="badge ${state.config.translationReady?'published':'draft'}">${state.config.translationReady?'Traducción automática':'Traducción no configurada'}</span></div><div class="section-editor-toolbar"><p class="editable-hint">Verde: todos los textos, títulos y listas se editan haciendo clic. Azul: fotos y vídeos. El rojo se reserva a los ajustes SEO y a las secciones fijadas.</p><button type="button" class="button translate-button" data-action="translate-again" title="Guarda el español que ves y actualiza sus diez traducciones" ${state.config.translationReady?'':'disabled'}>Traducir a 10 idiomas ↗</button></div><div class="copy-fields">${main.map(input).join('')}</div>${extra.length?`<details class="auxiliary-fields"><summary>Etiquetas y controles · ${extra.length}</summary><div class="copy-fields">${extra.map(input).join('')}</div></details>`:''}<p class="form-error section-save-error" role="alert"></p><footer class="section-save"><p>${state.config.publication?.enabled?'Al guardar, el sitio se actualiza automáticamente. Espera la confirmación «Sitio publicado».':'Después de guardar, actualiza la vista previa para ver los cambios en el sitio.'}</p><button class="button primary" type="submit" ${section.fields.some(row=>Object.hasOwn(state.drafts,row.key))?'':'disabled'}>Guardar y traducir ↗</button></footer></form>${picture?`<aside class="section-photo-panel" data-editing-kind="media"><div class="section-photo-frame"><span class="photo-caption-tag">NATHALIE PEÑA-COMAS</span><img src="${image(picture,960)}" alt="${escapeHtml(section.title)} — imagen actual"></div><div class="section-photo-copy">${guidanceBadge('media')}<span class="eyebrow">IMAGEN DE LA SECCIÓN</span><h2>${escapeHtml(section.title)}</h2><button class="button" data-edit="${escapeHtml(picture.id)}" data-collection="site_images">Cambiar imagen ↗</button></div></aside>`:''}</div>`;
 return collapsed?`<details class="section-copy-panel panel" open><summary><span>${icon('text')} Textos de ${escapeHtml(section.title)}</span><small>${section.fields.length} textos editables · Español → 10 idiomas</small></summary>${body}</details>`:`<section class="panel section-copy-panel">${body}</section>`;
}
function translationReview(){
 return `<details class="panel translation-review"><summary>Ver las traducciones <span>10 idiomas · Solo lectura</span></summary><div class="translation-review-body"><div class="translation-review-tools"><label class="locale-label">Idioma <select id="review-locale">${Object.entries(language).filter(([locale])=>locale!=='es').map(([locale,title])=>`<option value="${locale}" ${state.reviewLocale===locale?'selected':''}>${title}</option>`).join('')}</select></label><a id="translation-page-link" class="text-link" target="_blank" rel="noopener noreferrer">Ver esta página ↗</a></div><div id="translation-preview"></div></div></details>`;
}
function renderSiteMarkup(markup){
 const main=$('#main'),editor=main.querySelector(':scope > .visual-editor'),parts=markup.split(visualEditorMarkup());
 if(visualUI&&editor&&parts.length===2){
  // Keep the connected iframe in place: moving it would reload its entire document.
  while(editor.previousSibling)editor.previousSibling.remove();
  while(editor.nextSibling)editor.nextSibling.remove();
  editor.insertAdjacentHTML('beforebegin',parts[0]);editor.insertAdjacentHTML('afterend',parts[1]);
 }else{visualUI?.destroy();visualUI=null;main.innerHTML=markup;}
}
function renderSiteSection(section){
 const preview=previewUrl('es',section);
 renderSiteMarkup(heading(section.title,'Haz clic en los textos y las fotografías para editarlos sobre el diseño real.',false)+editingLegend()+`<div class="section-location"><span>${icon('layout')} Mi sitio <span>/</span> ${escapeHtml(section.title)}</span><a class="text-link" href="${escapeHtml(preview)}" target="_blank" rel="noopener">Ver esta sección ↗</a></div>`+visualEditorMarkup()+seoUI.markup(section)+textTools(section));
 renderTranslationReview();mountSectionVisual(section);
}
function textTools(section){return `<details class="studio-text-fields" data-text-tools="${section.id}" ${textToolsOpen[section.id]?'open':''}><summary>Campos de texto, idiomas y traducciones</summary>${languagePages(section)}${sectionEditor(section,Boolean(section.collection))}${translationReview()}</details>`;}
document.addEventListener('toggle',event=>{
 if(event.target.matches('.studio-text-fields'))textToolsOpen[event.target.dataset.textTools]=event.target.open;
 if(event.target.matches('.translation-review')&&event.target.open)renderTranslationReview();
},true);
function visualRows(section){
 const rows=section.fields.map(field=>({label:field.label,rich:field.key.startsWith('translation:')&&/<(?:em|strong|br)\b/i.test(field.source),target:{key:field.key}}));
 for(const collection of section.collection?[section.collection]:section.id==='home'?['albums']:[])for(const row of state.data[collection]||[])for(const field of ['title','detail','credit','ensemble','venue','city'])if(typeof row[field]==='string')rows.push({label:`${row.title} · ${({title:'Título',detail:'Descripción',credit:'Crédito',ensemble:'Ensemble',venue:'Recinto',city:'Ciudad'})[field]}`,target:{collection,id:row.id,field}});
 return rows;
}
function visualPhotos(section){
 const photos=[];
 for(const collection of ['site_images',...(section.collection?[section.collection]:section.id==='home'?['albums']:[])])for(const row of state.data[collection]||[]){
  if(!imageId(row)||(collection==='site_images'&&row.key!==section.image))continue;
  photos.push({collection,id:row.id,label:row.title||section.title});
 }
 return photos;
}
function pageVisualRows(section){
 const sections=state.site.sections.filter(row=>row.page===section.page||['settings','contact'].includes(row.id));
 return [...new Map([section,...sections].flatMap(row=>visualRows(row).map(field=>({...field,section:row.title}))).map(row=>[targetKey(row.target),row])).values()];
}
function pageVisualDirty(section){
 return pageVisualRows(section).filter(row=>row.target.key?Object.hasOwn(state.drafts,row.target.key):Object.hasOwn(state.recordDrafts,targetKey(row.target))).length+visualPhotos(section).filter(row=>Object.hasOwn(state.photoDrafts,`${row.collection}:${row.id}`)).length;
}
function visualValue(target){
 if(target.key){const field=state.site.sections.flatMap(section=>section.fields).find(field=>field.key===target.key);return state.drafts[target.key]??spanishValue(field);}
 return state.recordDrafts[targetKey(target)]??findRow(target.collection,target.id)?.[target.field]??'';
}
function visualPhoto(row){return state.photoDrafts[`${row.collection}:${row.id}`]??imageId(findRow(row.collection,row.id));}
function visualDirty(section){return visualRows(section).filter(row=>row.target.key?Object.hasOwn(state.drafts,row.target.key):Object.hasOwn(state.recordDrafts,targetKey(row.target))).length+visualPhotos(section).filter(row=>Object.hasOwn(state.photoDrafts,`${row.collection}:${row.id}`)).length;}
function seoDraftContent(){
 let content=proposedContent(state.data||{},{texts:Object.entries(state.drafts).map(([key,value])=>({key,value,status:state.data?.site_texts.find(row=>row.key===key&&row.locale==='es')?.status||'published'}))});
 const records=new Map();
 for(const [key,value]of Object.entries(state.recordDrafts)){const [collection,id,field]=key.split(':'),recordKey=collection+':'+id;if(!records.has(recordKey))records.set(recordKey,{collection,id,data:{}});records.get(recordKey).data[field]=value;}
 for(const record of records.values())content=proposedContent(content,{record});return content;
}
function seoLocks(target){return state.site.sections.filter(section=>state.seoRules.some(rule=>rule.id===section.id&&rule.locked)&&(
 target.key?section.fields.some(field=>field.key===target.key):target.collection==='site_images'?section.image&&findRow('site_images',target.id)?.key===section.image:section.collection===target.collection||(section.id==='home'&&target.collection==='albums'&&sectionRecords(section,state.data||{}).some(row=>row.id===target.id))
));}
function guidanceFor(target){return seoLocks(target).length?'seo':'text';}
function applySeoLocks(){
 const section=state.site.sections.find(section=>section.id===route());if(!section)return;
 for(const input of document.querySelectorAll('[data-text-key]')){input.readOnly=false;if(seoLocks({key:input.dataset.textKey}).length){input.disabled=true;input.title='SEO · Sección fijada.';}}
 for(const input of document.querySelectorAll('#editor-fields [data-editing-kind="seo"] input,#editor-fields [data-editing-kind="seo"] textarea'))input.readOnly=false;
 const frozen=state.seoRules.some(rule=>rule.id===section.id&&rule.locked);
 if(frozen)for(const hint of document.querySelectorAll('.section-copy .editable-hint'))hint.textContent='Sección fijada en SEO. Desbloquéala para editar.';
 for(const button of document.querySelectorAll('[data-section-form] [type=submit], [data-action="translate-again"]'))if(frozen||(button.dataset.action==='translate-again'&&section.fields.some(field=>seoLocks({key:field.key}).length))){button.disabled=true;button.title='Desbloquea la sección correspondiente en SEO antes de modificarla.';}
 for(const button of document.querySelectorAll('[data-edit],[data-archive],[data-move]')){
  const collection=button.dataset.collection||collectionFor[route()],id=button.dataset.edit||button.dataset.archive||button.dataset.move;
  if(seoLocks({collection,id}).length){button.disabled=true;button.title='Contenido fijado en SEO.';}
 }
  if(frozen)for(const button of document.querySelectorAll('[data-action="new"],[data-action="upload"],[data-new-date],.section-photo-panel [data-edit]')){button.disabled=true;button.title='Sección fijada en SEO.';}
}
function changeVisualText(target,value){
 if(seoLocks(target).length)return;
 if(target.key){
  const field=state.site.sections.flatMap(section=>section.fields).find(field=>field.key===target.key);
  if(value===spanishValue(field))delete state.drafts[target.key];else state.drafts[target.key]=value;
  for(const input of document.querySelectorAll('[data-text-key]'))if(input.dataset.textKey===target.key)input.value=value;
  const form=$('[data-section-form]');if(form)form.querySelector('[type=submit]').disabled=!state.site.sections.find(s=>s.id===form.dataset.sectionForm).fields.some(field=>Object.hasOwn(state.drafts,field.key));
 }else{
  const key=targetKey(target);if(value===findRow(target.collection,target.id)?.[target.field])delete state.recordDrafts[key];else state.recordDrafts[key]=value;
 }
 seoUI.refresh();
}
function mountSectionVisual(section){
 const root=$('.visual-editor');if(!root)return;
 const options={section,rows:pageVisualRows(section),photos:visualPhotos(section),valueOf:visualValue,photoOf:visualPhoto,prefs:state.visualPrefs,dirtyCount:()=>pageVisualDirty(section),busy:()=>state.translating,guidanceFor,canEdit:target=>!seoLocks(target).length,
  onText:changeVisualText,onSave:()=>saveVisual(section),onPhoto:async(row,file)=>{
   if(!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type))throw Error('Selecciona una foto JPG, PNG, WebP o AVIF.');
   if(file.size>25*1024*1024)throw Error('El máximo es 25 MB por fotografía.');
   const result=await uploadFile(file);state.photoDrafts[`${row.collection}:${row.id}`]=result.id;
  },onEditVideo:row=>{openEditor(row.id,'videos');const select=$('#video-source-type');if(select){select.value='upload';select.dispatchEvent(new Event('change',{bubbles:true}));}}};
 if(visualUI)visualUI.update(options);else visualUI=mountVisualEditor(root,options);
 applySeoLocks();
}
async function saveVisual(section){
 if(state.translating)return;
 const texts=pageVisualRows(section).filter(row=>row.target.key&&Object.hasOwn(state.drafts,row.target.key)).map(row=>({key:row.target.key,value:state.drafts[row.target.key]}));
 const records=new Map();
 for(const row of pageVisualRows(section).filter(row=>!row.target.key&&Object.hasOwn(state.recordDrafts,targetKey(row.target)))){
  const {collection,id,field}=row.target,key=`${collection}:${id}`;
  if(!records.has(key))records.set(key,{collection,id,data:{}});records.get(key).data[field]=state.recordDrafts[targetKey(row.target)];
 }
 for(const row of visualPhotos(section)){
  const key=`${row.collection}:${row.id}`;if(!Object.hasOwn(state.photoDrafts,key))continue;
  if(!records.has(key))records.set(key,{collection:row.collection,id:row.id,data:{}});records.get(key).data.image=state.photoDrafts[key];
 }
 if(texts.some(row=>row.value.length>12000)||[...records.values()].some(row=>Object.values(row.data).some(value=>value.length>12000)))throw Error('Cada texto admite hasta 12 000 caracteres.');
 state.translating=true;
 try{
  if(texts.length){
   await api('/api/texts',{method:'POST',body:{texts}});
   for(const row of texts)if(state.drafts[row.key]===row.value)delete state.drafts[row.key];
  }
  for(const [key,{collection,id,data}]of records){
   await api(`/api/content/${collection}/${encodeURIComponent(id)}`,{method:'PATCH',body:data});
   for(const [field,value]of Object.entries(data))if(field==='image'){if(state.photoDrafts[key]===value)delete state.photoDrafts[key];}else{const draft=targetKey({collection,id,field});if(state.recordDrafts[draft]===value)delete state.recordDrafts[draft];}
  }
  await reload();toast(state.config.publication?.enabled?'Cambios guardados. Espera unos minutos y luego verifica.':'Cambios guardados. Actualiza la vista previa del sitio cuando todo esté listo.');
 }catch(error){
  // Keep the saved baseline current after a partial success, and retain every pending draft.
  try{acceptContent(await api('/api/content?locale=es'));}catch{}
  throw error;
 }finally{state.translating=false;visualUI?.refresh();}
}
function renderTranslationReview(){
 const target=$('#translation-preview');if(!target)return;
 const section=state.site.sections.find(row=>row.id===route());
 $('#translation-page-link').href=previewUrl(state.reviewLocale,section);
 $('#translation-page-link').textContent=`Ver página · ${language[state.reviewLocale]} ↗`;
 if(!loadedLocales.has(state.reviewLocale)){
  target.textContent='Cargando traducciones…';
  if(!target.closest('.translation-review').open)return;
  const locale=state.reviewLocale,generation=contentGeneration;
  if(!localeRequests.has(locale)){
   const request=api('/api/content?locale='+encodeURIComponent(locale)).then(result=>{
    if(generation!==contentGeneration||!state.data)return;
    state.data.site_texts=state.data.site_texts.filter(row=>row.locale!==locale).concat(result.content.site_texts.filter(row=>row.locale===locale));loadedLocales.add(locale);renderTranslationReview();
   }).catch(error=>{if(generation===contentGeneration&&state.reviewLocale===locale&&$('#translation-preview'))$('#translation-preview').textContent=error.message;}).finally(()=>{if(localeRequests.get(locale)===request)localeRequests.delete(locale);});
   localeRequests.set(locale,request);
  }
  return;
 }
 target.innerHTML=[...section.fields.filter(field=>!field.auxiliary),...section.fields.filter(field=>field.auxiliary)].map(field=>{const row=state.data.site_texts.find(row=>row.key===field.key&&row.locale===state.reviewLocale);return `<article class="translated-copy"><strong>${escapeHtml(field.label)}</strong><p>${escapeHtml(row?.value??'Se generará al guardar el original español.')}</p>${row?.auto_translated?'<span class="badge published">Traducido automáticamente</span>':''}</article>`;}).join('');
}
async function submitSection(form,force=false){
 if(state.translating||!form.reportValidity())return;
 const section=state.site.sections.find(row=>row.id===form.dataset.sectionForm),button=form.querySelector('[type=submit]'),translateButton=form.querySelector('[data-action="translate-again"]'),error=form.querySelector('.section-save-error');
 const texts=[...form.querySelectorAll('[data-text-key]')].map(input=>({key:input.dataset.textKey,value:input.value})).filter(row=>force||row.value!==spanishValue(section.fields.find(field=>field.key===row.key)));
 if(!texts.length)return;
 state.translating=true;form.setAttribute('aria-busy','true');for(const control of form.querySelectorAll('input,textarea,button'))control.disabled=true;
 button.textContent='Guardando y traduciendo…';translateButton.textContent='Traduciendo 10 idiomas…';error.textContent='';
 try{
  const result=await api('/api/sections/'+section.id,{method:'POST',body:{texts,...(force?{force:true}:{})}});
  for(const row of texts)if(state.drafts[row.key]===row.value)delete state.drafts[row.key];
  await reload();toast(`${result.changed} ${result.changed===1?'texto guardado':'textos guardados'} · 10 idiomas actualizados.`);
 }catch(problem){error.textContent=problem.message;}
 finally{
  state.translating=false;form.removeAttribute('aria-busy');for(const control of form.querySelectorAll('input,textarea,button'))control.disabled=false;
  button.disabled=!section.fields.some(row=>Object.hasOwn(state.drafts,row.key));button.textContent='Guardar y traducir ↗';translateButton.textContent='Traducir a 10 idiomas ↗';
 }
}
async function saveSection(event){event.preventDefault();await submitSection(event.target);}
window.addEventListener('beforeunload',event=>{if(mindmapDirty||Object.keys(state.drafts).length||Object.keys(state.recordDrafts).length||Object.keys(state.photoDrafts).length||state.translating||editorSaving||editorPhotoBusy||galleryPhotoBusy||seoUI.isDirty()||videoUploadUI.hasPending()){event.preventDefault();}});

function findRow(collection,id){return state.data[collection]?.find(row=>String(row.id)===String(id));}
function field(label,name,value,type='text',extra=''){const kind=guidanceFor({collection:state.editor.collection,id:state.editor.id,field:name});return `<label class="guided-field" data-editing-kind="${kind}">${label} ${guidanceBadge(kind)}<input name="${name}" type="${type}" value="${escapeHtml(value)}" ${extra}></label>`;}
function select(label,name,value,choices){return `<label>${label}<select name="${name}">${choices.map(([key,text])=>`<option value="${key}" ${key===value?'selected':''}>${text}</option>`).join('')}</select></label>`;}
function editorPhoto(){return `<div data-editing-kind="media" class="editor-photo ${state.editorImage?'':'empty'}" id="editor-photo">${guidanceBadge('media')}${state.editorImage?`<img src="/api/image/${encodeURIComponent(state.editorImage)}?w=960" alt="Vista previa de la imagen">`:''}<button type="button" class="button" data-action="editor-upload">${state.editorImage?'Subir otra fotografía':'Subir fotografía desde mi dispositivo'}</button><p class="media-upload-help">JPG, PNG, WebP o AVIF · Hasta 25 MB${state.editor?.collection==='videos'?' · Portada del vídeo':''}.</p></div>`;}
// Keep a failed edit separate from both the public record and the CMS draft list.
function concertRecoveryKey(collection,id){
 if(collection!=='concerts'||!id||!state.session?.email)return null;
 return 'studio:concert:'+encodeURIComponent(state.session.email)+':'+id;
}
function recoverConcert(key,row){
 if(!key)return;
 try{
  const raw=localStorage.getItem(key);
  const copy=JSON.parse(raw);
  if(!copy)return;
  const changed=Object.keys(copy.data).some(field=>(row[field]??'')!==(copy.original[field]??''));
  const warning=changed?' La ficha ha cambiado desde entonces. Revisa todos los campos antes de guardar.':'';
  if(!confirm('Hay cambios sin confirmar en este navegador.'+warning+' ¿Recuperarlos para revisarlos? Cancelar muestra la versión del Studio.'))return;
  for(const field of ['title','date','end_date','ensemble','venue','city','ticket_status','url','status']){
   if(Object.hasOwn(copy.data,field))row[field]=copy.data[field];
  }
  return raw;
 }catch{toast('No se pudo leer la copia local de la actuación.',true);}
}
function protectConcertEdit(key,original,data){
 const value=JSON.stringify({original:Object.fromEntries(Object.keys(data).map(field=>[field,original[field]])),data});
 try{
  const previous=localStorage.getItem(key);
  if(previous&&previous!==state.editor.recovered&&!confirm('Hay otra copia pendiente. ¿Reemplazarla con estos cambios y guardar?'))return {cancelled:true};
  localStorage.setItem(key,value);
  state.editor.recovered=value;
  return {saved:true,clear(){
   // A later edit in another tab must survive this response.
   try{if(localStorage.getItem(key)===value)localStorage.removeItem(key);}catch{}
  }};
 }catch{return {saved:false};}
}
function openEditor(id=null,explicitCollection=null,selectedDate=null){
 const collection=explicitCollection||collectionFor[route()],row=id?{...findRow(collection,id)}:{};
 if(seoLocks({collection,id}).length){toast('Este contenido está fijado en SEO. Desbloquea la sección para modificarlo.',true);return;}
 if(id)for(const field of ['title','detail','credit','ensemble','venue','city']){const key=targetKey({collection,id,field});if(Object.hasOwn(state.recordDrafts,key))row[field]=state.recordDrafts[key];}
 const recovered=recoverConcert(concertRecoveryKey(collection,id),row);
 state.editor={collection,id,recovered};state.editorImage=(id?state.photoDrafts[`${collection}:${id}`]:null)||imageId(row)||'';
 $('#editor-eyebrow').textContent=labels[collection];$('#editor-title').textContent=collection==='concerts'?(id?'Editar actuación':'Nueva actuación'):(id?'Cada detalle cuenta.':'Algo nuevo empieza aquí.');$('#editor-error').textContent='';
 let html='<p class="editor-help">Verde: todos los textos, títulos y listas se editan haciendo clic. Azul: fotos y vídeos. El rojo se reserva a los ajustes SEO y a las secciones fijadas.</p>';
 if(collection==='videos')html+=videoUploadUI.open(row);else videoUploadUI.reset();
 if(['gallery','albums','videos','site_images'].includes(collection))html+=editorPhoto();
 if(collection==='site_texts')html+=`<span class="badge accent">${language[row.locale]}</span><p class="editor-help">${escapeHtml(textName(row))}</p><label class="guided-field" data-editing-kind="${guidanceFor({key:row.key})}">Tu texto ${guidanceBadge(guidanceFor({key:row.key}))}<textarea name="value" rows="10">${escapeHtml(row.value)}</textarea></label>`;
 else{
  html+=field(collection==='gallery'?'Nombre de la fotografía':collection==='concerts'?'Nombre de la actuación':'Título','title',row.title||'','text','required');
  if(collection==='gallery')html+=field('Crédito fotográfico','credit',row.credit||'');
  if(collection==='albums')html+=field('Artistas y créditos','detail',row.detail||'')+field('Enlace para escuchar','url',row.url||'','url','required')+select('Repertorio','category',row.category||(['album-2','album-4'].includes(row.id)?'classical':'contemporary'),[['classical','Clásico'],['contemporary','Contemporáneo']]);
  if(collection==='videos')html+=field('Obra, escenario y créditos','detail',row.detail||'')+select('Colección','category',row.category||'opera',[['opera','Interpretaciones de ópera'],['film','Vídeos musicales']]);
  if(collection==='concerts')html+=dateFields(row.date||selectedDate||today())+field('Fecha de fin (opcional)','end_date',row.end_date||'','date')+
   '<p class="editor-help">Solo para conciertos de varios días. Se incluye todo el último día, hora de Ciudad de México.</p>'+field('Orquesta o ensemble','ensemble',row.ensemble||'')+field('Teatro o recinto','venue',row.venue||'')+field('Ciudad y país','city',row.city||'')+select('Entradas','ticket_status',row.ticket_status||'none',[['available','Información y entradas'],['soon','Próximamente'],['free','Entrada libre'],['none','Sin enlace']])+field('Enlace de información o reserva','url',row.url||'','url');
 }
 if(collection==='concerts'){
  html+=select('Visibilidad','status',row.status||'draft',[['draft','Borrador · Solo en tu Studio'],['published','Publicado · Según la fecha'],['archived','Retirado · No visible en el sitio']]);
  html+='<div class="agenda-status-preview" data-concert-visibility role="status"></div>';
 }else html+=select('Visibilidad','status',row.status||'draft',[['draft','Borrador · Solo en tu Studio'],['published',state.config.publication?.enabled?'Publicado · Visible en tu sitio':'Publicado · Incluir en la vista previa'],['archived','Archivado · Fuera del sitio']]);
 if(['gallery','albums','videos','concerts'].includes(collection))html+='<p class="editor-help">Escribe en español. Las traducciones se generan automáticamente al guardar; los nombres de artistas y obras se conservan.</p>';
 html+=state.config.publication?.enabled?'<p class="editor-help">Al guardar contenido publicado, el sitio se actualiza automáticamente. Espera la confirmación «Sitio publicado».</p>':'<p class="editor-help">Guarda tus cambios y actualiza la vista previa cuando todo esté listo.</p>';
 $('#editor-fields').innerHTML=html;if($('#editor-fields .guided-field[data-editing-kind=seo]'))$('#editor-fields').insertAdjacentHTML('afterbegin',seoAccessUI.banner('editor-seo-elevation'));$('#editor').showModal();applySeoLocks();if(collection==='videos')videoUploadUI.mounted();if(collection==='concerts')syncDateFields($('#editor-form'));
}
function youtubeId(value){const raw=value.trim();if(/^[A-Za-z\d_-]{11}$/.test(raw))return raw;try{const url=new URL(raw);if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(url.hostname)){const id=url.hostname==='youtu.be'?url.pathname.split('/')[1]:url.searchParams.get('v')||url.pathname.split('/').filter(Boolean).at(-1);if(/^[A-Za-z\d_-]{11}$/.test(id||''))return id;}}catch{}throw new Error('Revisa el enlace de YouTube.');}
async function saveEditor(event){
 event.preventDefault();if(editorSaving||editorPhotoBusy||videoUploadUI.isBusy())return;if(state.editor.collection==='concerts'){syncDateFields(event.currentTarget);if(!event.currentTarget.reportValidity())return;}const button=$('#editor-form button[type=submit]');editorSaving=true;button.disabled=true;button.textContent=state.editor.collection==='concerts'&&event.currentTarget.elements.status?.value==='draft'?'Guardando borrador…':'Guardando y traduciendo…';$('#editor-error').textContent='';
 let recovery;
 try{
  const {collection,id}=state.editor;const data=Object.fromEntries(new FormData(event.currentTarget));
  if(collection==='concerts'&&!data.end_date)data.end_date=null;
  if(['gallery','albums','videos','site_images'].includes(collection)){if(!state.editorImage)throw new Error('Selecciona una fotografía para este contenido.');data.image=state.editorImage;}
  if(collection==='videos'){Object.assign(data,videoUploadUI.data(event.currentTarget));if(data.source_type==='youtube')data.youtube_id=youtubeId(data.youtube_id);}
  for(const control of event.currentTarget.querySelectorAll('input,textarea,select,button'))control.disabled=true;
  const key=concertRecoveryKey(collection,id);
  if(key){
   const original=findRow(collection,id);
   if(original.status==='published'||state.editor.recovered)recovery=protectConcertEdit(key,original,data);
   if(recovery?.cancelled)return;
  }
  const saved=await api(`/api/content/${collection}${id?'/'+encodeURIComponent(id):''}`,{method:id?'PATCH':'POST',body:data});
  recovery?.clear?.();
  if(id)for(const [field,value]of Object.entries(data)){const key=targetKey({collection,id,field});if(state.recordDrafts[key]===value)delete state.recordDrafts[key];if(field==='image'&&state.photoDrafts[`${collection}:${id}`]===value)delete state.photoDrafts[`${collection}:${id}`];}
  if(collection==='concerts'){state.agendaMonth=data.date.slice(0,7);state.agendaPeriod='all';}
  $('#editor').close();
  try{await reload();}catch{toast('Datos guardados. Recarga el Studio antes de volver a editar.',true,true);return;}
  if(saved.translationFailed){toast('No se pudo traducir. Tu actuación se guardó como borrador privado. Ábrela y vuelve a publicar para reintentar.',true,true);return;}
  if(saved.translationDeferred){toast('Borrador privado guardado. Se traducirá al publicar.');return;}
  toast(state.config.publication?.enabled?(data.status==='draft'?'Borrador guardado. Solo visible en tu Studio.':'Cambios guardados. Espera unos minutos y luego verifica.'):(collection==='concerts'?'Actuación guardada. Pulsa «Actualizar vista previa» para actualizar la agenda de revisión.':'Cambios guardados. Tu contenido está en buenas manos.'));
 }catch(error){$('#editor-error').textContent=error.message+(recovery?.saved?' Hay una copia local. Abre esta actuación con la misma cuenta en este navegador para recuperarla y volver a guardar.':recovery?' No se pudo crear una copia local. No cierres esta ventana. Copia tus cambios antes de salir.':'');}finally{editorSaving=false;for(const control of $('#editor-form').querySelectorAll('input,textarea,select,button'))control.disabled=false;button.innerHTML='Guardar cambios <span>↗</span>';if($('#editor').open&&state.editor?.collection==='videos')videoUploadUI.mounted();}
}
async function uploadFile(file){return uploadPhoto(file,{onProgress:progress=>toast(`Subiendo fotografía… ${progress}%`,false,true)});}
async function uploadPhotos(files){
 if(galleryPhotoBusy){toast('Ya hay fotografías en proceso. Espera a que termine la carga.',true);return;}
 if(!files.length)return;if(files.length>30){toast('Selecciona hasta 30 fotografías por lote.',true);return;}
 // Validate the whole selection before sending any file, so a bad file cannot split a batch.
 try{for(const file of files)validatePhotoFile(file);}catch(error){toast(`${error.message} No se ha subido ninguna foto de esta selección.`,true);return;}
 galleryPhotoBusy=true;
 let done=0;
 try{for(const file of files){toast(`Añadiendo tus fotografías… ${done+1} de ${files.length}`,false,true);const image=await uploadFile(file);await api('/api/content/gallery',{method:'POST',body:{title:file.name.replace(/\.[^.]+$/,'').replace(/[_-]/g,' '),image:image.id,status:'draft',credit:''}});done++;}await reload();toast(`${done} ${done===1?'fotografía añadida':'fotografías añadidas'}. Revísalas antes de compartir.`);}
 catch(error){await reload().catch(()=>{});toast(`${done?done+' fotografías guardadas como borrador. ':''}${error.message} Vuelve a seleccionar solo las fotos que faltan.`,true);}
 finally{galleryPhotoBusy=false;}
}
async function move(id,direction){
 const collection=collectionFor[route()],rows=state.data[collection],index=rows.findIndex(row=>String(row.id)===id),target=index+direction;
 if(target<0||target>=rows.length)return;
 const ids=rows.map(row=>row.id);[ids[index],ids[target]]=[ids[target],ids[index]];
 await api('/api/reorder/'+collection,{method:'POST',body:{ids}});await reload();toast('El orden de tu colección se ha actualizado.');
}
function renderArm(){return armUI.render();}
document.addEventListener('click',async event=>{
 const button=event.target.closest('button');if(!button)return;
 try{
  if(button.dataset.agendaView){state.agendaView=button.dataset.agendaView;return renderItems();}
  if(button.dataset.agendaStep){state.agendaMonth=moveMonth(state.agendaMonth,Number(button.dataset.agendaStep));renderItems();return $('#items [data-agenda-step="'+button.dataset.agendaStep+'"]').focus();}
  if(button.hasAttribute('data-agenda-today')){state.agendaMonth=today().slice(0,7);return renderItems();}
  if(button.dataset.newDate)return openEditor(null,'concerts',button.dataset.newDate);
  if(button.dataset.edit)return openEditor(button.dataset.edit,button.dataset.collection);
  if(button.dataset.filter){state.filter=button.dataset.filter;return render();}
  if(button.dataset.move)return await move(button.dataset.move,Number(button.dataset.direction));
  if(button.dataset.archive){const collection=collectionFor[route()],row=findRow(collection,button.dataset.archive);await api(`/api/content/${collection}/${encodeURIComponent(row.id)}`,{method:'PATCH',body:{status:row.status==='archived'?'draft':'archived'}});await reload();toast(row.status==='archived'?'Contenido recuperado como borrador.':'Contenido archivado. Puedes recuperarlo cuando quieras.');return;}
  const action=button.dataset.action;
  if(action==='print-guide')return window.print();
  if(action==='new')return route()==='gallery'?$('#gallery-upload').click():openEditor();
  if(action==='upload')return $('#gallery-upload').click();
  if(action==='editor-upload')return $('#editor-upload').click();
  if(action==='translate-again')return submitSection(button.closest('[data-section-form]'),true);
  if(action==='publish'){button.disabled=true;try{await api('/api/publish',{method:'POST',body:{}});toast(state.config.publication?.enabled?'Espera unos minutos y luego verifica. Estamos publicando tus cambios.':'Actualización iniciada. La vista previa mostrará tus cambios cuando termine.');}finally{button.disabled=false;}}
 }catch(error){toast(error.message,true);}
});
document.addEventListener('input',event=>{
 if(event.target.dataset.datePart||event.target.name==='end_date')syncDateFields($('#editor-form'));
 if(event.target.id==='search'){state.search=event.target.value;renderItems();}
 if(event.target.dataset.textKey){const key=event.target.dataset.textKey,definition=state.site.sections.find(section=>section.id===route()),field=definition.fields.find(row=>row.key===key);if(event.target.value===spanishValue(field))delete state.drafts[key];else state.drafts[key]=event.target.value;event.target.closest('form').querySelector('[type=submit]').disabled=!definition.fields.some(row=>Object.hasOwn(state.drafts,row.key));visualUI?.refresh();seoUI.refresh();applySeoLocks();}
});
document.addEventListener('change',async event=>{
 if(event.target.dataset.datePart||event.target.name==='end_date'||(event.target.name==='status'&&event.target.form===$('#editor-form')&&state.editor?.collection==='concerts'))syncDateFields($('#editor-form'));
 if(['agenda-month','agenda-year'].includes(event.target.id)){
  const year=$('#agenda-year'),month=$('#agenda-month'),date=dateFromParts(1,month.value,year.value);
  if(!date){year.reportValidity();return;}state.agendaMonth=date.slice(0,7);const focus=event.target.id;renderItems();$('#'+focus).focus();
 }
 if(event.target.id==='review-locale'){state.reviewLocale=event.target.value;renderTranslationReview();}
 if(event.target.id==='agenda-period'){state.agendaPeriod=event.target.value;renderItems();}
 if(event.target.id==='locale'){state.locale=event.target.value;renderItems();}
 if(event.target.id==='gallery-upload'){await uploadPhotos([...event.target.files]);event.target.value='';}
 if(event.target.id==='editor-upload'){
  const file=event.target.files[0];event.target.value='';if(!file||editorSaving)return;
  editorPhotoController?.abort();const controller=new AbortController();editorPhotoController=controller;editorPhotoBusy=true;videoUploadUI.manualCoverSelected();$('#editor-form [type=submit]').disabled=true;
  try{toast('Preparando tu fotografía…',false,true);const result=await uploadPhoto(file,{signal:controller.signal,onProgress:progress=>toast(`Subiendo fotografía… ${progress}%`,false,true)});if(editorPhotoController!==controller||!$('#editor').open)return;state.editorImage=result.id;$('#editor-photo').outerHTML=editorPhoto();toast('Fotografía preparada. Guarda tus cambios para utilizarla.');}catch(error){if(error.name!=='AbortError')toast(error.message,true);}finally{if(editorPhotoController===controller){editorPhotoBusy=false;editorPhotoController=null;$('#editor-form [type=submit]').disabled=editorSaving||videoUploadUI.isBusy();}}
 }
});
document.addEventListener('dragover',event=>{if(event.target.closest('#dropzone')){event.preventDefault();$('#dropzone').classList.add('dragging');}});
document.addEventListener('dragleave',event=>{if(event.target.closest('#dropzone'))$('#dropzone').classList.remove('dragging');});
document.addEventListener('drop',event=>{if(event.target.closest('#dropzone')){event.preventDefault();$('#dropzone').classList.remove('dragging');uploadPhotos([...event.dataTransfer.files]);}});
$('#editor-form').addEventListener('submit',saveEditor);
$('#close-editor').onclick=$('#cancel-editor').onclick=()=>$('#editor').close();
$('#editor').addEventListener('close',()=>{editorPhotoController?.abort();editorPhotoController=null;editorPhotoBusy=false;videoUploadUI.reset();});
$('#editor').addEventListener('cancel',event=>{if(editorSaving)event.preventDefault();});
function hideLoginPassword(){const input=$('#login-password'),button=$('#login-password-toggle');input.type='password';button.textContent='Mostrar';button.setAttribute('aria-pressed','false');}
$('#login-password-toggle').onclick=()=>{const input=$('#login-password'),button=$('#login-password-toggle'),visible=input.type==='password';input.type=visible?'text':'password';button.textContent=visible?'Ocultar':'Mostrar';button.setAttribute('aria-pressed',String(visible));};
$('#login-form').addEventListener('submit',async event=>{
 event.preventDefault();const form=event.currentTarget,button=form.querySelector('button[type=submit]');button.disabled=true;$('#login-error').textContent='';
 hideLoginPassword();
 try{await api('/api/login',{method:'POST',body:Object.fromEntries(new FormData(form))});form.reset();await startSession();}catch(error){$('#login-error').textContent=error.message;}finally{button.disabled=false;}
});
document.addEventListener('submit',event=>{if(event.target.matches('[data-section-form]'))return saveSection(event);});
$('#logout').onclick=async()=>{await api('/api/logout',{method:'POST',body:{}});showLogin();};
$('#mobile-menu').onclick=()=>{const open=$('#sidebar').classList.toggle('open');$('#nav-backdrop').hidden=!open;$('#mobile-menu').setAttribute('aria-expanded',String(open));};
$('#close-nav').onclick=$('#nav-backdrop').onclick=closeNav;
$('#sidebar').addEventListener('click',event=>{if(event.target.closest('a, #logout'))closeNav();});
window.addEventListener('keydown',event=>{if(event.key==='Escape')closeNav();});
window.addEventListener('hashchange',()=>{if(mindmapDirty&&!confirm('¿Salir sin guardar el mapa?')){history.replaceState(null,'','#mindmap');return;}mindmapDirty=false;state.filter='all';state.search='';render();});
async function startSession(){
 state.session=await api('/api/session');$('#login-view').hidden=true;$('#studio-view').hidden=false;
 $('#account-name').textContent=state.session.name||state.session.email?.split('@')[0]||'Mi cuenta';
 $('#today').textContent=new Intl.DateTimeFormat('es',{weekday:'long',day:'numeric',month:'long',timeZone:'America/Mexico_City'}).format(new Date());
 state.site=await api('/api/site-map');nav=[['overview','Resumen','home'],...state.site.sections.map(section=>[section.id,section.title,section.icon]),['seo','SEO · Secciones','search'],['arm','Relaciones · ARM','people'],['social','O7 Pulse Social','globe'],['analytics','Analytics & Reporting','layout'],['subscription','Mi suscripción','briefcase'],['guide','Guía de uso','text'],...(state.session.history?.available?[['history','Historial de cambios','clock']]:[]),...(state.session.account?.available?[['account','Mi cuenta','people']]:[])];
 $('#sidebar-preview').href=state.config.publication?.enabled?state.config.publication.url:state.config.preview;
 if(state.config.publication?.enabled)$('#publication-mode').textContent='Actualización automática del sitio';
 if(state.config.includedUntil){const date=new Date(state.config.includedUntil);if(Number.isFinite(date.getTime()))$('#workspace-plan').textContent='Hosting incluido hasta el '+new Intl.DateTimeFormat('es',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Mexico_City'}).format(date)+' · Renovación por configurar';}
 await reload();seoAccessUI.schedule();publicationUI.start();
}
async function init(){try{state.config=await api('/api/config');$('#login-mode-label').hidden=!state.config.armReady;await startSession();}catch(error){showLogin(error.status===401?'':error.message);}}
const publicationUI=createPublicationUI({api,root:$('#publication-status'),enabled:()=>Boolean(state.config.publication?.enabled)&&state.session?.mode!=='arm'});
const historyUI=createHistoryUI({api,root:()=>$('#main'),current:()=>Boolean(state.session)&&route()==='history'});
const accountUI=createAccountUI({api,current:()=>Boolean(state.session)&&route()==='account',onChanged:()=>{showLogin();toast('Tu contraseña se ha actualizado. Entra con tu nueva contraseña personal.');}});
const armUI=createArmUI({api,session:()=>state.session,config:()=>state.config,isCurrent:()=>Boolean(state.session)&&route()==='arm',toast,onConnect:async()=>{state.session=await api('/api/session');}});
const socialUI=createSocialUI({api,content:()=>state.data,isCurrent:()=>Boolean(state.session)&&route()==='social',toast});
const reportingUI=createReportingUI({api,session:()=>state.session||{},config:()=>state.config,isCurrent:key=>Boolean(state.session)&&route()===key,toast});
const seoUI=createSeoUI({accessMarkup:()=>seoAccessUI.banner(),api,canEdit:()=>seoAccessUI.unlocked(),sections:()=>state.site.sections,rules:()=>state.seoRules,content:seoDraftContent,hasContentDrafts:section=>visualDirty(section)>0,onSaved:rule=>{state.seoRules=[...state.seoRules.filter(row=>row.id!==rule.id),rule];render();},toast});
const seoAccessUI=createSeoAccessUI({api,status:()=>state.session?.seoAccess,onChange:value=>{if(state.session){state.session.seoAccess=value;render();applySeoLocks();const editorBanner=$('#editor-seo-elevation');if(editorBanner)editorBanner.outerHTML=seoAccessUI.banner('editor-seo-elevation');}},toast});
const guideTour=createGuideTour({navigate:id=>{if(route()===id)render();else location.hash=id;},account:()=>state.session?.email||state.session?.name,onProgress:()=>{if(route()==='guide')render();}});
const videoUploadUI=createVideoUploadUI({getImage:()=>state.editorImage,onPoster:id=>{state.editorImage=id;$('#editor-photo').outerHTML=editorPhoto();},isSaving:()=>editorSaving||editorPhotoBusy});
init();
