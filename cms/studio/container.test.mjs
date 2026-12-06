import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,cp,mkdir,rm,symlink,stat,glob} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,basename,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

test('the files packaged by Docker boot the Studio, serve health and resume publication once',async t=>{
 const root=fileURLToPath(new URL('../../',import.meta.url));
 const image=await mkdtemp(join(tmpdir(),'nathalie-studio-container-'));
 t.after(()=>rm(image,{recursive:true,force:true}));
 const dockerfile=await readFile(new URL('./Dockerfile',import.meta.url),'utf8');
 let workdir='/';
 for(const line of dockerfile.split('\n')){
  const [instruction,...args]=line.trim().split(/\s+/);
  if(instruction==='WORKDIR')workdir=posix.resolve(workdir,args[0]);
  if(instruction!=='COPY')continue;
  const sources=args.filter(arg=>!arg.startsWith('--chown=')),destination=sources.pop();
  const target=join(image,posix.resolve(workdir,destination).slice(1));
  for(const pattern of sources){
   let count=0;
   for await(const source of glob(pattern,{cwd:root})){
    count++;const input=resolve(root,source),directory=(await stat(input)).isDirectory();
    const output=directory||!destination.endsWith('/')?target:join(target,basename(source));
    await mkdir(resolve(output,'..'),{recursive:true});await cp(input,output,{recursive:true});
   }
   assert(count,`Docker COPY source is missing: ${pattern}`);
  }
 }
 const packaged=join(image,workdir.slice(1));
 // Dependencies are installed separately by npm ci in the image. Keep the
 // application files isolated so imports cannot fall back to the checkout.
 await symlink(join(root,'node_modules'),join(packaged,'node_modules'),'dir');
 await promisify(execFile)(process.execPath,['--input-type=module','-e',`
  import assert from 'node:assert/strict';
  import {once} from 'node:events';
  import {createStudioServer} from './server.mjs';
  let resumes=0;
  const server=createStudioServer({cms:'http://unused.test',secret:'isolated-container-health-secret-32-characters',publication:{resume:async()=>{resumes++;},stop(){}}});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
   const base='http://127.0.0.1:'+server.address().port;
   assert.deepEqual(await(await fetch(base+'/health')).json(),{ok:true});
   assert.equal((await fetch(base+'/')).status,200);
   assert.equal((await fetch(base+'/calendar.js')).status,200);
   assert.equal(resumes,1);
  }finally{server.closeAllConnections();server.close();}
 `],{cwd:packaged,env:{PATH:process.env.PATH},timeout:15000});
});
