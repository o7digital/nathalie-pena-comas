import {randomBytes,scrypt,timingSafeEqual,randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt),parameters={N:32768,r:8,p:1,maxmem:64*1024*1024};
export class SeoAccessError extends Error{constructor(status,message){super(message);this.status=status;}}
export async function hashSeoPassword(password){
 if(typeof password!=='string'||password.length<16||password.length>200)throw Error('Use a dedicated SEO password of 16–200 characters.');
 const salt=randomBytes(16).toString('hex'),key=await derive(password,salt,64,parameters);return `scrypt:${salt}:${key.toString('hex')}`;
}
export function createSeoAccess({passwordHash,now=Date.now,ttl=15*60*1000}={}){
 const configured=/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(passwordHash||''),grants=new Map(),attempts=new Map();
 const purge=()=>{for(const [id,g]of grants)if(g.until<=now())grants.delete(id);for(const [id,a]of attempts)if(a.until<=now())attempts.delete(id);};
 function status(session,eligible=false){
  const grant=grants.get(session?.seoGrant),active=Boolean(eligible&&grant&&grant.until>now()&&grant.sessionId===session.sessionId&&grant.userId===session.userId);
  return {configured,eligible,unlocked:active,until:active?grant.until:null};
 }
 function lock(session){if(session.seoGrant)grants.delete(session.seoGrant);delete session.seoGrant;}
 async function unlock(session,password,{eligible,ip}){
  const fail=(status,message)=>new SeoAccessError(status,message);
  if(!configured)throw fail(503,'El acceso de superusuario SEO todavía no está configurado.');
  if(!eligible)throw fail(403,'Tu cuenta no puede activar el acceso SEO de superusuario.');
  if(typeof password!=='string'||!password||password.length>200)throw fail(400,'Introduce la contraseña de superusuario SEO.');
  purge();const key=session.userId+':'+ip,attempt=attempts.get(key);
  if(attempt?.count>=5)throw fail(429,'Demasiados intentos. Espera cinco minutos antes de volver a intentar.');
  if(attempts.size>=1000&&!attempt)throw fail(429,'Espera unos minutos antes de volver a intentar.');
  attempts.set(key,{count:(attempt?.count||0)+1,until:attempt?.until||now()+300000});
  const [,salt,expected]=passwordHash.split(':'),actual=await derive(password,salt,64,parameters);
  if(!timingSafeEqual(actual,Buffer.from(expected,'hex')))throw fail(403,'La contraseña de superusuario SEO no es correcta.');
  lock(session);session.sessionId||=randomUUID();session.seoGrant=randomUUID();grants.set(session.seoGrant,{sessionId:session.sessionId,userId:session.userId,until:now()+ttl});attempts.delete(key);
  return status(session,eligible);
 }
 return {status,unlock,lock};
}
