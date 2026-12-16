import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function validateRelease(pkg, server, repository) {
  const problems=[];
  const normalize=url=>typeof url==='string'?url.replace(/\.git$/,'').replace(/\/$/,''):'';
  if(!/^\d+\.\d+\.\d+$/.test(pkg?.version??''))problems.push('Release version must be stable x.y.z; review/prerelease candidates cannot enter this workflow.');
  if(pkg?.name!=='chron-mcp'||pkg?.mcpName!=='io.github.SirinivasK/chron')problems.push('Unexpected npm package or case-sensitive MCP identity.');
  if(server?.name!==pkg?.mcpName||server?.version!==pkg?.version)problems.push('Server identity/version does not match npm metadata.');
  if(normalize(pkg?.repository?.url)!=='https://github.com/SirinivasK/chron'||normalize(server?.repository?.url)!==normalize(pkg?.repository?.url))problems.push('Canonical public repository identity does not match.');
  if(server?.packages?.length!==1||server.packages[0].registryType!=='npm'||server.packages[0].identifier!==pkg?.name||server.packages[0].version!==pkg?.version||server.packages[0].transport?.type!=='stdio')problems.push('Registry package/version/transport is not the expected npm stdio package.');
  if(repository!==undefined&&repository!=='SirinivasK/chron')problems.push('GitHub OIDC must run in SirinivasK/chron, not the private development namespace.');
  return problems;
}
export function validatePublished(pkg,published){return published?.name===pkg.name&&published?.version===pkg.version&&published?.mcpName===pkg.mcpName?[]:['Published npm identity/version/mcpName does not match this release.'];}
export async function checkPublished(pkg,fetcher=fetch){const response=await fetcher(`https://registry.npmjs.org/${pkg.name}/${pkg.version}?t=${Date.now()}`,{signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error(`npm metadata unavailable: HTTP ${response.status}`);const errors=validatePublished(pkg,await response.json());if(errors.length)throw Error(errors.join(' '));const latest=await fetcher(`https://registry.npmjs.org/${pkg.name}/latest?t=${Date.now()}`,{signal:AbortSignal.timeout(15000)});if(!latest.ok||validatePublished(pkg,await latest.json()).length)throw Error('npm latest does not match this release; refusing a stale mirror publish.');}
export async function main(args=process.argv.slice(2)){
 const pkg=JSON.parse(readFileSync('package.json','utf8')),server=JSON.parse(readFileSync('server.json','utf8'));
 const errors=validateRelease(pkg,server,args.includes('--mirror')?(process.env.GITHUB_REPOSITORY??''):undefined);if(errors.length)throw Error(errors.join('\n'));
 if(args.includes('--npm'))await checkPublished(pkg);
 console.log(`Release identity validated: ${pkg.mcpName}@${pkg.version}`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
