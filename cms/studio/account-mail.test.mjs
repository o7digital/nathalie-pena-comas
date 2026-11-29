import test from 'node:test';import assert from 'node:assert/strict';import {createAccountMailer} from './account-mail.mjs';
test('account mail uses only the fixed O7 endpoint and bound recipient',async()=>{
 const calls=[],mail=createAccountMailer({url:'https://mail.o7digitalgroup.com/nathalie-studio-mail',token:'isolated-scoped-token',email:'artist@example.test',fetcher:async(url,options)=>{calls.push({url,options});return Response.json({queued:true});}});
 await assert.rejects(mail('foreign@example.test','123456','id'),e=>e.status===400);assert.equal(calls.length,0);
 await mail('artist@example.test','123456','00000000-0000-4000-a000-000000000001');assert.equal(calls[0].options.headers.Authorization,'Bearer isolated-scoped-token');assert.deepEqual(JSON.parse(calls[0].options.body),{code:'123456',requestId:'00000000-0000-4000-a000-000000000001'});
 assert.throws(()=>createAccountMailer({url:'https://foreign.test',token:'private',email:'artist@example.test'}));
});
test('a provider failure never reports a queued verification code',async()=>{
 const mail=createAccountMailer({url:'https://mail.o7digitalgroup.com/nathalie-studio-mail',token:'isolated-scoped-token',email:'artist@example.test',fetcher:async()=>Response.json({queued:false},{status:503})});
 await assert.rejects(mail('artist@example.test','123456','00000000-0000-4000-a000-000000000001'),e=>e.status===503);
});
