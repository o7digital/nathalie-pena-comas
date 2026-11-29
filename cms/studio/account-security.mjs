import {randomInt,randomUUID,createHmac,timingSafeEqual} from 'node:crypto';
export class AccountSecurityError extends Error{constructor(status,message){super(message);this.status=status;}}

export function createAccountSecurity({secret,identity,request,sendCode,updatePassword,now=Date.now}){
 const attempts=new Map(),challenges=new Map(),active=new Map(),ttl=10*60*1000;
 const fail=(status,message)=>{throw new AccountSecurityError(status,message);};
 const ready=()=>Boolean(sendCode&&updatePassword);
 const digest=(id,code)=>createHmac('sha256',secret).update(id+':'+code).digest();
 const passwordDigest=(id,password)=>createHmac('sha256',secret).update('password:'+id+':'+password).digest();
 async function accountFor(session){const account=await identity(session);if(!account||account.userId!==session.userId||!account.email)fail(403,'Esta cuenta no tiene habilitado el cambio de contraseña del Studio.');return account;}
 function pending(session,account){const c=challenges.get(session.passwordChange?.id);return c&&!c.used&&c.until>now()&&c.userId===account.userId&&c.email===account.email&&c.sessionId===session.sessionId&&active.get(account.userId)===c.id?c:null;}
 async function status(session){const account=await identity(session);return {available:Boolean(account),email:account?.email||null,emailReady:ready(),pending:Boolean(account&&pending(session,account))};}
 async function begin(session,input){
  const account=await accountFor(session);
  if(!ready())fail(503,'La verificación por correo está pendiente de activación. Contacta con Olivier para completar el cambio de contraseña.');
  if(!input||Object.keys(input).some(key=>key!=='currentPassword')||typeof input.currentPassword!=='string'||!input.currentPassword||input.currentPassword.length>200)fail(400,'Introduce tu contraseña actual.');
  for(const [id,c]of challenges)if(c.until<=now()||c.used)challenges.delete(id);
  for(const [id,a]of attempts)if(a.until<=now())attempts.delete(id);
  const previous=attempts.get(account.userId);
  if(previous&&(previous.count>=5||previous.next>now()))fail(429,'Espera antes de solicitar otro código de verificación.');
  if(attempts.size>=1000&&!previous)fail(429,'Espera unos minutos antes de volver a intentar.');
  attempts.set(account.userId,{count:(previous?.count||0)+1,until:previous?.until||now()+ttl,next:now()+60000});
  let auth;
  try{
   try{auth=(await request('/auth/login','POST',{email:account.email,password:input.currentPassword,mode:'json'})).data;}catch(error){if(error.status===401)fail(403,'La contraseña actual no es correcta.');throw error;}
   const profile=(await request('/users/me?fields=id','GET',undefined,auth.access_token)).data;
   if(profile.id!==account.userId)fail(403,'La contraseña no corresponde a tu cuenta.');
   const id=randomUUID(),code=String(randomInt(1000000)).padStart(6,'0');
   const c={id,userId:account.userId,email:account.email,sessionId:session.sessionId,until:now()+ttl,tries:0,used:false,digest:digest(id,code),passwordDigest:passwordDigest(id,input.currentPassword)};
   const old=active.get(account.userId);if(old)challenges.delete(old);active.set(account.userId,id);challenges.set(id,c);
   try{await sendCode(account.email,code,id);}catch{challenges.delete(id);active.delete(account.userId);fail(503,'No se pudo enviar el código. Tu contraseña actual sigue vigente. Vuelve a intentar más tarde.');}
   session.passwordChange={id};return {ok:true,email:account.email,expiresInMinutes:10};
  }finally{if(auth?.refresh_token)await request('/auth/logout','POST',{refresh_token:auth.refresh_token}).catch(()=>{});}
 }
 async function complete(session,input){
  const account=await accountFor(session),c=pending(session,account);
  if(!ready()||!c)fail(403,'Solicita un nuevo código desde Mi cuenta en esta misma sesión.');
  if(!input||Object.keys(input).some(key=>!['code','newPassword'].includes(key))||typeof input.code!=='string'||!/^\d{6}$/.test(input.code)||typeof input.newPassword!=='string'||input.newPassword.trim().length<12||input.newPassword.length>128)fail(400,'Introduce los seis dígitos del código y una contraseña nueva de entre 12 y 128 caracteres.');
  if(c.tries>=5){c.used=true;fail(429,'Solicita un nuevo código de verificación.');}
  c.tries++;
  if(!timingSafeEqual(c.digest,digest(c.id,input.code))){if(c.tries>=5){c.used=true;fail(429,'Solicita un nuevo código de verificación.');}fail(403,'El código de verificación no es correcto.');}
  if(timingSafeEqual(c.passwordDigest,passwordDigest(c.id,input.newPassword)))fail(400,'La nueva contraseña debe ser distinta de la actual o provisional.');
  // Consume before the first await so concurrent requests cannot reuse the code.
  c.used=true;active.delete(account.userId);delete session.passwordChange;
  await updatePassword(account.userId,input.newPassword);attempts.delete(account.userId);
  return {ok:true};
 }
 return {status,begin,complete};
}
