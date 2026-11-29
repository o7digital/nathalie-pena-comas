import deployment from '../deployment.json' with {type:'json'};
const base=process.env.DIRECTUS_URL||process.env.PUBLIC_URL,token=process.env.ADMIN_TOKEN;
if(base!==deployment.url||!token)throw Error('Use the Nathalie Directus administrator environment.');
async function api(path,method='GET',body){
 const response=await fetch(base+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error(`Publication setup ${method} ${path.split('?')[0]}: ${response.status}`);return (await response.json()).data;
}
const collection='studio_publication',collections=await api('/collections');
if(!collections.some(row=>row.collection===collection))await api('/collections','POST',{collection,schema:{},meta:{hidden:true,icon:'publish',note:'Private website publication outbox. No public or Website build access.'},fields:[
 {field:'id',type:'string',schema:{is_primary_key:true,is_nullable:false,max_length:100}},
 {field:'state',type:'json',schema:{is_nullable:false},meta:{special:['cast-json']}},
]});
const policies=await api('/policies?limit=-1'),policy=policies.find(row=>row.name==='Nathalie Studio'&&!row.admin_access);
if(!policy)throw Error('The restricted Studio policy is required.');
const permissions=await api('/permissions?limit=-1');
for(const action of ['read','create','update'])if(!permissions.some(row=>row.policy===policy.id&&row.collection===collection&&row.action===action))await api('/permissions','POST',{policy:policy.id,collection,action,permissions:{},validation:{},fields:['*']});
const publicPolicies=policies.filter(row=>row.name==='Website build').map(row=>row.id);
if((await api('/permissions?limit=-1')).some(row=>row.collection===collection&&(!row.policy||publicPolicies.includes(row.policy))))throw Error('Publication state must stay private.');
console.log('Private publication outbox is ready. No website content changed.');
