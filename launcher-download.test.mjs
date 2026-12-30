import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import http from 'node:http';
import {makeLauncher,launcherNames} from '../launcher-download.mjs';
import {kitEntries} from '../host-kit.mjs';
import {startServer} from '../server.mjs';

const b64=source=>[...source.matchAll(/^(?:::|#)APEX_DATA ([A-Za-z0-9+/=]+)\r?$/gm)].map(m=>m[1]).join('');
const textOf=f=>f.bytes.toString('utf8');
const bootstrap=(source,os)=>{
 if(os==='windows')return source.match(/^"%APEX_NODE%" --input-type=commonjs -e "([^"\r\n]+)" "%~f0"\r?$/m)?.[1];
 return source.match(/<<'APEX_BOOTSTRAP'\n([\s\S]*?)\nAPEX_BOOTSTRAP\n/)?.[1];
};

test('Each download carries the full known project, with a runnable Node bootstrap and matching checksum',async t=>{
 const temp=await mkdtemp(join(tmpdir(),'apex-launch-test-'));
 t.after(()=>rm(temp,{recursive:true,force:true}));
 const expected=await Promise.all(kitEntries.map(async rel=>[rel,await readFile(new URL('../'+rel,import.meta.url),'utf8')]));
 for(const [os,name] of Object.entries(launcherNames)){
  const f=await makeLauncher(os), src=textOf(f);assert.equal(f.name,name);
  const payload=Buffer.from(b64(src),'base64'), sha=createHash('sha256').update(payload).digest('hex');
  const code=bootstrap(src,os);assert.ok(code&&code.includes(sha));
  assert.deepEqual(JSON.parse(gunzipSync(payload).toString('utf8')),expected);
  const path=join(temp,name);await writeFile(path,f.bytes);
  const check=os==='windows'?spawnSync(process.execPath,['--input-type=commonjs','-e',code,path,'--verify-only'],{encoding:'utf8'}):spawnSync(process.execPath,['--input-type=commonjs','-',path,'--verify-only'],{input:code,encoding:'utf8'});
  assert.equal(check.status,0,check.stderr);assert.match(check.stdout,/No server was started/);
  const corrupted=src.replace(/^(?:::|#)APEX_DATA ([A-Za-z0-9+/=])/m,line=>line.slice(0,-1)+(line.at(-1)==='A'?'B':'A'));
  await writeFile(path,corrupted);
  const fail=spawnSync(process.execPath,['--input-type=commonjs','-e',code,path,'--verify-only'],{encoding:'utf8'});
  assert.equal(fail.status,1);assert.match(fail.stderr,/incomplete or damaged/);
  if(os==='windows'){
   assert.ok(src.split('\r\n').every(line=>line.length<8000));
   assert.ok(src.indexOf('exit /b 1')<src.indexOf('\r\n::APEX_DATA '));
  }else assert.ok(src.startsWith('#!/bin/sh\n'));
 }
});

test('Hosted Multiplayer links deliver three distinct attachments', {timeout:10000}, async t=>{
 const dir=await mkdtemp(join(tmpdir(),'apex-launch-http-'));
 const socketPath=process.platform==='win32'?null:join(dir,'apex.sock');
 const s=startServer({port:0,host:'127.0.0.1',socketPath});
 t.after(async()=>{s.closeAllConnections();if(s.listening)await new Promise(r=>s.close(r));await rm(dir,{recursive:true,force:true});});
 await once(s,'listening');
 const endpoint=socketPath?{socketPath}:{host:'127.0.0.1',port:s.address().port};
 const get=(path,method='GET')=>new Promise((ok,bad)=>{
  const q=http.request({...endpoint,path,method},reply=>{const a=[];reply.on('data',b=>a.push(b));reply.on('error',bad);reply.on('end',()=>ok({status:reply.statusCode,headers:reply.headers,bytes:Buffer.concat(a)}));});
  q.on('error',bad);q.end();
 });
 const app=(await get('/app.mjs')).bytes.toString('utf8');
 for(const [os,name] of Object.entries(launcherNames)){
  const route='/download/launcher/'+os;assert.ok(app.includes(route));
  const actual=await get(route);assert.equal(actual.status,200);
  assert.equal(actual.headers['content-disposition'],`attachment; filename="${name}"`);
  assert.deepEqual(actual.bytes,(await makeLauncher(os)).bytes);
  const h=await get(route,'HEAD');assert.equal(Number(h.headers['content-length']),actual.bytes.length);assert.equal(h.bytes.length,0);
 }
 assert.equal((await get('/download/launcher/other')).status,404);
});
