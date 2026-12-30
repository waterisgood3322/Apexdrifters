import {readFile} from 'node:fs/promises';
import {deflateRawSync} from 'node:zlib';

export const kitName='Apex-Afterdark-Public-Server.zip';
// Explicit package allowlist: never include user files, configuration, or server state.
export const kitEntries=Object.freeze([
 'README.md','PUBLIC-SERVER.md','render.yaml','Dockerfile','package.json','server.mjs','host-kit.mjs','launch.mjs','launcher-download.mjs',
 'Start Multiplayer.cmd','Start Multiplayer.command','Start Multiplayer.sh',
 'public/index.html','public/style.css','public/app.mjs','public/audio.mjs','public/render.mjs','public/sim.mjs','public/links.mjs','public/room-stream.mjs',
 'test/sim.test.mjs','test/server.test.mjs','test/render.test.mjs','test/drift.test.mjs','test/drift-network.test.mjs','test/quick-start.test.mjs','test/launcher-download.test.mjs','test/public-server.test.mjs','test/circuit-update.test.mjs','test/cinema-garage.test.mjs',
]);
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 for(let bit=0;bit<8;bit++)i=i&1?(i>>>1)^0xedb88320:i>>>1;
 return i>>>0;
});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=(c>>>8)^crcTable[(c^b)&255];return (c^0xffffffff)>>>0;}

// Standard ZIP local headers, matching central directory and EOCD. ASCII filenames;
// DEFLATE uses Node's built-in zlib so the host needs no zip utility or npm packages.
export async function packHostKit(){
 const source=await Promise.all(kitEntries.map(async rel=>[rel,await readFile(new URL(rel,import.meta.url))]));
 const data=[], index=[];let offset=0, directoryBytes=0;
 for(const [rel,bytes] of source){
  const name=Buffer.from(`apex-afterdark/${rel}`), packed=deflateRawSync(bytes), crc=crc32(bytes);
  const local=Buffer.alloc(30), central=Buffer.alloc(46);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);
  local.writeUInt16LE(33,12);local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(bytes.length,22);local.writeUInt16LE(name.length,26);
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(0x0314,4);
  local.copy(central,6,4,28); // version needed through filename length
  const executable=rel.endsWith('.sh')||rel.endsWith('.command');
  central.writeUInt32LE(((executable?0o100755:0o100644)<<16)>>>0,38);central.writeUInt32LE(offset,42);
  data.push(local,name,packed);index.push(central,name);
  offset+=local.length+name.length+packed.length;directoryBytes+=central.length+name.length;
 }
 const eocd=Buffer.alloc(22);eocd.writeUInt32LE(0x06054b50);eocd.writeUInt16LE(source.length,8);eocd.writeUInt16LE(source.length,10);
 eocd.writeUInt32LE(directoryBytes,12);eocd.writeUInt32LE(offset,16);
 return Buffer.concat([...data,...index,eocd]);
}
let kit;
export function hostKit(){
 if(!kit)kit=packHostKit().catch(e=>{kit=undefined;throw e;});
 return kit;
}
