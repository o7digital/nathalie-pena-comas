export {};
type Message = { role:'user'|'assistant'|'operator'; content:string; id?:string };
type Session = { visitorId:string; consent:boolean; open:boolean; messages:Message[] };
const root=document.querySelector<HTMLElement>('[data-olivia]');
if(root){
 const api='/api/nath-ai';
 const clientCode='nathalie';
 const key='npc-olivia-v2';
 const lang=root.dataset.language!;
 const dialog=root.querySelector<HTMLDialogElement>('#olivia-dialog')!;
 const log=root.querySelector<HTMLElement>('[data-olivia-messages]')!;
 const form=root.querySelector<HTMLFormElement>('[data-olivia-form]')!;
 const input=form.querySelector<HTMLTextAreaElement>('textarea')!;
 const consent=root.querySelector<HTMLInputElement>('[data-olivia-consent]')!;
 const submit=form.querySelector<HTMLButtonElement>('[type=submit]')!;
 const status=root.querySelector<HTMLElement>('[data-olivia-status]')!;
 const reset=root.querySelector<HTMLButtonElement>('[data-olivia-reset]')!;
 const contactPanel=root.querySelector<HTMLElement>('[data-olivia-contact-panel]')!;
 const contactForm=contactPanel.querySelector<HTMLFormElement>('[data-contact-form]')!;
 const contactMessage=contactForm.querySelector<HTMLTextAreaElement>('[name=message]')!;
 const contactSubject=contactForm.querySelector<HTMLInputElement>('[name=subject]')!;
 const contactOpen=root.querySelector<HTMLButtonElement>('[data-olivia-contact-open]')!;
 const chatParts=[log,form,status,reset.parentElement!,contactOpen];
 let lastContactPrefill='';
 let identity='',busy=false;
 const typing=root.querySelector<HTMLElement>('[data-olivia-typing]')!;
 function presence(state:'online'|'offline'|'checking'){
  root!.querySelectorAll<HTMLElement>('[data-presence]').forEach(el=>{el.dataset.presence=state;});
  root!.querySelectorAll<HTMLElement>('[data-presence-label]').forEach(el=>{el.textContent=root!.dataset[state]??'';});
 }
 async function checkPresence(){
  if(document.hidden)return;
  try{
   const response=await fetch(api+'/health',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(55000)});
   const data=await response.json();
   presence(response.ok&&data.available===true&&data.version==='3.6.0'?'online':'offline');
  }catch{presence('offline');}
 }
 void checkPresence();
 const presenceTimer=window.setInterval(checkPresence,60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkPresence();});
 window.addEventListener('online',checkPresence);
 window.addEventListener('offline',()=>presence('offline'));
 window.addEventListener('pagehide',()=>clearInterval(presenceTimer));
 let session:Session={visitorId:crypto.randomUUID(),consent:false,open:false,messages:[]};
 try{
  const saved=JSON.parse(sessionStorage.getItem(key)??'null');
  if(saved && typeof saved.visitorId==='string' && Array.isArray(saved.messages)){
   session={visitorId:saved.visitorId,consent:saved.consent===true,open:saved.open===true,messages:saved.messages.filter((m:Message)=>['user','assistant','operator'].includes(m.role)&&typeof m.content==='string').slice(-24)};
  }
 }catch{/* Keep chat usable when browser storage is blocked. */}
 consent.checked=session.consent;
 function save(){try{sessionStorage.setItem(key,JSON.stringify(session));}catch{}}
 function bubble(message:Message){
  const p=document.createElement('p');p.className='olivia-message';p.dataset.role=message.role;p.dir='auto';
  // Render model output as text, with ordinary HTTP(S) links only.
  const pattern=/https?:\/\/[^\s<>"\]\)]+/g;
  let end=0;
  for(const match of message.content.matchAll(pattern)){
   p.append(document.createTextNode(message.content.slice(end,match.index)));
   const a=document.createElement('a');a.href=match[0];a.textContent=match[0];a.target='_blank';a.rel='noopener noreferrer';p.append(a);end=match.index!+match[0].length;
  }
  p.append(document.createTextNode(message.content.slice(end)));log.append(p);
 }
 function render(){log.replaceChildren();bubble({role:'assistant',content:root!.dataset.greeting!});session.messages.forEach(bubble);log.scrollTop=log.scrollHeight;}
 function open(){session.open=true;save();dialog.showModal();}
 function close(){dialog.close();}
 root.querySelector('[data-olivia-open]')?.addEventListener('click',open);
 root.querySelector('[data-olivia-close]')?.addEventListener('click',close);
 function showContact(){
  if(!contactSubject.value)contactSubject.value=contactPanel.dataset.subject!;
  if(!contactMessage.value||contactMessage.value===lastContactPrefill){
   lastContactPrefill=session.messages.slice(-12).map(message=>`${message.role==='assistant'?'Nath AI':message.role==='operator'?contactPanel.dataset.team:contactPanel.dataset.visitor}: ${message.content}`).join('\n\n').slice(0,12000);
   contactMessage.value=lastContactPrefill;
  }
  chatParts.forEach(part=>part.hidden=true);typing.hidden=true;contactPanel.hidden=false;
  contactForm.querySelector<HTMLInputElement>('[name=name]')!.focus();
 }
 contactOpen.addEventListener('click',showContact);
 root.querySelector('[data-olivia-contact-back]')?.addEventListener('click',()=>{
  contactPanel.hidden=true;chatParts.forEach(part=>part.hidden=false);typing.hidden=!busy;input.focus();
 });
 log.addEventListener('click',event=>{
  const link=(event.target as Element).closest('a');if(!link)return;
  const target=new URL(link.href);
  if(target.origin===location.origin&&['#contact','#contact-form'].includes(target.hash)){event.preventDefault();showContact();}
 });
 dialog.addEventListener('close',()=>{session.open=false;save();});
 dialog.addEventListener('click',event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)close();}});
 reset.addEventListener('click',()=>{if(busy)return;session={visitorId:crypto.randomUUID(),consent:false,open:true,messages:[]};consent.checked=false;status.textContent='';save();render();input.focus();});
 consent.addEventListener('change',()=>{session.consent=consent.checked;save();});
 async function request(path:string,method='GET',body?:unknown){
  const response=await fetch(api+path,{method,headers:{'Content-Type':'application/json',...(identity?{'X-Olivia-Widget-Identity':identity}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(60000),cache:'no-store',credentials:'same-origin'});
  const data=await response.json();if(!response.ok)throw new Error('Olivia request failed');return data;
 }
 async function identify(){
  const data=await request('/identity');
  if(data.clientCode!==clientCode||data.version!=='3.6.0'||typeof data.identity!=='string')throw new Error('Unregistered site');
  identity=data.identity;
 }
 async function sync(){
  if(!dialog.open||!contactPanel.hidden||busy||!session.consent||!session.messages.length||document.hidden)return;
  try{
   if(!identity)await identify();
   const data=await request('/conversations?'+new URLSearchParams({clientCode,visitorId:session.visitorId}));
   if(data.status==='manual')status.textContent=root!.dataset.manual!;
   else if(status.textContent===root!.dataset.manual)status.textContent='';
   for(const message of data.messages??[]){
    if(message.role==='operator'&&typeof message.id==='string'&&!session.messages.some(m=>m.id===message.id)){
     session.messages.push({role:'operator',content:String(message.content),id:message.id});save();render();
    }
   }
  }catch{/* A storage outage does not replace an existing conversation. */}
 }
 const timer=window.setInterval(sync,8000);
 window.addEventListener('pagehide',()=>clearInterval(timer));
 input.addEventListener('keydown',event=>{
  // Let Enter confirm an IME candidate before treating it as a send command.
  if(event.key!=='Enter'||event.shiftKey||event.isComposing||event.keyCode===229)return;
  event.preventDefault();
  if(event.repeat||busy)return;
  form.requestSubmit(submit);
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();const message=input.value.trim();if(!message||busy||!consent.checked)return;
  busy=true;typing.hidden=false;submit.disabled=true;reset.disabled=true;status.textContent=root!.dataset.thinking!;
  session.consent=true;
  const history=session.messages.filter(m=>m.role!=='operator').map(({role,content})=>({role,content})).slice(-12);
  session.messages.push({role:'user',content:message});input.value='';save();render();
  const pageContent=document.querySelector('main')?.textContent?.replace(/\s+/g,' ').slice(0,5000)??'';
  const metadata={language:lang,pageUrl:location.href,pageTitle:document.title,pageContent,dataConsent:true,dataConsentAt:new Date().toISOString(),consentVersion:'nath-ai-v36-2026-11-14'};
  const common={clientCode,visitorId:session.visitorId,language:lang,source:'website',metadata};
  try{
   await identify();
   const stored=await request('/conversations','POST',{...common,content:message}).catch(()=>null);
   if(stored?.conversation?.status==='manual'){status.textContent=root!.dataset.manual!;return;}
   const data=await request('/chat','POST',{...common,message,history});
   if(data.clientCode!==clientCode||data.version!=='3.6.0'||data.language!==lang||typeof data.reply!=='string'||!data.model)throw new Error('Nath AI unavailable');
   presence('online');
   session.messages.push({role:'assistant',content:data.reply});session.messages=session.messages.slice(-24);save();render();status.textContent='';
   await request('/conversations','PATCH',{...common,content:data.reply,model:data.model}).catch(()=>null);
  }catch{presence('offline');session.messages.pop();save();render();status.textContent=root!.dataset.error!;if(!input.value)input.value=message;}
  finally{busy=false;typing.hidden=true;submit.disabled=false;reset.disabled=false;input.focus();}
 });
 render();if(session.open)open();
}
