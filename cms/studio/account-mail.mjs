import {AccountSecurityError} from './account-security.mjs';
export function createAccountMailer({url,token,email,fetcher=fetch}){
 if(!url||!token||!email)return null;
 if(url!=='https://mail.o7digitalgroup.com/nathalie-studio-mail')throw Error('Unexpected Nathalie account mail endpoint.');
 return async(recipient,code,requestId)=>{
  if(recipient!==email||!/^\d{6}$/.test(code))throw new AccountSecurityError(400,'Destinatario o código no válido.');
  const response=await fetcher(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({code,requestId}),signal:AbortSignal.timeout(20000),redirect:'error'});
  const result=await response.json().catch(()=>null);
  if(!response.ok||result?.queued!==true)throw new AccountSecurityError(503,'No se pudo enviar el correo de verificación.');
  return {queued:true};
 };
}
