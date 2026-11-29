export {};
for(const form of document.querySelectorAll<HTMLFormElement>('[data-contact-form]')){
 const button=form.querySelector<HTMLButtonElement>('[type=submit]')!;
 const label=button.querySelector('span')!;
 const fields=form.querySelector('fieldset')!;
 const status=form.querySelector<HTMLElement>('[data-contact-status]')!;
 const idleLabel=label.textContent;
 let busy=false;
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||!form.reportValidity())return;
  const data=new FormData(form);
  data.set('page',location.origin+location.pathname);
  busy=true;button.disabled=true;fields.disabled=true;form.setAttribute('aria-busy','true');
  status.textContent='';delete status.dataset.state;label.textContent=form.dataset.sending!;
  try{
   const response=await fetch(form.action,{method:'POST',body:data,headers:{Accept:'application/json'},credentials:'omit',signal:AbortSignal.timeout(30000)});
   const result=await response.json().catch(()=>null);
   if(!response.ok||result?.ok!==true)throw Error('Delivery not confirmed');
   form.reset();status.dataset.state='success';status.textContent=form.dataset.success!;
   form.dispatchEvent(new CustomEvent('contact:sent',{bubbles:true}));
  }catch{
   status.dataset.state='error';status.textContent=form.dataset.error!;
  }finally{
   busy=false;button.disabled=false;fields.disabled=false;label.textContent=idleLabel;form.removeAttribute('aria-busy');
   status.focus({preventScroll:true});
  }
 });
}
