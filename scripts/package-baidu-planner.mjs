import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {zipSync} from 'fflate';

const folder=new URL('../extension/baidu-planner/',import.meta.url);
const files={};
for(const name of ['manifest.json','worker.js','planner.js','results.js']){
  files[name]=[new Uint8Array(readFileSync(new URL(name,folder))),{mtime:new Date(2026,0,1)}];
}
const {key}=JSON.parse(readFileSync(new URL('manifest.json',folder),'utf8'));
const id=createHash('sha256').update(Buffer.from(key,'base64')).digest('hex').slice(0,32)
  .replace(/./g,c=>String.fromCharCode(97+parseInt(c,16)));
if(!readFileSync(new URL('../components/baidu-planner.ts',import.meta.url),'utf8').includes("'"+id+"'"))
  throw Error('Chrome extension ID does not match the Payo browser bridge.');
writeFileSync(new URL('../public/payo-baidu-planner.zip',import.meta.url),zipSync(files));
