import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {createStudioServer} from './server.mjs';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
async function setup(t,readOnly=false){
 const uploads=[];
 const provider=http.createServer(async(req,res)=>{
  const chunks=[];for await(const part of req)chunks.push(part);res.setHeader('Content-Type','application/json');
  if(req.url==='/auth/login')return res.end(JSON.stringify({data:{access_token:'photo-access',refresh_token:'photo-refresh',expires:900000}}));
  if(req.url.startsWith('/users/me'))return res.end(JSON.stringify({data:{id:'artist',email:'artist@example.test'}}));
  if(req.url==='/permissions/me')return res.end(JSON.stringify({data:{directus_files:{create:{access:readOnly?'none':'full',fields:['*']}}}}));
  if(req.url==='/files'){
   const form=await new Response(Buffer.concat(chunks),{headers:{'Content-Type':req.headers['content-type']}}).formData();uploads.push(form);assert.equal(req.headers.authorization,'Bearer photo-access');return res.end(JSON.stringify({data:{id:'00000000-0000-4000-a000-000000000001',type:'image/png'}}));
  }
  res.statusCode=404;res.end('{}');
 });provider.listen(0,'127.0.0.1');await once(provider,'listening');
 const server=createStudioServer({cms:'http://127.0.0.1:'+provider.address().port,secret:'isolated-photo-upload-test-secret-32-chars',secure:false});server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
 t.after(()=>{server.closeAllConnections();provider.closeAllConnections();server.close();provider.close();});
 const login=await fetch(origin+'/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:'artist@example.test',password:'test-password'})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
 async function upload(bytes=png,type='image/png',headers={Cookie:cookie,Origin:origin}){const form=new FormData();form.set('file',new File([bytes],'Artist portrait.png',{type}));return fetch(origin+'/api/upload',{method:'POST',headers,body:form});}
 return {origin,upload,uploads};
}
test('artist photo upload preserves the bytes and sends Directus metadata before the file',async t=>{
 const {upload,uploads}=await setup(t);const r=await upload();assert.equal(r.status,201);assert.equal((await r.json()).data.type,'image/png');assert.equal(uploads.length,1);assert.deepEqual([...uploads[0].keys()],['title','file']);assert.equal(uploads[0].get('title'),'Artist portrait');assert.deepEqual(Buffer.from(await uploads[0].get('file').arrayBuffer()),png);
});
test('empty photos, spoofed image content and unsupported formats are refused before storage',async t=>{
 const {upload,uploads}=await setup(t);
 for(const [bytes,type]of [[Buffer.alloc(0),'image/png'],[Buffer.from('not a photograph'),'image/jpeg'],[png,'image/heic']]){const r=await upload(bytes,type);assert.equal(r.status,400);assert.equal(typeof(await r.json()).error,'string');}
 assert.equal(uploads.length,0);
});
test('a read-only user cannot upload photos',async t=>{const {upload,uploads}=await setup(t,true);assert.equal((await upload()).status,403);assert.equal(uploads.length,0);});
test('photo uploads need an authenticated session and the Studio origin',async t=>{const {upload,uploads,origin}=await setup(t);assert.equal((await upload(png,'image/png',{Origin:origin})).status,401);assert.equal((await upload(png,'image/png',{Origin:'https://other.test'})).status,403);assert.equal(uploads.length,0);});
