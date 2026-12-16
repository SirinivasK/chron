import {readdirSync,readFileSync,lstatSync} from 'node:fs';
import {join,relative,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export function comparePayloads(expected,actual){
 const missing=[],different=[];let files=0;
 function walk(dir){for(const entry of readdirSync(dir)){const path=join(dir,entry),name=relative(expected,path),stat=lstatSync(path);if(stat.isDirectory())walk(path);else if(stat.isFile()){files++;try{const other=join(actual,name);if(!lstatSync(other).isFile()||!readFileSync(path).equals(readFileSync(other)))different.push(name);}catch{missing.push(name);}}else throw Error('Unexpected non-regular entry in local packed artifact.');}}
 walk(expected);return {ok:files>0&&missing.length===0&&different.length===0,files,missing,different};
}
/** Read archive members to stdout: verification never extracts an input onto disk. */
export function verifyArtifact(archive,installed){
 const read=args=>{const r=spawnSync('tar',args,{maxBuffer:32*1024*1024});if(r.status!==0)throw Error('Cannot read local release archive, or a member exceeds the 32 MiB verification bound.');return r.stdout;};
 const path=resolve(archive),listing=read(['-tzf',path]).toString('utf8').split('\n').filter(Boolean);
 if(!listing.length||listing.some(name=>!name.startsWith('package/')||name.split('/').includes('..')))throw Error('Unsafe or empty local archive.');
 const verbose=read(['-tvzf',path]).toString('utf8').split('\n').filter(Boolean);
 if(verbose.some(line=>!['-','d'].includes(line[0])))throw Error('Only regular files/directories are supported in a release artifact.');
 if(!listing.includes('package/package.json'))throw Error('Release archive has no package.json.');
 const missing=[],different=[];let files=0;
 for(const name of listing){if(name.endsWith('/'))continue;files++;const relative=name.slice('package/'.length);const expected=read(['-xOzf',path,'--',name]);try{const target=join(resolve(installed),relative);if(!lstatSync(target).isFile()||!expected.equals(readFileSync(target)))different.push(relative);}catch{missing.push(relative);}}
 const result={ok:files>0&&missing.length===0&&different.length===0,files,missing,different};if(!result.ok)throw Error(`Installed payload differs from gated artifact: ${JSON.stringify(result)}`);return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{if(process.argv.length!==4)throw Error('usage: verify-artifact.mjs <local-tarball> <installed-package>');const r=verifyArtifact(process.argv[2],process.argv[3]);console.log(`All ${r.files} installed package files match the gated archive byte-for-byte.`);}catch(e){console.error(e.message);process.exitCode=1;}}
