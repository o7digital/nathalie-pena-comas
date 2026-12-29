import http from 'node:http';
import {AsyncLocalStorage} from 'node:async_hooks';
import {createHistory,HistoryError} from './history.mjs';
import {createSocialMedia,SocialMediaError} from './social-media.mjs';
import { createReporting, createReportingConnectors, ReportingError, toCsv } from './reporting.mjs';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, extname } from 'node:path';
import siteMap from './site-map.json' with { type: 'json' };
import { translateSpanish,translationWrites,localizedFields,recordTextKey,assertTranslationsReady,sourceHash,targetLocales } from './translations.mjs';
import {validDate} from './public/calendar.js';
import {createArm} from './arm.mjs';
import {createPrivateRecords} from './private-records.mjs';
import {createOliviaMail} from './olivia-mail.mjs';
import {ArmError} from './public/arm-data.js';
import {previewPath,previewDocument,assetPath,proxyCss,PreviewError} from './preview.mjs';
import {assertSeoMutation,assertSeoPublication,sectionFingerprint,publicSeoRule,seoRuleFor,SeoError} from './seo.mjs';
import {validateSeoInput,proposedContent,seoChecks} from './public/seo-data.js';
import {createSiteMedia,SiteMediaError} from './site-media.mjs';
import {videoFileId,videoSourceType} from './public/video-data.js';
import {validatePhotoFile,matchesPhotoSignature} from './public/photo-data.js';
import {createSeoAccess,SeoAccessError} from './seo-access.mjs';
import {createAccountSecurity,AccountSecurityError} from './account-security.mjs';
import {createAccountMailer} from './account-mail.mjs';
import {createPublication} from './publication.mjs';
import {publicationFields,publicationRevision} from './publication-data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const fields = {
 gallery: ['title','credit','image'], albums: ['title','detail','url','category','image'],
 videos: ['title','detail','youtube_id','source_type','video_file','category','image'], concerts: ['title','date','end_date','ensemble','venue','city','url','ticket_status'],
 site_images: ['title','key','image'], site_texts: ['key','locale','value'],
};
const idPattern = /^[a-zA-Z0-9_-]{1,200}$/;
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const locales = ['es','en','de','fr','it','sv','hu','hr','ru','zh-TW','ja'];
class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }

