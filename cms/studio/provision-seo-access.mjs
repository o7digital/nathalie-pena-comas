// Set only a dedicated SEO step-up credential on Nathalie Studio dev.
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {hashSeoPassword} from './seo-access.mjs';
const project='1601ae79-f088-42ca-b8d9-0700627bb4c3',origin='https://studio-dev-4236.up.railway.app';
const variables=JSON.parse(execFileSync('railway',['variable','list','--project',project,'--environment','dev','--service','studio','--json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
if(variables.STUDIO_ORIGIN!==origin||!variables.STUDIO_ARTIST_USER_ID||!variables.STUDIO_ARTIST_EMAIL)throw Error('Use only the configured Nathalie Studio dev artist.');
const path=resolve(process.env.STUDIO_SEO_CREDENTIAL_FILE||resolve(homedir(),'.local/share/nathalie-studio/seo-superuser-access.json'));
if(!process.argv.includes('--apply')){console.log('Verified Nathalie Studio dev. Use --apply to create its dedicated SEO password and a private local handoff file.');process.exit(0);}
let record;
try{const info=await stat(path);if(info.mode&0o077)throw Error('The credential file must be private.');record=JSON.parse(await readFile(path,'utf8'));if(record.studio!==origin||record.username!=='nathalie'||!record.passwordHash||!record.seoPassword)throw Error('Unexpected SEO credential handoff file.');}catch(e){if(e.code!=='ENOENT')throw e;}
if(variables.STUDIO_SEO_PASSWORD_HASH&&variables.STUDIO_SEO_PASSWORD_HASH!==record?.passwordHash)throw Error('A different SEO credential is already configured. It was not changed.');
if(!record){const password='SEO-'+randomBytes(18).toString('base64url');record={studio:origin,username:'nathalie',seoPassword:password,passwordHash:await hashSeoPassword(password),createdAt:new Date().toISOString(),note:'Dedicated SEO access, separate from the Studio login. Unlocks the current session for 15 minutes.'};await mkdir(dirname(path),{recursive:true,mode:0o700});await writeFile(path,JSON.stringify(record,null,2)+'\n',{mode:0o600,flag:'wx'});}
if(variables.STUDIO_SEO_PASSWORD_HASH!==record.passwordHash)execFileSync('railway',['variable','set','STUDIO_SEO_PASSWORD_HASH','--stdin','--project',project,'--environment','dev','--service','studio','--skip-deploys','--json'],{input:record.passwordHash,encoding:'utf8',stdio:['pipe','pipe','pipe']});
console.log('Dedicated SEO password configured on Studio dev. Private handoff file:',path);
