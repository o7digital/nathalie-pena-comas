// Add a read-only journal connector on Nathalie's dev CMS. No content writes.
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import deployment from '../deployment.json' with {type:'json'};
import {historyCollections} from './history.mjs';
const base=process.env.PUBLIC_URL||process.env.DIRECTUS_URL,admin=process.env.ADMIN_TOKEN;
if(base!==deployment.url||!admin||process.env.RAILWAY_ENVIRONMENT_NAME&&process.env.RAILWAY_ENVIRONMENT_NAME!=='dev')throw Error('Use the Nathalie Directus dev administrator environment.');
async function api(path,method='GET',body){
 const r=await fetch(base+path,{method,headers:{Authorization:`Bearer ${admin}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error(`History setup ${method} ${path.split('?')[0]}: HTTP ${r.status}`);
 return (await r.json()).data;
}
function save(service,key,value){
 const result=spawnSync('railway',['variable','set',key,'--stdin','--project',deployment.projectId,'--environment','dev','--service',service,'--skip-deploys','--json'],{input:value,encoding:'utf8'});
 if(result.status!==0)throw Error('Could not configure '+service+'/'+key);
 console.log('Configured',service,key);
}
const configured=spawnSync('railway',['variable','list','--project',deployment.projectId,'--environment','dev','--service','studio','--json'],{encoding:'utf8'});
if(configured.status!==0)throw Error('Could not read the Studio configuration.');
const currentVariables=JSON.parse(configured.stdout);
if(currentVariables.STUDIO_ORIGIN!==deployment.studioUrl)throw Error('Unexpected Studio origin.');
const collections=await api('/collections');
for(const name of Object.keys(historyCollections)){
 const row=collections.find(c=>c.collection===name);if(!row)throw Error('Required tracked collection is missing: '+name);
 if(row.meta?.accountability!=='all')await api('/collections/'+name,'PATCH',{meta:{accountability:'all'}});
}
const policies=await api('/policies?limit=-1');let policy=policies.find(p=>p.name==='Studio history reader');
if(policy&&(policy.admin_access||policy.app_access))throw Error('History reader must be a restricted service policy.');
if(!policy)policy=await api('/policies','POST',{name:'Studio history reader',icon:'history',admin_access:false,app_access:false});
// RevisionsService limits revisions to collections this connector can read.
// The Studio API applies its own allowlist too. No user/account access is granted.
const definitions={...historyCollections,directus_activity:[],directus_revisions:[]};
const permissions=await api('/permissions?limit=-1');
for(const p of permissions.filter(p=>p.policy===policy.id)){
 if(p.action!=='read'||!Object.hasOwn(definitions,p.collection))throw Error('Unexpected permission on history reader; review before continuing.');
}
for(const collection of Object.keys(definitions)){
 const current=permissions.find(p=>p.policy===policy.id&&p.collection===collection&&p.action==='read');
 const body={policy:policy.id,collection,action:'read',permissions:{},fields:['*']};
 if(current)await api('/permissions/'+current.id,'PATCH',body);else await api('/permissions','POST',body);
}
const roles=await api('/roles?limit=-1');let role=roles.find(r=>r.name==='Studio history reader');
if(!role)role=await api('/roles','POST',{name:'Studio history reader',icon:'history',policies:[{policy:policy.id}]});
const access=await api('/access?limit=-1&filter[role][_eq]='+role.id);
if(access.some(a=>a.policy!==policy.id))throw Error('History reader role must not have other policies.');
const users=await api('/users?limit=-1&filter[first_name][_eq]=Studio%20history%20reader&fields=id,role,status');
if(users.length>1)throw Error('Multiple journal connectors found; review before continuing.');
let user=users[0];
if(user&&(user.role!==role.id||user.status!=='active'))throw Error('Existing journal connector has an unexpected role or status.');
// Directus masks tokens on reads. Reuse Railway's working credential instead.
let token=currentVariables.STUDIO_HISTORY_TOKEN;
if(!user){token=randomBytes(32).toString('hex');user=await api('/users','POST',{first_name:'Studio history reader',role:role.id,status:'active',token});}
else if(!/^[a-f\d]{64}$/.test(token||'')){token=randomBytes(32).toString('hex');await api('/users/'+user.id,'PATCH',{token});}
const check=await fetch(base+'/activity?limit=1&fields=id',{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(30000)});
if(!check.ok)throw Error('Journal connector authentication failed; existing credential was not exposed.');
save('studio','STUDIO_HISTORY_TOKEN',token);
const authors=await api('/users?limit=-1&fields=id,first_name,last_name,email');
save('studio','STUDIO_HISTORY_ACTORS',JSON.stringify({...JSON.parse(currentVariables.STUDIO_HISTORY_ACTORS||'{}'),...Object.fromEntries(authors.map(u=>[u.id,{name:[u.first_name,u.last_name].filter(Boolean).join(' ')||u.email||'Cuenta CMS',email:u.email||null}]))}));
// Keep activities/revisions even if someone enables retention for other logs.
save('directus','ACTIVITY_RETENTION','false');save('directus','REVISIONS_RETENTION','false');
console.log('Read-only history is configured. Existing content and journal records were preserved.');