export function createStudioServer(options = {}) {
 const config = {
  cms: process.env.DIRECTUS_URL,
  secret: process.env.STUDIO_SESSION_SECRET,
  origin: process.env.STUDIO_ORIGIN,
  publishHook: process.env.VERCEL_PREVIEW_DEPLOY_HOOK,
  autoPublish:process.env.STUDIO_AUTO_PUBLISH==='true',
  vercelToken:process.env.STUDIO_VERCEL_TOKEN,
  vercelProject:'prj_DiNk3jccORF52SWmNdJDkSbptX2B',
  vercelTeam:'team_us0QXK8b92R7QUjYXLrWUHGn',
  site:'https://www.nathaliepenacomas.net/es/',
  preview: process.env.STUDIO_PREVIEW_URL || 'https://nathalie-pena-comas-git-dev-olivier-steineur.vercel.app/es/',
  previewBypass: process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
  crm: process.env.ARM_API_URL || 'https://api.crm.o7digitalgroup.com/api',
  tenant: process.env.ARM_TENANT_ID,
  editorToken: process.env.STUDIO_CONTENT_TOKEN,
  historyToken: process.env.STUDIO_HISTORY_TOKEN,
  historyActors: JSON.parse(process.env.STUDIO_HISTORY_ACTORS||'{}'),
  adminEmail: process.env.ARM_ADMIN_EMAIL,
  artistEmail: process.env.STUDIO_ARTIST_EMAIL,
  artistUserId: process.env.STUDIO_ARTIST_USER_ID,
  seoPasswordHash: process.env.STUDIO_SEO_PASSWORD_HASH,
  accountMailUrl:process.env.STUDIO_ACCOUNT_MAIL_URL,
  accountMailToken:process.env.STUDIO_ACCOUNT_MAIL_TOKEN,
  accountUpdateToken:process.env.STUDIO_ACCOUNT_UPDATE_TOKEN,
  serviceEmail: process.env.ARM_SERVICE_EMAIL,
  servicePassword: process.env.ARM_SERVICE_PASSWORD,
  includedUntil: process.env.STUDIO_INCLUDED_UNTIL,
  translationKey: process.env.OPENAI_API_KEY,
  translationModel: process.env.TRANSLATION_MODEL || 'gpt-5.4-mini',
  secure: process.env.NODE_ENV === 'production', ...options,
 };
 if (!config.cms || !config.secret || config.secret.length < 32) throw new Error('Configure DIRECTUS_URL and a strong STUDIO_SESSION_SECRET.');
 const encryptionKey = createHash('sha256').update(config.secret).digest();
 const attempts = new Map();
 const historyContext=new AsyncLocalStorage();
 const historyHeaders=()=>{
  const context=historyContext.getStore(),s=context?.session;if(!s)return {};
  return {'User-Agent':`NathalieStudio/1 request=${context.id} mode=${s.mode}${s.mode==='arm'&&s.email?' account='+Buffer.from(s.email).toString('base64url'):''}`};
 };
 const history=createHistory({request:path=>upstream(config.cms,path,config.historyToken),actors:config.historyActors});
 const historyEligible=profile=>Boolean(profile&&(artistProfile(profile)||config.adminEmail&&profile.email?.toLowerCase()===config.adminEmail.toLowerCase()));
 const seoAccess=createSeoAccess({passwordHash:config.seoPasswordHash,...(options.seoClock?{now:options.seoClock}:{})});
 async function seoAccessStatus(s){
  if(s.mode!=='cms')return seoAccess.status(s,false);
  const profile=(await upstream(config.cms,'/users/me?fields=id,email',s.access))?.data;
  return seoAccess.status(s,Boolean(profile&&(artistProfile(profile)||config.adminEmail&&profile.email?.toLowerCase()===config.adminEmail.toLowerCase())));
 }
 async function requireSeoAccess(s){if(!(await seoAccessStatus(s)).unlocked)throw new ApiError(423,'Introduce la contraseña de superusuario SEO para editar los campos rojos.');}
 const previewAssets=new Map();
 const previewHeaders=()=>config.previewBypass?{'x-vercel-protection-bypass':config.previewBypass}:{};
 let imageQueue = Promise.resolve();
 let delegatedToken = null;
 let contentQueue=Promise.resolve();
 const contentWrite=work=>{const job=contentQueue.then(work);contentQueue=job.catch(()=>undefined);return job;};
 let publicationRowExists=false;
 const publication=options.publication||(config.autoPublish&&config.vercelToken&&config.editorToken?createPublication({
  token:config.vercelToken,project:config.vercelProject,team:config.vercelTeam,site:config.site,previewHook:config.publishHook,
  store:{
   async load(){const rows=(await upstream(config.cms,'/items/studio_publication?filter[id][_eq]=site-production&limit=1',config.editorToken)).data;publicationRowExists=Boolean(rows[0]);return rows[0]?.state;},
   async save(state){await upstream(config.cms,'/items/studio_publication'+(publicationRowExists?'/site-production':''),config.editorToken,publicationRowExists?'PATCH':'POST',publicationRowExists?{state}:{id:'site-production',state});publicationRowExists=true;},
  },
  prepare:()=>contentWrite(async()=>{const content=await publicationContent(config.editorToken);return {revision:publicationRevision(content)};}),
 }):null);
 async function publicationContent(access){
  const content={};
  for(const collection of Object.keys(publicationFields))content[collection]=(await upstream(config.cms,`/items/${collection}?limit=-1&filter[status][_eq]=published&fields=*${['site_texts','concerts'].includes(collection)?'':',image.id'}`,access)).data;
  assertTranslationsReady(content.site_texts,content);
  const rules=(await seoRulesFor(access)).filter(rule=>rule.locked||rule.protected_keywords.length||rule.required_keywords.length);
  if(rules.length)assertSeoPublication(rules,siteMap.sections,await seoContentFor(access));
  return content;
 }
 async function publishSaved(result,changed=true){
  if(!publication||!changed)return result;
  try{return {...result,publication:await publication.enqueue()};}
  catch{return {...result,publication:{phase:'error',url:config.site,canRetry:true,pending:false,message:'Tus cambios están guardados. No se pudo iniciar la publicación. Pulsa Reintentar publicación.'}};}
 }
 const socialMedia=createSocialMedia({cms:config.cms,editorToken:config.editorToken,secret:config.secret,origin:config.origin||'https://studio-dev-4236.up.railway.app',auditHeaders:historyHeaders});
 const siteMedia=createSiteMedia({cms:config.cms,editorToken:config.editorToken,auditHeaders:historyHeaders});
 const privateRecords=createPrivateRecords({tenant:config.tenant,request:(path,method='GET',data)=>upstream(config.cms,path,config.editorToken,method,data)});
 const arm=createArm({profiles:options.profiles||privateRecords.profiles,request:(path,token,method='GET',data)=>upstream(config.crm,path,token,method,data)});
 const mail=createOliviaMail({drafts:options.mailDrafts||privateRecords.drafts,contacts:token=>arm.execute(token,'clients',null,'GET'),...(options.mailFetch?{fetcher:options.mailFetch}:{})});
 const reporting = createReporting({
  connectors: options.reportingConnectors || createReportingConnectors(),
  read: async(start,end) => {
   const filter=encodeURIComponent(JSON.stringify({date:{_between:[start,end]}}));
   const result=await upstream(config.cms,`/items/studio_reporting?limit=10001&sort=date,id&fields=id,date,provider,payload&filter=${filter}`,config.editorToken);
   if(!Array.isArray(result.data))throw new ReportingError(502,'No se pudo cargar el historial.');
   if(result.data.length>10000)throw new ReportingError(422,'Reduce el período para ver un informe completo.');
   return result.data;
  },
  write: rows => contentWrite(async()=>{
   // Stable IDs replace repeated daily metrics; never add a second copy of the same export.
   for(let index=0;index<rows.length;index+=50) {
    const batch=rows.slice(index,index+50);
    const ids=encodeURIComponent(JSON.stringify({id:{_in:batch.map(r=>r.id)}}));
    const previous=(await upstream(config.cms,`/items/studio_reporting?limit=-1&fields=id&filter=${ids}`,config.editorToken)).data;
    const existing=new Set(previous.map(r=>r.id));
    const creates=batch.filter(r=>!existing.has(r.id)),updates=batch.filter(r=>existing.has(r.id));
    if(creates.length)await upstream(config.cms,'/items/studio_reporting',config.editorToken,'POST',creates);
    if(updates.length)await upstream(config.cms,'/items/studio_reporting',config.editorToken,'PATCH',updates);
   }
  }),
 });
 async function reportingOwner(s) {
  if(s.mode!=='cms')return false;
  const profile=await upstream(config.cms,'/users/me?fields=id,email',s.access);
  return Boolean(config.adminEmail && profile?.data?.email?.toLowerCase()===config.adminEmail.toLowerCase());
 }
 const armReady = () => Boolean(config.tenant && config.editorToken);
 // Limited Directus editor roles may expose only the verified user ID on /users/me.
 // The artist email and display name are bound server-side to that exact account.
 const artistProfile = profile => Boolean(config.artistEmail && config.artistUserId && profile?.id===config.artistUserId && (!profile.email || profile.email.toLowerCase()===config.artistEmail.toLowerCase()));
 const accountMailer=config.sendAccountCode||createAccountMailer({url:config.accountMailUrl,token:config.accountMailToken,email:config.artistEmail});
 const accountSecurity=createAccountSecurity({secret:config.secret,
  identity:async s=>{if(s.mode!=='cms')return null;const profile=(await upstream(config.cms,'/users/me?fields=id,email',s.access)).data;return artistProfile(profile)?{userId:profile.id,email:config.artistEmail}:null;},
  request:(path,method,data,token)=>upstream(config.cms,path,token,method,data),
  sendCode:accountMailer,
  updatePassword:config.accountUpdateToken?async(id,password)=>{if(id!==config.artistUserId)throw new AccountSecurityError(403,'Cuenta no autorizada.');await upstream(config.cms,'/studio-account-password',null,'POST',{password,requestId:randomUUID()},{'X-Studio-Account-Token':config.accountUpdateToken});}:null});
 const canDelegate = profile => armReady() && Boolean(config.serviceEmail && config.servicePassword) && Boolean(
  config.adminEmail && profile?.email?.toLowerCase()===config.adminEmail.toLowerCase() ||
  artistProfile(profile)
 );

 function seal(value) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', encryptionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url');
 }
 function session(req) {
  try {
   const cookie = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('npc_studio='))?.slice(11);
   if (!cookie || cookie.length > 10000) return null;
   const data = Buffer.from(cookie, 'base64url');
   const decipher = createDecipheriv('aes-256-gcm', encryptionKey, data.subarray(0,12));
   decipher.setAuthTag(data.subarray(12,28));
   const value = JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString());
   return value.until > Date.now() ? value : null;
  } catch { return null; }
 }
 function setSession(res, value) {
  const cookie = value ? seal(value) : '';
  if (cookie.length > 3800) throw new ApiError(500, 'La sesión no se pudo guardar.');
  res.setHeader('Set-Cookie', `npc_studio=${cookie}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value ? 7*86400 : 0}${config.secure ? '; Secure' : ''}`);
 }
 async function upstream(base, path, token, method = 'GET', data, extraHeaders = {}) {
  const headers = {...extraHeaders,...(base===config.cms&&!['GET','HEAD'].includes(method)?historyHeaders():{}),...(token ? { Authorization: `Bearer ${token}` } : {})};
  if (data !== undefined && !(data instanceof FormData)) headers['Content-Type'] = 'application/json';
  const response = await fetch(base.replace(/\/$/,'') + path, { method, headers, body: data === undefined ? undefined : data instanceof FormData ? data : JSON.stringify(data), signal: AbortSignal.timeout(60000), redirect: 'error' });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if(!response.ok && base===config.crm && path.startsWith('/social') && [400,403,404,409,422,429,503].includes(response.status)){const message=Array.isArray(payload?.message)?payload.message.join(' · '):payload?.message;if(typeof message==='string'&&message.length<1500)throw new ApiError(response.status,message);}
  if(response.status===401&&path==='/auth/login')throw new ApiError(401,'El usuario o la contraseña no son correctos. Revisa tus datos e inténtalo de nuevo.');
  if (!response.ok) throw new ApiError(response.status === 401 ? 401 : response.status === 403 ? 403 : 502, response.status === 401 ? 'Tu sesión ha terminado. Vuelve a entrar.' : response.status === 403 ? 'Tu cuenta no tiene permiso para esta acción.' : 'El servicio no pudo completar la solicitud. Inténtalo de nuevo.');
  return payload;
 }
 async function crmIdentity(token) {
  if (!armReady()) throw new ApiError(409, 'El espacio ARM de Nathalie todavía no está configurado.');
  const result = await upstream(config.crm, '/auth/me', token);
  if (result?.user?.tenantId !== config.tenant) throw new ApiError(403, 'Esta cuenta no pertenece al espacio de Nathalie.');
  return result.user;
 }
 async function crmTokenFor(s) {
  if(s.crmToken) { await crmIdentity(s.crmToken); return s.crmToken; }
  if(s.mode!=='cms' || !canDelegate({id:s.userId,email:s.email})) throw new ApiError(401,'Conecta tu cuenta ARM para continuar.');
  // Resolve the current Directus identity again; never authorize from a submitted email.
  const profile=await upstream(config.cms,'/users/me?fields=id,email',s.access);
  if(!canDelegate(profile?.data)) throw new ApiError(403,'Esta cuenta no tiene acceso al espacio ARM.');
  if(!delegatedToken || delegatedToken.until<Date.now()) {
   const result=await upstream(config.crm,'/auth/login',null,'POST',{email:config.serviceEmail,password:config.servicePassword});
   await crmIdentity(result.token);
   delegatedToken={value:result.token,until:Date.now()+300000};
  }
  await crmIdentity(delegatedToken.value);
  return delegatedToken.value;
 }
 async function authenticated(req, res) {
  const s = session(req);
  if (!s) throw new ApiError(401, 'Entra para continuar.');
  if (s.mode === 'arm') {
   await crmIdentity(s.crmToken); s.access = config.editorToken;
  } else if (s.accessUntil < Date.now() + 15000) {
   const result = await upstream(config.cms, '/auth/refresh', null, 'POST', {refresh_token:s.refresh, mode:'json'});
   s.access = result.data.access_token; s.refresh = result.data.refresh_token; s.accessUntil = Date.now() + result.data.expires;
   setSession(res, s);
  }
  return s;
 }
 async function body(req, limit = 262144) {
  if (Number(req.headers['content-length'] || 0) > limit) throw new ApiError(413, 'El archivo es demasiado grande. El máximo es 25 MB.');
  const chunks=[]; let size=0;
  for await (const chunk of req) { size+=chunk.length; if (size>limit) throw new ApiError(413,'El archivo supera el tamaño permitido.'); chunks.push(chunk); }
  return Buffer.concat(chunks);
 }
 async function jsonBody(req,limit) { try { return JSON.parse((await body(req,limit)).toString() || '{}'); } catch(error) { if(error instanceof ApiError) throw error; throw new ApiError(400,'Revisa los datos del formulario.'); } }
 function send(res, value, status = 200) { res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(value)); }
 async function textsFor(token) { return (await upstream(config.cms,'/items/site_texts?limit=-1&fields=*',token)).data; }
 async function seoRulesFor(token){
  const rows=(await upstream(config.cms,'/items/studio_seo?limit=-1&fields=*',token)).data;
  if(!Array.isArray(rows))throw new ApiError(502,'No se pudieron cargar las protecciones SEO.');
  return rows.filter(row=>siteMap.sections.some(section=>section.id===row.id)).map(row=>{try{return {...row,...validateSeoInput({locked:row.locked,protected_keywords:row.protected_keywords,required_keywords:row.required_keywords,revision:row.revision})};}catch{throw new ApiError(503,'Una configuración SEO necesita revisión. No se han guardado cambios.');}});
 }
 async function seoContentFor(token,texts){
  const content={site_texts:texts||await textsFor(token)};
  for(const collection of Object.keys(fields).filter(collection=>collection!=='site_texts')){
   const image=fields[collection].includes('image')?',image.id':'';
   content[collection]=(await upstream(config.cms,`/items/${collection}?limit=-1&sort=sort,id&fields=*${image}`,token)).data;
  }
  return content;
 }
 async function guardSeoChange(token,change,texts){
  const rules=(await seoRulesFor(token)).filter(rule=>rule.locked||rule.protected_keywords.length);
  if(!rules.length)return;
  const before=await seoContentFor(token,texts),after=proposedContent(before,change);
  assertSeoMutation(rules,siteMap.sections,before,after,{touchedKeys:(change.texts||[]).map(row=>row.key)});
 }
 async function requireWrite(token,collection,action,needed=[]) {
  const permissions=await upstream(config.cms,'/permissions/me',token);
  const permission=(permissions.data||permissions)?.[collection]?.[action];
  if(!permission?.access || permission.access==='none' || (Array.isArray(permission.fields) && !permission.fields.includes('*') && needed.some(field=>!permission.fields.includes(field))))throw new ApiError(403,'Tu cuenta no tiene permiso para guardar estos cambios.');
 }
 async function persistTexts(rows,current,token) {
  const existing=new Set(current.map(row=>row.id));
  const creates=rows.filter(row=>!existing.has(row.id)),updates=rows.filter(row=>existing.has(row.id));
  if(creates.length)await upstream(config.cms,'/items/site_texts',token,'POST',creates);
  if(updates.length)await upstream(config.cms,'/items/site_texts',token,'PATCH',updates);
 }
 // Emit only bounded metadata. Never include CMS values, provider bodies, headers or account data.
 function concertLog(event, details={}) {
  const context=historyContext.getStore();
  if(!context?.concertMethod)return;
  const entry={at:new Date().toISOString(),event,requestId:context.id,method:context.concertMethod,...details};
  try{(config.concertLog||console.info)(JSON.stringify(entry));}catch{/* Logging must not retry a write. */}
 }
 async function prepareSources(sources,current,token) {
  if(!sources.length)return [];
  await requireWrite(token,'site_texts','create',['key','locale','value','source_hash']);
  await requireWrite(token,'site_texts','update',['value','source_hash']);
  // Prepare every batch before persisting any source or translation.
  // Full-page translations can exceed the provider's per-request field limit.
  const batches=[];let batch=[],characters=0;
  for(const source of sources){
   if(batch.length && (batch.length>=16 || characters+source.value.length>8000)){batches.push(batch);batch=[];characters=0;}
   batch.push(source);characters+=source.value.length;
  }
  if(batch.length)batches.push(batch);
  const writes=[];
  try{for(const group of batches){
   const translated=config.translate?await config.translate(group):await translateSpanish(group,{key:config.translationKey,model:config.translationModel});
   writes.push(...translationWrites(group,translated,current));
  }}catch(error){
   const context=historyContext.getStore();
   if(!context?.concertMethod)throw new ApiError(503,error.message);
   const allowed=['provider_http','timeout','network','credit_balance_exhausted','insufficient_quota','invalid_api_key','model_not_found','rate_limit_exceeded','unsupported_parameter'];
   const kind=allowed.includes(error?.kind)?error.kind:'translation_validation';
   context.translationFailed=true;
   concertLog('concert.translation_failed',{
    kind,providerStatus:Number.isInteger(error?.providerStatus)?error.providerStatus:null,
    attempts:error?.attempt===2?2:1,
   });
   const hint=context.newOrDraft?' Guarda como borrador y vuelve a publicar más tarde.':' La versión existente se conserva.';
   throw new ApiError(503,'No se completó la traducción.'+hint+' Referencia '+context.id);
  }
  return writes;
 }
 function validate(collection, input, creating) {
  const allowed = new Set([...fields[collection], 'status', 'sort']);
  if (Object.keys(input).some(k => !allowed.has(k))) throw new ApiError(400,'El formulario contiene campos no permitidos.');
  if (input.status && !['draft','published','archived'].includes(input.status)) throw new ApiError(400,'El estado no es válido.');
  if (input.sort !== undefined && (!Number.isInteger(input.sort) || input.sort < 0)) throw new ApiError(400,'El orden no es válido.');
  for (const [key,value] of Object.entries(input)) if (key !== 'sort' && value !== null && (typeof value !== 'string' || value.length>12000)) throw new ApiError(400,'Revisa el contenido del formulario.');
  if (input.image && !uuid.test(input.image)) throw new ApiError(400,'Selecciona una imagen válida.');
  if (input.url) { let link; try {link=new URL(input.url);} catch{} if(!link || link.protocol!=='https:' || link.username || link.password) throw new ApiError(400,'El enlace debe empezar por https://.'); }
  if (input.ticket_status !== undefined && !['available','soon','free','none'].includes(input.ticket_status)) throw new ApiError(400,'Selecciona una disponibilidad válida para las entradas.');
  if (input.youtube_id && !/^[A-Za-z\d_-]{11}$/.test(input.youtube_id)) throw new ApiError(400,'Introduce un enlace o identificador de YouTube válido.');
  if(input.video_file&&!uuid.test(input.video_file))throw new ApiError(400,'Selecciona un vídeo subido válido.');
  if(input.source_type&&!['youtube','upload'].includes(input.source_type))throw new ApiError(400,'Selecciona una fuente de vídeo válida.');
  if ((Object.hasOwn(input,'date') && !validDate(input.date)) || (creating && collection==='concerts' && !validDate(input.date))) throw new ApiError(400,'Escribe una fecha válida: día, mes y año.');
  if (input.locale && !locales.includes(input.locale)) throw new ApiError(400,'Selecciona un idioma disponible.');
  if (creating && collection !== 'site_texts' && !input.title?.trim()) throw new ApiError(400,'Escribe un título.');
  return input;
 }
 async function serve(req, res) {
  const url = new URL(req.url, 'http://studio.local'), path=url.pathname;
  res.setHeader('X-Content-Type-Options','nosniff'); res.setHeader('Referrer-Policy','same-origin'); res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; style-src 'self'; media-src 'self' blob:; font-src 'self'; script-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if (path==='/health') return send(res,{ok:true});
  if(/^\/social-media\/[a-f\d-]{36}$/.test(path)&&['GET','HEAD'].includes(req.method))return socialMedia.publicStream(req,res,url);
  const publicVideo=path.match(/^\/site-videos\/([a-zA-Z\d_-]{1,200})\/([a-f\d-]{36})$/i);
  if(publicVideo&&['GET','HEAD'].includes(req.method))return siteMedia.publicStream(req,res,publicVideo[1],publicVideo[2]);
  if (path==='/api/config' && req.method==='GET') return send(res,{armReady:armReady(),preview:config.preview,publication:{enabled:Boolean(publication),url:config.site},client:'Nathalie Peña-Comas',includedUntil:config.includedUntil || null,sourceLocale:'es',translationReady:Boolean(config.translationKey||config.translate),translatedLanguages:10});
  if (path.startsWith('/api/')) {
   if (!['GET','POST','PATCH'].includes(req.method)&&!(req.method==='HEAD'&&/^\/api\/video\/[a-f\d-]{36}$/i.test(path))) throw new ApiError(405,'Método no permitido.');
   if (!['GET','HEAD'].includes(req.method)) {
    const expected=config.origin || `${config.secure?'https':'http'}://${req.headers.host}`;
    if (req.headers.origin !== expected) throw new ApiError(403,'Origen de solicitud no permitido.');
   }
   if (path==='/api/logout' && req.method==='POST') { const s=session(req); if(s){seoAccess.lock(s);if(s.olivia)await mail.disconnect(s);if(s.refresh) await upstream(config.cms,'/auth/logout',null,'POST',{refresh_token:s.refresh}).catch(()=>{});} setSession(res,null); return send(res,{ok:true}); }
   if (path==='/api/login' && req.method==='POST') {
    const input=await jsonBody(req);
    if (typeof input.email!=='string' || typeof input.password!=='string' || input.email.length>180 || input.password.length>200) throw new ApiError(400,'Introduce tu usuario o correo y contraseña.');
    const alias=input.email.trim().toLowerCase()==='nathalie';
    if(alias&&(input.mode==='arm'||!config.artistEmail||!config.artistUserId))throw new ApiError(400,'Para el usuario nathalie, utiliza el acceso Studio habilitado para la artista.');
    const loginEmail=alias?config.artistEmail:input.email.trim();
    const ip=(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0];
    const key=ip+':'+loginEmail.toLowerCase(); const attempt=attempts.get(key);
    if (attempt && attempt.until>Date.now() && attempt.count>=10) throw new ApiError(429,'Espera un minuto antes de volver a intentar.');
    if (attempts.size>1000) attempts.clear(); attempts.set(key,{count:attempt?.until>Date.now()?attempt.count+1:1,until:Date.now()+60000});
    let s;
    if(input.mode==='arm') {
     if(!armReady()) throw new ApiError(409,'El acceso ARM estará disponible al activar el espacio de Nathalie.');
     const result=await upstream(config.crm,'/auth/login',null,'POST',{email:loginEmail,password:input.password});
     await crmIdentity(result.token);
     s={mode:'arm',crmToken:result.token,access:config.editorToken,email:result.user.email,name:result.user.name};
    } else {
     const result=await upstream(config.cms,'/auth/login',null,'POST',{email:loginEmail,password:input.password,mode:'json'});
     const profile=await upstream(config.cms,'/users/me?fields=id,email,first_name,last_name',result.data.access_token);
     if(alias&&!artistProfile(profile.data))throw new ApiError(403,'El usuario no corresponde a la cuenta de Nathalie.');
     const artist=artistProfile(profile.data);
     s={mode:'cms',userId:profile.data.id,access:result.data.access_token,refresh:result.data.refresh_token,accessUntil:Date.now()+result.data.expires,email:artist?config.artistEmail:profile.data.email,name:[profile.data.first_name,profile.data.last_name].filter(Boolean).join(' ')||(artist?'Nathalie Peña-Comas':'')};
    }
    s.sessionId=randomUUID();s.until=Date.now()+7*86400000; setSession(res,s); attempts.delete(key); return send(res,{ok:true});
   }
   const s=await authenticated(req,res);
   historyContext.getStore().session=s;
   const historyRoute=path.match(/^\/api\/history(?:\/([1-9]\d{0,14}))?$/);
   if(historyRoute&&req.method==='GET'){
    if(s.mode!=='cms')throw new ApiError(403,'Esta cuenta no puede consultar el historial del sitio.');
    const profile=(await upstream(config.cms,'/users/me?fields=id,email',s.access)).data;
    if(!historyEligible(profile))throw new ApiError(403,'Esta cuenta no puede consultar el historial del sitio.');
    if(!config.historyToken)throw new ApiError(503,'El historial todavía no está configurado.');
    return send(res,historyRoute[1]?await history.detail(historyRoute[1]):await history.list(url.searchParams));
   }
   const editorial=path.match(/^\/api\/editorial\/(access|maps(?:\/delete)?|drafts(?:\/(?:prepare|delete))?)$/);
   if(editorial){if(!((req.method==='GET'&&['access','maps','drafts'].includes(editorial[1]))||(req.method==='POST'&&editorial[1]!=='access')))throw new ApiError(405,'Método no permitido.');const token=await crmTokenFor(s);return send(res,await upstream(config.crm,'/editorial/'+editorial[1],token,req.method,req.method==='GET'?undefined:await jsonBody(req,600000)));}

   if(path==='/api/account'&&req.method==='GET')return send(res,await accountSecurity.status(s));
   if(path==='/api/account/password/request'&&req.method==='POST'){
    const result=await accountSecurity.begin(s,await jsonBody(req,2048));setSession(res,s);return send(res,result);
   }
   if(path==='/api/account/password/complete'&&req.method==='POST'){
    let result;try{result=await accountSecurity.complete(s,await jsonBody(req,8192));}catch(error){setSession(res,s);throw error;}
    seoAccess.lock(s);if(s.refresh)await upstream(config.cms,'/auth/logout',null,'POST',{refresh_token:s.refresh}).catch(()=>{});setSession(res,null);return send(res,result);
   }
   if(path==='/api/guide.pdf'&&req.method==='GET'){
    const pdf=await readFile(resolve(here,'docs/Guia-Nathalie-Studio-ES.pdf'));
    res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'inline; filename="Guia-Nathalie-Studio-ES.pdf"','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'});return res.end(pdf);
   }
   if(path==='/api/seo-access'&&req.method==='GET')return send(res,await seoAccessStatus(s));
   if(path==='/api/seo-access/unlock'&&req.method==='POST'){
    const input=await jsonBody(req,1024),current=await seoAccessStatus(s);
    const result=await seoAccess.unlock(s,input.password,{eligible:current.eligible,ip:String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0]});setSession(res,s);return send(res,result);
   }
   if(path==='/api/seo-access/lock'&&req.method==='POST'){seoAccess.lock(s);setSession(res,s);return send(res,await seoAccessStatus(s));}
   const privateVideo=path.match(/^\/api\/video\/([a-f\d-]{36})$/i);
   if(privateVideo&&['GET','HEAD'].includes(req.method))return siteMedia.privateStream(req,res,privateVideo[1],s.access);
   if(path==='/api/media/upload'&&req.method==='POST'){
    await requireWrite(s.access,'directus_files','create');return send(res,{data:await siteMedia.upload(req,s.access)},201);
   }
   if(path==='/api/session' && req.method==='GET') {
    const profile=s.mode!=='arm'?await upstream(config.cms,'/users/me?fields=id,email',s.access):null;
    return send(res,{mode:s.mode,email:s.email,name:s.name,armConnected:Boolean(s.crmToken || canDelegate(profile?.data)),armReady:armReady(),reportingOwner:Boolean(config.adminEmail && profile?.data?.email?.toLowerCase()===config.adminEmail.toLowerCase()),account:{available:artistProfile(profile?.data)},history:{available:Boolean(config.historyToken)&&historyEligible(profile?.data)},seoAccess:await seoAccessStatus(s)});
   }
   if(path==='/api/site-map' && req.method==='GET')return send(res,siteMap);
   if(path==='/api/publication'&&req.method==='GET'){
    if(s.mode!=='cms')throw new ApiError(403,'Esta cuenta no gestiona la publicación del sitio.');
    if(!publication)throw new ApiError(503,'La publicación automática todavía no está configurada.');
    return send(res,await publication.status());
   }
   if(path==='/api/preview'&&req.method==='GET'){
    let template;
    try{template=previewPath(url.searchParams.get('page'));}catch(error){throw new ApiError(error.status||400,error.message);}
    const response=await fetch(new URL(template,config.preview),{headers:previewHeaders(),signal:AbortSignal.timeout(20000),redirect:'error'});
    if(!response.ok)throw new ApiError(503,'La página visual no está disponible. Vuelve a intentar en unos instantes.');
    if(Number(response.headers.get('content-length'))>5_000_000)throw new ApiError(502,'La página supera el tamaño de vista previa.');
    const raw=await response.text();if(raw.length>5_000_000)throw new ApiError(502,'La página supera el tamaño de vista previa.');
    let html;
    const assetOrigin=config.origin||`http://${req.headers.host}`;
    try{html=previewDocument(JSON.parse(raw),url.searchParams.get('page'),config.preview,{assetOrigin,deferImages:url.searchParams.get('view')!=='1'});}catch(error){throw new ApiError(error instanceof PreviewError?error.status:502,'No se pudo preparar la página visual.');}
    const siteOrigin=new URL(config.preview).origin;
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline' ${siteOrigin}; img-src 'self' blob: data: ${siteOrigin}; font-src 'self' data: ${siteOrigin}; frame-ancestors 'self'; form-action 'none'; base-uri ${siteOrigin}; sandbox allow-same-origin`);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'});return res.end(html);
   }
   if(path==='/api/preview-asset'&&req.method==='GET'){
    let asset;try{asset=assetPath(url.searchParams.get('path'));}catch(error){throw new ApiError(400,error.message);}
    let cached=previewAssets.get(asset);
    if(!cached||cached.until<Date.now()){
     const response=await fetch(new URL(asset,config.preview),{headers:previewHeaders(),signal:AbortSignal.timeout(30000),redirect:'error'});
     const type=response.headers.get('content-type')?.split(';')[0];
     if(!response.ok||!type||!(/^(?:image\/(?:jpeg|png|webp|avif|svg\+xml)|font\/[\w.-]+|application\/(?:font-woff|x-font-ttf|octet-stream)|text\/css)$/.test(type)))throw new ApiError(502,'No se pudo cargar el diseño de esta página.');
     if(Number(response.headers.get('content-length'))>25*1024*1024)throw new ApiError(413,'El recurso supera el tamaño permitido.');
     let bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>25*1024*1024)throw new ApiError(413,'El recurso supera el tamaño permitido.');
     if(type==='text/css')bytes=Buffer.from(proxyCss(bytes.toString('utf8'),asset,config.preview,config.origin||`http://${req.headers.host}`));
     cached={bytes,type,until:Date.now()+60000};if(previewAssets.size>=80)previewAssets.delete(previewAssets.keys().next().value);previewAssets.set(asset,cached);
    }
    res.writeHead(200,{'Content-Type':cached.type,'Cache-Control':'private, max-age=60'});return res.end(cached.bytes);
   }
   if(path.startsWith('/api/social')) {
    const previewMedia=path.match(/^\/api\/social\/media-preview\/([a-f\d-]{36})$/);
    if(previewMedia&&req.method==='GET')return socialMedia.privateStream(req,res,previewMedia[1],s.access);
    const crmToken=await crmTokenFor(s);
    if(path==='/api/social/upload'&&req.method==='POST'){
     await upstream(config.crm,'/social/access',crmToken);
     await requireWrite(s.access,'directus_files','create');
     return send(res,await socialMedia.upload(req,s.access));
    }
    const route=path.slice('/api'.length);
    const allowed=(req.method==='GET'&&(/^\/social$/.test(route)||/^\/social\/(posts|calendar)$/.test(route)||/^\/social\/posts\/[a-zA-Z\d_-]+$/.test(route)||/^\/social\/oauth\/[a-zA-Z\d_-]+\/candidates$/.test(route)))||
     (req.method==='POST'&&(/^\/social\/posts$/.test(route)||/^\/social\/posts\/[a-zA-Z\d_-]+\/(approve|cancel|refresh)$/.test(route)||/^\/social\/channels\/[a-zA-Z\d_-]+\/disconnect$/.test(route)||/^\/social\/oauth\/(meta|youtube|x)\/start$/.test(route)||route==='/social/oauth/complete'||/^\/social\/billing\/(checkout|portal)$/.test(route)||/^\/social\/oauth\/[a-zA-Z\d_-]+\/confirm$/.test(route)))||
     (req.method==='PATCH'&&/^\/social\/posts\/[a-zA-Z\d_-]+$/.test(route));
    if(!allowed)throw new ApiError(404,'Operación social no disponible.');
    let input;
    if(req.method!=='GET'){
     input=await jsonBody(req);
     if(route.endsWith('/start')||/^\/social\/billing\/(checkout|portal)$/.test(route))input={redirectUri:(config.origin||'https://studio-dev-4236.up.railway.app')+'/social-callback.html'};
     if(route==='/social/posts'||/^\/social\/posts\/[^/]+$/.test(route)){
      if(Object.keys(input).some(key=>!['clientKey','title','text','timezone','channelIds','options','version','mediaId'].includes(key)))throw new ApiError(400,'Campos no permitidos para esta publicación.');
      const {mediaId,...rest}=input;
      if(Object.hasOwn(rest,'media'))throw new ApiError(400,'Selecciona el medio desde tu Studio.');
      input={...rest,media:mediaId?await socialMedia.prepare(mediaId,s.access):null};
     }
     if(route.endsWith('/approve')){
      if(Object.keys(input).some(key=>!['version','action','scheduledAt'].includes(key)))throw new ApiError(400,'Revisa la confirmación de publicación.');
      const post=await upstream(config.crm,route.replace(/\/approve$/,''),crmToken);
      if(post.version!==input.version)throw new ApiError(409,'El borrador ha cambiado. Vuelve a cargarlo.');
      const due=input.action==='SCHEDULE'?Date.parse(input.scheduledAt):Date.now();
      if(!Number.isFinite(due)||due>Date.now()+90*86400000||due<Date.now()-60000)throw new ApiError(400,'Revisa la fecha de programación.');
      input={...input,media:post.media?.id?await socialMedia.prepare(post.media.id,s.access,due):null};
     }
    }
    const query=new URLSearchParams();
    if(req.method==='GET')for(const key of ['cursor','month'])if(url.searchParams.has(key))query.set(key,url.searchParams.get(key));
    const result=await upstream(config.crm,route+(query.size?'?'+query.toString():''),crmToken,req.method,input);
    return send(res,result);
   }

   if(path==='/api/subscription' && req.method==='GET') {
    const token=await crmTokenFor(s);
    return send(res,await upstream(config.crm,'/tenant/reporting-plan',token));
   }
   if(path.startsWith('/api/reporting')) {
    if(!config.editorToken)throw new ApiError(503,'El reporting todavía no está configurado.');
    await requireWrite(s.access,'studio_reporting','read');
    if(path==='/api/reporting/import' && req.method==='POST') {
     if(!await reportingOwner(s))throw new ApiError(403,'Solo la administración O7 puede importar informes.');
     return send(res,await reporting.import(await jsonBody(req)));
    }
    if((path==='/api/reporting'||path==='/api/reporting/export') && req.method==='GET') {
     const report=await reporting.report(url.searchParams.get('start'),url.searchParams.get('end'));
     if(path.endsWith('/export')) {
      res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="nathalie-reporting-${report.start}-${report.end}.csv"`,'Cache-Control':'no-store'});
      return res.end(toCsv(report.rows));
     }
     return send(res,report);
    }
    throw new ApiError(404,'Recurso de reporting no disponible.');
   }

   const seo=path.match(/^\/api\/seo\/([a-z]+)$/);
   if(seo&&['GET','POST'].includes(req.method)){
    const definition=siteMap.sections.find(row=>row.id===seo[1]);if(!definition)throw new ApiError(404,'Sección no encontrada.');
    if(req.method==='GET'){const rule=seoRuleFor(await seoRulesFor(s.access),definition.id),content=await seoContentFor(s.access);return send(res,{rule:publicSeoRule(rule),checks:seoChecks(rule,definition,content)});}
    return contentWrite(async()=>{
     await requireSeoAccess(s);
     const input=validateSeoInput(await jsonBody(req)),rules=await seoRulesFor(s.access),current=seoRuleFor(rules,definition.id);
     if(input.revision!==current.revision)throw new ApiError(409,'Las reglas SEO cambiaron en otra sesión. Recarga la sección antes de guardar.');
     await requireWrite(s.access,'studio_seo',current.revision?'update':'create',['locked','protected_keywords','required_keywords','revision']);
     const content=await seoContentFor(s.access),checks=seoChecks(input,definition,content),missingProtected=checks.protected.filter(row=>!row.present),missingRequired=checks.required.filter(row=>!row.present);
     if(missingProtected.length)throw new ApiError(422,'Protege expresiones ya presentes en los textos guardados: '+missingProtected.map(row=>row.keyword).join(', ')+'. Añádelas primero al contenido o a la lista de palabras por incorporar.');
     if(input.locked&&missingRequired.length)throw new ApiError(422,'Incorpora las palabras pendientes antes de fijar esta sección: '+missingRequired.map(row=>row.keyword).join(', ')+'.');
     if(current.locked&&input.locked&&current.locked_hash!==sectionFingerprint(definition,content))throw new ApiError(409,'Esta sección fijada cambió fuera del Studio. Desbloquéala explícitamente y revisa el contenido antes de volver a fijarla.');
     const rule={id:definition.id,...input,revision:current.revision+1,locked_hash:input.locked?sectionFingerprint(definition,content):null,updated_at:new Date().toISOString()};
     await upstream(config.cms,'/items/studio_seo'+(current.revision?'/'+definition.id:''),s.access,current.revision?'PATCH':'POST',rule);
     return send(res,{rule:publicSeoRule(rule),checks});
    });
   }
   const section=path.match(/^\/api\/sections\/([a-z]+)$/);
   if((section||path==='/api/texts') && req.method==='POST')return contentWrite(async()=>{
    const definition=section?siteMap.sections.find(row=>row.id===section[1]):{fields:siteMap.sections.flatMap(row=>row.fields)};
    if(!definition)throw new ApiError(404,'Sección no encontrada.');
    const input=await jsonBody(req),allowed=new Set(definition.fields.map(field=>field.key));
    if((input.force!==undefined&&typeof input.force!=='boolean') || !Array.isArray(input.texts) || input.texts.length>allowed.size || input.texts.some(row=>!row || !allowed.has(row.key) || typeof row.value!=='string' || row.value.length>12000) || new Set(input.texts.map(row=>row.key)).size!==input.texts.length)throw new ApiError(400,'Revisa los textos de esta sección.');
    const current=await textsFor(s.access);
    const sources=input.texts.flatMap(row=>{
     const existing=current.find(item=>item.key===row.key&&item.locale==='es');
     const baseline=existing?.value??definition.fields.find(item=>item.key===row.key).source;
     return !input.force&&row.value===baseline?[]:[{...row,status:existing?.status||'published'}];
    });
    if(sources.length)await guardSeoChange(s.access,{texts:sources},current,s);
    const writes=await prepareSources(sources,current,s.access);
    await persistTexts(writes,current,s.access);
    return send(res,await publishSaved({ok:true,changed:sources.length,translatedLanguages:sources.length?10:0},sources.some(row=>row.status==='published')));
   });
   if(path==='/api/content' && req.method==='GET') {
    const locale=url.searchParams.get('locale');
    if(locale&&!['es',...targetLocales].includes(locale))throw new ApiError(400,'Idioma no válido.');
    const content={};
    // Avoid sending six concurrent expensive requests to the CMS.
    for(const collection of Object.keys(fields)) {
     const image=fields[collection].includes('image')?',image.id,image.title,image.width,image.height':'',video=collection==='videos'?',video_file.id,video_file.type,video_file.filesize':'';
     const filter=collection==='site_texts'&&locale?`&filter[locale][_eq]=${encodeURIComponent(locale)}`:'';
     content[collection]=(await upstream(config.cms,`/items/${collection}?limit=-1&sort=sort,id&fields=*${image}${video}${filter}`,s.access)).data;
    }
    return send(res,{content,seoRules:(await seoRulesFor(s.access)).map(publicSeoRule)});
   }
   const record=path.match(/^\/api\/content\/([a-z_]+)(?:\/([a-zA-Z\d_-]+))?$/);
   if(record && fields[record[1]] && ['POST','PATCH'].includes(req.method))return contentWrite(async()=>{
    const [,collection,id]=record;
    if(collection==='concerts'){
     const context=historyContext.getStore();
     context.concertMethod=req.method;
     res.setHeader('X-Studio-Request-Id',context.id);
     res.once('finish',()=>historyContext.run(context,()=>{
      if(res.statusCode>=400&&(!context.translationFailed||context.savingDraft))concertLog('concert.save_failed',{status:res.statusCode});
      if(context.publication==='error')concertLog('concert.publication_failed');
      concertLog('concert.response',{
       status:res.statusCode,publication:context.publication||'none',
      });
     }));
    }
    if(id && !idPattern.test(id)) throw new ApiError(400,'Registro no válido.');
    if((req.method==='PATCH')!==Boolean(id)) throw new ApiError(405,'Método no permitido.');
    const input=validate(collection,await jsonBody(req),!id);
    const data=id?input:{id:randomUUID(),status:'draft',sort:Date.now()%2147483647,...input};
    await requireWrite(s.access,collection,id?'update':'create',Object.keys(input));
    const current=id?(await upstream(config.cms,`/items/${collection}/${encodeURIComponent(id)}?fields=*`,s.access)).data:null;
    if(collection==='concerts'){
     const {date,end_date}={...current,...data};
     if(end_date!=null&&(!validDate(end_date)||!validDate(date)||end_date<date))throw new ApiError(400,'La fecha de fin debe ser válida e igual o posterior a la actuación.');
    }
    if(collection==='videos'){
     const merged={...current,...data},source=videoSourceType(merged);
     if(source==='upload'){
      const file=videoFileId(merged);if(!uuid.test(file))throw new ApiError(400,'Sube el vídeo antes de guardar.');
      await siteMedia.metadata(file,s.access);data.source_type='upload';data.video_file=file;data.youtube_id=null;
     }else{
      if(!/^[A-Za-z\d_-]{11}$/.test(merged.youtube_id||''))throw new ApiError(400,'Introduce un enlace de YouTube o sube un archivo de vídeo.');
      data.source_type='youtube';data.video_file=null;
     }
     const poster=typeof merged.image==='string'?merged.image:merged.image?.id;
     if(merged.status==='published'&&!uuid.test(poster||''))throw new ApiError(400,'Añade una fotografía de portada antes de publicar el vídeo.');
    }
    const sourceId=id||data.id;
    if(collection==='site_texts') {
     if((input.locale && input.locale!=='es') || (current && current.locale!=='es'))throw new ApiError(400,'Edita el original en español. Las otras lenguas se actualizan automáticamente.');
     if(current && ((input.key && input.key!==current.key) || (input.locale && input.locale!==current.locale)))throw new ApiError(400,'La identidad de este texto no se puede cambiar.');
     const key=current?.key||input.key;
     if(!current && !siteMap.sections.some(section=>section.fields.some(field=>field.key===key)))throw new ApiError(400,'Crea los textos desde la sección correspondiente del sitio.');
     const value=input.value??current?.value??'',status=input.status||current?.status||'draft';
     const texts=await textsFor(s.access);
     if(!current || value!==current.value || status!==current.status) {
      await guardSeoChange(s.access,{texts:[{key,value,status}]},texts,s);
      const writes=await prepareSources([{key,value,status}],texts,s.access);
      await persistTexts(writes,texts,s.access);
      return send(res,await publishSaved({data:writes.find(row=>row.locale==='es'),translatedLanguages:10},status==='published'||current?.status==='published'),id?200:201);
     }
     return send(res,{data:current});
    }
    const concert=collection==='concerts';
    const privateRecord=concert&&(!id||current?.status==='draft');
    const draftOnly=privateRecord&&(input.status??current?.status??'draft')==='draft';
    if(concert)historyContext.getStore().newOrDraft=privateRecord;
    // A private draft is never a source of public translations. Preserve access, date and SEO checks.
    async function saveDraft(fallback){
     historyContext.getStore().savingDraft=true;
     const draft=fallback?{...data,status:'draft'}:data;
     await guardSeoChange(s.access,{record:{collection,id:sourceId,data:draft}});
     const result=await upstream(config.cms,`/items/concerts${id?'/'+encodeURIComponent(id):''}`,s.access,req.method,draft);
     concertLog('concert.draft_saved',{translation:fallback?'failed':'deferred'});
     return send(res,{...result,translationDeferred:true,translationFailed:fallback},id?200:201);
    }
    if(draftOnly)return saveDraft(false);
    if(localizedFields[collection]) {
     const texts=await textsFor(s.access),status=input.status||current?.status||'draft';
     // Promotion by a status-only PATCH must also translate the stored draft fields.
     const promoting=concert&&current?.status!=='published'&&status==='published';
     const values=promoting?{...current,...input}:input;
     const sources=[];
     for(const field of localizedFields[collection]){
      const value=values[field];
      if(typeof value!=='string')continue;
      const key=recordTextKey(collection,sourceId,field);
      const bundle=texts.filter(row=>row.key===key);
      const tracked=bundle.some(row=>row.source_hash);
      const needsRepair=(promoting||tracked)&&['es',...targetLocales].some(locale=>bundle.find(row=>row.locale===locale)?.source_hash!==sourceHash(value));
      if(value!==current?.[field]||needsRepair)sources.push({key,value,status});
     }
     await guardSeoChange(s.access,{record:{collection,id:sourceId,data},texts:sources},texts,s);
     let writes;
     try{writes=await prepareSources(sources,texts,s.access);}
     catch(error){
      if(privateRecord&&historyContext.getStore().translationFailed&&(!id||Object.keys(input).some(k=>k!=='status')))return saveDraft(true);
      throw error;
     }
     // Store translations before changing their source; stale/partial bundles block publication.
     await persistTexts(writes,texts,s.access);
     if(current && input.status && input.status!==current.status) {
      const prefix=`content:${collection}:${id}:`;
      const statuses=texts.filter(row=>row.key?.startsWith(prefix)&&!writes.some(write=>write.id===row.id)).map(row=>({id:row.id,status}));
      if(statuses.length)await upstream(config.cms,'/items/site_texts',s.access,'PATCH',statuses);
     }
    }else await guardSeoChange(s.access,{record:{collection,id:sourceId,data}},undefined,s);
    const result=await upstream(config.cms,`/items/${collection}${id?'/'+encodeURIComponent(id):''}`,s.access,req.method,data);
    const saved=await publishSaved(result,(data.status||current?.status)==='published'||current?.status==='published');
    if(concert)historyContext.getStore().publication=saved.publication?.phase==='error'?'error':saved.publication?'requested':'none';
    return send(res,saved,id?200:201);
   });
   if(path==='/api/upload' && req.method==='POST') {
    await requireWrite(s.access,'directus_files','create');
    const bytes=await body(req,26*1024*1024);
    const form=await new Response(bytes,{headers:{'Content-Type':req.headers['content-type'] || ''}}).formData().catch(()=>{throw new ApiError(400,'Selecciona una fotografía.');});
    const file=form.get('file');
    try{validatePhotoFile(file);}catch(error){throw new ApiError(400,error.message);}
    if(!matchesPhotoSignature(new Uint8Array(await file.slice(0,64).arrayBuffer()),file.type))throw new ApiError(400,'El contenido no coincide con el formato de la fotografía. Exporta el original como JPG, PNG, WebP o AVIF.');
    // Directus reads metadata when it encounters the file part: send the title first.
    const upload=new FormData(); upload.set('title',file.name.replace(/\.[^.]+$/,'')); upload.set('file',file,file.name);
    return send(res,await upstream(config.cms,'/files',s.access,'POST',upload),201);
   }
   const image=path.match(/^\/api\/image\/([a-f\d-]{36})$/i);
   if(image && req.method==='GET') {
    const width=Math.min(1600,Math.max(80,Number(url.searchParams.get('w'))||640));
    const job=imageQueue.then(async()=>{
     const response=await fetch(config.cms.replace(/\/$/,'')+`/assets/${image[1]}?width=${width}&withoutEnlargement=true&format=webp&quality=82`,{headers:{Authorization:`Bearer ${s.access}`},signal:AbortSignal.timeout(60000)});
     if(!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new ApiError(404,'Imagen no disponible.');
     return {type:response.headers.get('content-type'),bytes:Buffer.from(await response.arrayBuffer())};
    });
    imageQueue=job.catch(()=>undefined);const result=await job;
    res.writeHead(200,{'Content-Type':result.type,'Cache-Control':'private, max-age=180','Vary':'Cookie'}); res.end(result.bytes); return;
   }
   const reorder=path.match(/^\/api\/reorder\/(gallery|albums|videos)$/);
   if(reorder && req.method==='POST')return contentWrite(async()=>{
    const {ids}=await jsonBody(req);
    if(!Array.isArray(ids)||ids.length>1000||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!idPattern.test(id))) throw new ApiError(400,'El orden no es válido.');
    await guardSeoChange(s.access,{reorder:{collection:reorder[1],ids}},undefined,s);
    return send(res,await publishSaved(await upstream(config.cms,`/items/${reorder[1]}`,s.access,'PATCH',ids.map((id,sort)=>({id,sort})))));
   });
   if(path==='/api/publish' && req.method==='POST')return contentWrite(async()=>{
    if(!publication&&!config.publishHook) throw new ApiError(503,'La actualización de la vista previa no está configurada.');
    // Check write permission without changing a record, including for read-only accounts.
    const permissions=await upstream(config.cms,'/permissions/me',s.access);
    const own=permissions?.data || permissions;
    if(!Object.keys(fields).some(collection=>own?.[collection]?.update?.access && own[collection].update.access!=='none')) throw new ApiError(403,'Tu cuenta no puede publicar cambios.');
    if(publication)return send(res,{ok:true,url:config.site,publication:await publication.enqueue({force:true})});
    const texts=(await textsFor(s.access)).filter(row=>row.status==='published');
    const content={};
    if(texts.some(row=>row.source_hash))for(const collection of Object.keys(localizedFields))content[collection]=(await upstream(config.cms,`/items/${collection}?limit=-1&filter[status][_eq]=published`,s.access)).data;
    try{assertTranslationsReady(texts,content);}catch{throw new ApiError(409,'Hay traducciones pendientes o desactualizadas. Vuelve a guardar el original español antes de actualizar la vista previa.');}
    const seoRules=(await seoRulesFor(s.access)).filter(rule=>rule.locked||rule.protected_keywords.length||rule.required_keywords.length);if(seoRules.length)assertSeoPublication(seoRules,siteMap.sections,await seoContentFor(s.access));
    const result=await fetch(config.publishHook,{method:'POST',signal:AbortSignal.timeout(20000)});
    if(!result.ok) throw new ApiError(502,'La vista previa no pudo actualizarse. Inténtalo de nuevo.');
    return send(res,{ok:true,url:config.preview});
   });
   if(path==='/api/arm/connect' && req.method==='POST') {
    if(!armReady()) throw new ApiError(409,'Primero hay que configurar la suscripción ARM de Nathalie.');
    const input=await jsonBody(req);
    const result=await upstream(config.crm,'/auth/login',null,'POST',{email:input.email,password:input.password});
    await crmIdentity(result.token); s.crmToken=result.token; setSession(res,s); return send(res,{ok:true});
   }
   if(path.startsWith('/api/arm/')) {
    const crmToken=await crmTokenFor(s);
    if(path.startsWith('/api/arm/mail/')){
     if(path==='/api/arm/mail/status'&&req.method==='GET')return send(res,await mail.status(s));
     if(path==='/api/arm/mail/connect'&&req.method==='POST'){const result=await mail.connect(s,await jsonBody(req));setSession(res,s);return send(res,result);}
     if(path==='/api/arm/mail/disconnect'&&req.method==='POST'){const result=await mail.disconnect(s);setSession(res,s);return send(res,result);}
     if(path==='/api/arm/mail/drafts'&&req.method==='GET')return send(res,await mail.list(s));
     if(path==='/api/arm/mail/drafts'&&req.method==='POST')return send(res,await mail.save(s,crmToken,await jsonBody(req)));
     const draftSend=path.match(/^\/api\/arm\/mail\/drafts\/([\da-f-]{36})\/send$/);
     if(draftSend&&req.method==='POST')return send(res,await mail.send(s,crmToken,draftSend[1],await jsonBody(req)));
     throw new ApiError(404,'Operación de correo no disponible.');
    }
    if(path==='/api/arm/import'&&req.method==='POST')return send(res,await arm.importContacts(crmToken,await jsonBody(req,2_000_000)));
    const match=path.match(/^\/api\/arm\/(clients|deals|tasks|pipelines)(?:\/([a-zA-Z\d_-]+))?$/);
    if(!match) throw new ApiError(404,'Recurso no disponible.');
    const [,resource,id]=match;
    return send(res,await arm.execute(crmToken,resource,id,req.method,req.method==='GET'?undefined:await jsonBody(req)));
   }
   throw new ApiError(404,'Página no encontrada.');
  }
  if(path==='/social-callback.html')res.setHeader('Referrer-Policy','no-referrer');
  if(req.method!=='GET' && req.method!=='HEAD') throw new ApiError(405,'Método no permitido.');
  const staticFiles={'/mindmap.js':'mindmap.js','/mindmap.css':'mindmap.css','/publication.js':'publication.js','/publication.css':'publication.css','/account.js':'account.js','/seo-access.js':'seo-access.js','/guide-tour.js':'guide-tour.js','/guide.js':'guide.js','/guide.css':'guide.css','/photo-data.js':'photo-data.js','/editor-guidance.js':'editor-guidance.js','/editor-guidance.css':'editor-guidance.css','/':'index.html','/index.html':'index.html','/app.js':'app.js','/media-upload.js':'media-upload.js','/video-upload.js':'video-upload.js','/video-data.js':'video-data.js','/media.css':'media.css','/visual-editor.js':'visual-editor.js','/visual-editor.css':'visual-editor.css','/seo.js':'seo.js','/seo-data.js':'seo-data.js','/seo.css':'seo.css','/reporting.js':'reporting.js','/social.js':'social.js','/social-billing.js':'social-billing.js','/social-callback.html':'social-callback.html','/social-callback.js':'social-callback.js','/style.css':'style.css','/favicon.svg':'favicon.svg','/artist.webp':'artist.webp','/logo-npc.png':'logo-npc.png'};
  const font=path.match(/^\/fonts\/([\w.-]+\.(?:ttf|txt))$/);
  const armAsset=['/arm.js','/arm-data.js','/arm.css','/contact-classification.js','/arm-classification.js','/olivia-mail.js'].includes(path)?path.slice(1):null;
  const historyAsset=['/history.js','/history.css'].includes(path)?path.slice(1):null;
  const relative=historyAsset || armAsset || (['/calendar.js','/publication.js','/publication.css'].includes(path)?path.slice(1):staticFiles[path]) || (font?'fonts/'+font[1]:null);
  if(!relative) throw new ApiError(404,'Página no encontrada.');
  let bytes;
  try{bytes=await readFile(resolve(here,'public',relative));}
  catch(error){
   if(relative==='logo-npc.png' || font) bytes=await readFile(resolve(here,'../../public',relative));
   else throw error;
  }
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.ttf':'font/ttf','.txt':'text/plain'};
  res.writeHead(200,{'Content-Type':mime[extname(relative)],'Cache-Control':historyAsset||armAsset||relative.startsWith('publication.')||['mindmap.js','mindmap.css','index.html','app.js','account.js','seo-access.js','guide-tour.js','guide.js','guide.css','photo-data.js','editor-guidance.js','editor-guidance.css','media-upload.js','video-upload.js','video-data.js','media.css','visual-editor.js','visual-editor.css','seo.js','seo-data.js','seo.css','calendar.js','reporting.js','social.js','social-billing.js','social-callback.html','social-callback.js','style.css'].includes(relative)?'no-store':'public, max-age=3600'});res.end(req.method==='HEAD'?undefined:bytes);
 }
 const server=http.createServer((req,res)=>historyContext.run({id:randomUUID()},()=>serve(req,res).catch(error=>{
  if(res.headersSent){res.end();return;}
  const status=error instanceof HistoryError || error instanceof AccountSecurityError || error instanceof SeoAccessError || error instanceof ApiError || error instanceof ReportingError || error instanceof SocialMediaError || error instanceof SiteMediaError || error instanceof ArmError || error instanceof SeoError?error.status:500;
  send(res,{error:status===500?'No se pudo completar la solicitud. Inténtalo de nuevo.':error.message,...(error instanceof ArmError&&error.savedContactId?{savedContactId:error.savedContactId}:{})},status);
 })));
 server.once('listening',()=>publication?.resume?.().catch(()=>{}));
 server.once('close',()=>publication?.stop?.());
 server.requestTimeout=15*60*1000;return server;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 const server=createStudioServer();server.listen(Number(process.env.PORT)||4380,'0.0.0.0',()=>console.log('Nathalie Studio ready.'));
}
