// Add only the optional field to the existing dev collection. No item writes.
import deployment from '../deployment.json' with {type:'json'};
const {PUBLIC_URL,DIRECTUS_URL,ADMIN_TOKEN,RAILWAY_ENVIRONMENT_ID}=process.env;
if((PUBLIC_URL||DIRECTUS_URL)!==deployment.url||!ADMIN_TOKEN||RAILWAY_ENVIRONMENT_ID!==deployment.environmentId){
 throw Error('Run with the Nathalie Directus dev service environment.');
}
async function fields(body){
 const response=await fetch(deployment.url+'/fields/concerts',{
  method:body?'POST':'GET',headers:{Authorization:'Bearer '+ADMIN_TOKEN,'Content-Type':'application/json'},
  body:JSON.stringify(body),signal:AbortSignal.timeout(20000),redirect:'error',
 });
 if(!response.ok)throw Error('Directus concerts schema HTTP '+response.status);
 return (await response.json()).data;
}
const existing=(await fields()).find(row=>row.field==='end_date');
if(!existing)await fields({field:'end_date',type:'date',schema:{is_nullable:true},meta:{interface:'datetime'}});
const end=(await fields()).find(row=>row.field==='end_date');
if(end?.type!=='date'||!end.schema?.is_nullable)throw Error('Expected a nullable concerts.end_date.');
console.log('Directus dev concerts.end_date verified. No concert items changed.');
