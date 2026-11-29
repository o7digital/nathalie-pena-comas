import {timingSafeEqual} from 'node:crypto';
const ARTIST_ID='be266b61-ddfd-4459-bfcf-51205dda7082';
export default {id:'studio-account-password',handler(router,{services,getSchema,env}){
 const used=new Map();
 router.post('/',async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const secret=env.STUDIO_PASSWORD_CHANGE_SECRET,id=env.STUDIO_PASSWORD_CHANGE_USER_ID,email=env.STUDIO_PASSWORD_CHANGE_EMAIL;
  if(typeof secret!=='string'||secret.length<32||id!==ARTIST_ID||!email)return res.status(503).json({error:'Account change is not configured.'});
  // Directus reserves Authorization for its own access tokens.
  const expected=Buffer.from(secret),supplied=Buffer.from(req.headers['x-studio-account-token']||'');
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return res.status(401).json({error:'Unauthorized'});
  const body=req.body;
  if(!body||Object.keys(body).some(key=>!['password','requestId'].includes(key))||typeof body.password!=='string'||body.password.trim().length<12||body.password.length>128||typeof body.requestId!=='string'||!/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(body.requestId))return res.status(400).json({error:'Invalid account change.'});
  for(const [requestId,until]of used)if(until<Date.now())used.delete(requestId);
  if(used.has(body.requestId))return res.status(409).json({error:'Request already used.'});
  if(used.size>=1000)return res.status(429).json({error:'Try again later.'});
  used.set(body.requestId,Date.now()+600000);
  try{
   const users=new services.UsersService({schema:await getSchema(),accountability:{admin:true,user:id}});
   const user=await users.readOne(id,{fields:['id','email','status']});
   if(user.id!==ARTIST_ID||user.status!=='active'||user.email.toLowerCase()!==email.toLowerCase())return res.status(403).json({error:'Artist identity does not match.'});
   await users.updateOne(id,{password:body.password});
   return res.status(204).send();
  }catch{return res.status(503).json({error:'Account change could not be completed.'});}
 });
}};
