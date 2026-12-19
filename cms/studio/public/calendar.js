// Local date-only calendar. No feeds, external calendars or automatic imports.
export const months=Array.from({length:12},(_,index)=>new Intl.DateTimeFormat('es',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2026,index,1))));
const weekdays=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
// Both the public schedule and Studio use the same civil day, independent of
// the viewer's time zone. A date-only end includes that entire day.
const calendarClock=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function clockParts(now){
 return Object.fromEntries(calendarClock.formatToParts(now).map(({type,value})=>[type,value]));
}
export function calendarDay(now=new Date()){
 const {year,month,day}=clockParts(now);
 return `${year}-${month}-${day}`;
}
export function isPastConcert(event,today=calendarDay()){
 return (event.end_date||event.date)<today;
}
export function watchCalendarDay(onChange){
 let lastDay=calendarDay(),timer;
 function check(){
  clearTimeout(timer);
  const now=new Date(),today=calendarDay(now);
  const {hour,minute,second}=clockParts(now);
  const secondsLeft=86400-Number(hour)*3600-Number(minute)*60-Number(second);
  timer=setTimeout(check,secondsLeft*1000-now.getMilliseconds()+50);
  if(today!==lastDay){lastDay=today;onChange(today);}
 }
 check();
 window.addEventListener('pageshow',check);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
}
export function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))return false;
 const date=new Date(value+'T12:00:00Z');
 return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function dateFromParts(day,month,year){
 if(![day,month,year].every(value=>/^\d+$/.test(String(value))))return '';
 const iso=`${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
 return validDate(iso)?iso:'';
}
export function moveMonth(month,offset){
 const date=new Date(month+'-01T12:00:00Z');date.setUTCMonth(date.getUTCMonth()+offset);
 const value=date.toISOString().slice(0,7);return /^\d{4}-\d{2}$/.test(value)&&!value.startsWith('0000')?value:month;
}
export function monthDays(month){
 const first=new Date(month+'-01T12:00:00Z'),start=new Date(first);
 start.setUTCDate(1-(first.getUTCDay()+6)%7);
 return Array.from({length:42},(_,index)=>{
  const date=new Date(start);date.setUTCDate(start.getUTCDate()+index);
  return date.toISOString().slice(0,10);
 });
}
export const longDate=iso=>new Intl.DateTimeFormat('es',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(iso+'T12:00:00Z'));
export function agendaToolbar(view,month){
 const [year,selectedMonth]=month.split('-');
 return `<div class="agenda-toolbar"><div class="tabs" role="group" aria-label="Vista de la agenda"><button type="button" class="tab ${view==='calendar'?'active':''}" data-agenda-view="calendar" aria-pressed="${view==='calendar'}">Calendario</button><button type="button" class="tab ${view==='list'?'active':''}" data-agenda-view="list" aria-pressed="${view==='list'}">Lista</button></div>${view==='calendar'?`<div class="agenda-month-controls"><button type="button" class="agenda-step" data-agenda-step="-1" aria-label="Mes anterior">‹</button><label>Mes<select id="agenda-month">${months.map((name,index)=>`<option value="${String(index+1).padStart(2,'0')}" ${Number(selectedMonth)===index+1?'selected':''}>${name}</option>`).join('')}</select></label><label>Año<input id="agenda-year" type="number" min="1" max="9999" step="1" value="${year}" required></label><button type="button" class="agenda-step" data-agenda-step="1" aria-label="Mes siguiente">›</button><button type="button" class="button quiet" data-agenda-today>Hoy</button></div>`:''}</div>`;
}
// "archived" in Directus removes a record from the site. The public archive
// consists of published concerts whose last day has passed.
const visibility={
 agenda:{label:'Publicado',short:'Agenda',detail:'Visible en la agenda'},
 archive:{label:'Archivado',short:'Archivo',detail:'Solo en el archivo público'},
 hidden:{label:'Retirado',short:'Oculto',detail:'No visible en el sitio'},
 draft:{label:'Borrador',short:'Borr.',detail:'Solo en tu Studio'},
};
export function concertVisibility(row,day=calendarDay()){
 if(row.status==='archived')return 'hidden';
 if(row.status!=='published')return 'draft';
 return isPastConcert(row,day)?'archive':'agenda';
}
export function concertBadge(key){
 const {label,short,detail}=visibility[key];
 return `<span class="agenda-visibility" data-visibility="${key}"><span class="agenda-label">${label}</span><span class="agenda-short" aria-hidden="true">${short}</span><span class="agenda-detail">${detail}</span></span>`;
}
function eventButton(row,day,escapeHtml){
 const key=concertVisibility(row,day),{label,detail}=visibility[key];
 const description=`${label} · ${detail}`;
 return `<button type="button" class="agenda-event" data-visibility="${key}" data-edit="${escapeHtml(row.id)}" title="${description}" aria-label="Editar ${escapeHtml(row.title)} · ${longDate(row.date)} · ${description}"><strong>${escapeHtml(row.title)}</strong><small>${escapeHtml(row.city||row.venue)}</small>${concertBadge(key)}</button>`;
}
export function calendarMarkup(month,rows,{escapeHtml,today}){
 const days=monthDays(month),title=new Intl.DateTimeFormat('es',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T12:00:00Z'));
 return `<section class="agenda-calendar" aria-labelledby="agenda-month-title"><header class="agenda-calendar-heading"><div><span class="eyebrow">TU AGENDA, A TU RITMO</span><h2 id="agenda-month-title" aria-live="polite">${title}</h2></div><p>Al terminar el último día, cada concierto publicado pasa automáticamente de la agenda al <strong>Archivo de actuaciones</strong>. Si lo retiras, deja de verse en todo el sitio.</p></header><table class="agenda-month-grid"><caption class="agenda-sr-only">Calendario de ${title}. Selecciona un día para añadir o una actuación para editar.</caption><thead><tr>${weekdays.map(name=>`<th scope="col"><abbr title="${name}">${name.slice(0,3)}</abbr></th>`).join('')}</tr></thead><tbody>${Array.from({length:6},(_,week)=>`<tr>${days.slice(week*7,week*7+7).map(date=>{
  if(!validDate(date))return '<td></td>';
  const events=rows.filter(row=>row.date===date),outside=!date.startsWith(month);
  return `<td class="agenda-day ${outside?'outside':''} ${date===today?'is-today':''}" data-calendar-date="${date}"><button type="button" class="agenda-day-add" data-new-date="${date}" aria-label="Añadir actuación el ${longDate(date)}" ${date===today?'aria-current="date"':''}><span>${Number(date.slice(-2))}</span><span aria-hidden="true">＋</span></button><div class="agenda-day-events">${events.map(row=>eventButton(row,today,escapeHtml)).join('')}</div></td>`;
 }).join('')}</tr>`).join('')}</tbody></table><p class="agenda-calendar-note">Haz clic en un día para añadir un concierto o en su ficha para editarlo, incluso si ya terminó.</p></section>`;
}
export function dateFields(value=''){
 const [year='',month='',day='']=value.split('-');
 return `<fieldset class="agenda-date-fields"><legend>Fecha de la actuación</legend><input type="hidden" name="date" value="${validDate(value)?value:''}"><div><label>Día<input id="event-day" data-date-part="day" type="number" min="1" max="31" step="1" inputmode="numeric" value="${Number(day)||''}" required></label><label>Mes<select id="event-month" data-date-part="month" required><option value="">Selecciona un mes</option>${months.map((name,index)=>`<option value="${index+1}" ${Number(month)===index+1?'selected':''}>${name}</option>`).join('')}</select></label><label>Año<input id="event-year" data-date-part="year" type="number" min="1" max="9999" step="1" inputmode="numeric" value="${Number(year)||''}" required></label></div><output data-date-description aria-live="polite">${validDate(value)?longDate(value):'Escribe el día, el mes y el año.'}</output></fieldset>`;
}
export function syncDateFields(form){
 const day=form.querySelector('[data-date-part=day]'),month=form.querySelector('[data-date-part=month]'),year=form.querySelector('[data-date-part=year]');
 if(!day||!month||!year)return;
 const iso=dateFromParts(day.value,month.value,year.value),complete=day.value&&month.value&&year.value;
 day.setCustomValidity(complete&&!iso?'Esta fecha no existe. Revisa el día, el mes y el año.':'');
 form.querySelector('[name=date]').value=iso;
 const end=form.querySelector('[name=end_date]');
 end.min=iso;
 end.setCustomValidity(iso&&end.value&&end.value<iso?'La fecha de fin no puede ser anterior a la actuación.':'');
 const preview=form.querySelector('[data-concert-visibility]');
 if(preview){
  const valid=iso&&(!end.value||(validDate(end.value)&&end.value>=iso));
  const status=form.elements.namedItem('status'),dates={date:iso,end_date:end.value},today=calendarDay();
  const destination=isPastConcert(dates,today)?'archive':'agenda';
  status.querySelector('[value=published]').textContent=valid?'Publicado · '+visibility[destination].detail:'Publicado · Según la fecha';
  const key=concertVisibility({...dates,status:status.value},today);
  const help={
   agenda:'Al terminar el último día, pasará automáticamente al archivo público.',
   archive:'Ya no aparece en la agenda. El público puede consultarlo en «Archivo de actuaciones».',
   hidden:'No aparecerá ni en la agenda ni en el archivo público. Puedes volver a publicarlo.',
   draft:'El público no podrá verlo. Puedes seguir editándolo aquí.',
  };
  preview.innerHTML=valid?concertBadge(key)+`<span>${help[key]}</span>`:'Revisa las fechas para ver dónde aparecerá el concierto.';
 }
 form.querySelector('[data-date-description]').textContent=iso?longDate(iso):complete?'Esta fecha no existe. Revisa el día, el mes y el año.':'Escribe el día, el mes y el año.';
}
