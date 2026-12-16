#!/usr/bin/env node
import {pathToFileURL} from 'node:url';
export function evaluate(document,expectedName,expectedVersion){
 const servers=document?.server?[document]:Array.isArray(document?.servers)?document.servers:[];
 const matches=servers.filter(x=>x?.server?.name===expectedName);
 if(!matches.length)return {ok:false,reason:'missing-target',detail:'No exact case-sensitive server identity.'};
 const latest=matches.filter(x=>x?._meta?.['io.modelcontextprotocol.registry/official']?.isLatest===true);
 if(latest.length!==1)return {ok:false,reason:latest.length?'ambiguous-latest':'no-latest-flag',detail:'Exactly one latest record is required.'};
 const entry=latest[0],server=entry.server,meta=entry._meta['io.modelcontextprotocol.registry/official'];
 if(server.version!==expectedVersion)return {ok:false,reason:'stale-version',detail:`Latest is ${server.version}, expected ${expectedVersion}.`};
 if(meta.status!=='active')return {ok:false,reason:'inactive',detail:'The expected listing is not active.'};
 const packages=server.packages;
 if(!Array.isArray(packages)||packages.length!==1||packages[0].registryType!=='npm'||packages[0].identifier!=='chron-mcp'||packages[0].version!==expectedVersion||packages[0].transport?.type!=='stdio')return {ok:false,reason:'package-mismatch',detail:'npm package/version/stdio transport does not match.'};
 return {ok:true,reason:'converged',detail:`${expectedName}@${expectedVersion} active/latest with chron-mcp@${expectedVersion}.`};
}
export async function verifyRegistry(expectedName,expectedVersion,{retries=5,delayMs=10000,fetcher=fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms)),log=console.error}={}){
 if(!Number.isInteger(retries)||retries<1||retries>60||!Number.isInteger(delayMs)||delayMs<0||delayMs>30000)throw Error('Invalid retry bounds.');
 const url=`https://registry.modelcontextprotocol.io/v0.1/servers/${encodeURIComponent(expectedName)}/versions/latest`;
 let last={ok:false,reason:'unobserved',detail:'No response observed.'};
 for(let i=1;i<=retries;i++){
  try{const response=await fetcher(url,{signal:AbortSignal.timeout(10000),headers:{'Cache-Control':'no-cache'}});last=response.ok?evaluate(await response.json(),expectedName,expectedVersion):{ok:false,reason:'http-error',detail:`HTTP ${response.status}`};}
  catch{last={ok:false,reason:'request-failed',detail:'Registry request or JSON decoding failed.'};}
  if(last.ok)return last;
  log(`Registry read-back ${i}/${retries}: ${last.reason} — ${last.detail}`);
  if(i<retries)await sleep(delayMs);
 }
 throw Error(`Registry verification failed: ${last.reason}. Release is incomplete; npm may already be published.`);
}
async function main(){const [name,version,...rest]=process.argv.slice(2);if(!name||!version)throw Error('usage: registry-readback-verify.mjs <name> <version> [--retries N] [--delay-ms N]');const option=(flag,fallback)=>rest.includes(flag)?Number(rest[rest.indexOf(flag)+1]):fallback;const result=await verifyRegistry(name,version,{retries:option('--retries',5),delayMs:option('--delay-ms',10000)});console.log(result.detail);}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
