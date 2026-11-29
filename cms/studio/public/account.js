const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function createAccountUI({api,current,onChanged}){
 let requestAgain=false;
 async function show(){
  const main=document.querySelector('#main');main.innerHTML='<div class="loading-state"><span class="loader"></span><p>Abriendo tu cuenta…</p></div>';
  try{
   const status=await api('/api/account');if(!current())return;
   main.innerHTML=`<header class="page-head"><div><span class="eyebrow">TU ESPACIO PRIVADO</span><h1>Mi cuenta</h1><p>Elige tu contraseña personal y confirma el cambio desde tu correo.</p></div></header><section class="panel account-security"><h2>Contraseña y verificación por correo</h2><p>Usuario: <strong>nathalie</strong></p><p>Correo de verificación: <strong>${esc(status.email||'No disponible')}</strong></p>${!status.available?'<p>Esta función está disponible para la cuenta personal de Nathalie.</p>':!status.emailReady?'<p role="status">La verificación por correo está pendiente de activación. Contacta con Olivier para completar el cambio de contraseña.</p>':status.pending&&!requestAgain?`<p>Introduce el código de seis dígitos que recibiste por correo y elige tu contraseña personal.</p><form id="account-password-complete"><label>Código recibido por correo<input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required></label><label>Nueva contraseña<input name="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label>Repite la nueva contraseña<input name="confirmation" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><p>Mínimo 12 caracteres. Puedes utilizar el generador de contraseñas de tu navegador.</p><p class="form-error" role="alert"></p><button type="submit" class="button primary">Guardar mi contraseña personal</button><button type="button" class="button quiet" data-account-resend>Solicitar otro código</button></form>`:`<p>Confirma tu contraseña actual o provisional. Te enviaremos un código de seis dígitos para elegir tu contraseña personal.</p><form id="account-password-request"><label>Contraseña actual o provisional<input name="currentPassword" type="password" autocomplete="current-password" maxlength="200" required></label><p class="form-error" role="alert"></p><button type="submit" class="button primary">Enviarme el código de verificación</button></form><p>El código caduca en diez minutos y solo se puede utilizar una vez. Esta confirmación se pide al cambiar la contraseña; no en cada conexión.</p>`}</section>`;
  }catch(error){if(current())main.innerHTML=`<section class="panel"><h1>Mi cuenta</h1><p class="form-error" role="alert">${esc(error.message)}</p></section>`;}
 }
 document.addEventListener('click',event=>{if(event.target.closest('[data-account-resend]')){requestAgain=true;show();}});
 document.addEventListener('submit',async event=>{
  const form=event.target;if(!['account-password-request','account-password-complete'].includes(form.id))return;event.preventDefault();if(!form.reportValidity())return;
  const button=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]');error.textContent='';button.disabled=true;
  try{
   if(form.id==='account-password-request'){
    await api('/api/account/password/request',{method:'POST',body:{currentPassword:form.elements.currentPassword.value}});form.reset();requestAgain=false;await show();
   }else{
    if(form.elements.newPassword.value!==form.elements.confirmation.value)throw Error('Las dos contraseñas deben ser iguales.');
    await api('/api/account/password/complete',{method:'POST',body:{code:form.elements.code.value,newPassword:form.elements.newPassword.value}});form.reset();onChanged();
   }
  }catch(e){error.textContent=e.message;}
  finally{if(form.elements.currentPassword)form.elements.currentPassword.value='';button.disabled=false;}
 });
 return {show,reset(){requestAgain=false;}};
}
