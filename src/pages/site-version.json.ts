import {readContent} from '../lib/cms';
import {publicationFields,publicationRevision} from '../../cms/studio/publication-data.mjs';

export async function GET(){
 const entries=await Promise.all(Object.keys(publicationFields).map(async collection=>[collection,await readContent(collection)] as const));
 const revision=entries.every(([,rows])=>rows!==null)?publicationRevision(Object.fromEntries(entries)):null;
 return new Response(JSON.stringify({schemaVersion:1,revision,builtAt:new Date().toISOString(),deployment:process.env.VERCEL_URL||null}),{
  headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'},
 });
}
