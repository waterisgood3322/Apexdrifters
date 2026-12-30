import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import http from 'node:http';
import {makeLaunchLinks,startLocal} from '../launch.mjs';
import {launchLanHints,roomInvite} from '../public/links.mjs';
import {startServer} from '../server.mjs';

const room='a1289bcd';
test('Launcher targets the lobby, LAN copies point at the actual chosen port, and public invites stay public',()=>{
 const {url,lan}=makeLaunchLinks({address:'0.0.0.0',port:8082},{
  wifi:[{address:'192.168.6.11',internal:false}],vpn:[{address:'100.65.4.8',internal:false}],lo:[{address:'127.0.0.1',internal:true}],external:[{address:'198.51.100.8',internal:false}]});
 const page=new URL(url);
 assert.equal(page.searchParams.get('mode'),'multiplayer');assert.equal(page.hostname,'localhost');assert.equal(page.port,'8082');
 assert.deepEqual(lan,['http://192.168.6.11:8082/?mode=multiplayer','http://100.65.4.8:8082/?mode=multiplayer']);
 assert.deepEqual(launchLanHints(page),['192.168.6.11','100.65.4.8']);
 assert.equal(roomInvite(room,page,'192.168.6.11'),`http://192.168.6.11:8082/?room=${room}`);
 assert.equal(roomInvite(room,page,''),`http://localhost:8082/?room=${room}`);
 assert.equal(roomInvite(room,new URL('https://races.example:8443/#lan=192.168.6.11'),'192.168.6.11'),`https://races.example:8443/?room=${room}`);
 assert.deepEqual(launchLanHints(new URL('http://localhost:8080/#lan=evil.example&lan=10.0.00.1&lan=1.1.1.1')),[]);
});

test('A busy default port is retried; an explicit port can be honored without fallback',async()=>{
 const tries=[];
 const start=({port})=>{tries.push(port);const fake=new EventEmitter();queueMicrotask(()=>port===8080?fake.emit('error',Object.assign(new Error('busy'),{code:'EADDRINUSE'})):fake.emit('listening'));return fake;};
 await startLocal({start});assert.deepEqual(tries,[8080,8081]);
 await assert.rejects(startLocal({start,fallback:false}),{code:'EADDRINUSE'});
 await assert.rejects(startLocal({port:70000,start}),/PORT/);
});

test('Web lobby serves an installable host kit; host and guest can create and join the same room',{timeout:10000},async t=>{
 const folder=await mkdtemp(join(tmpdir(),'apex-quick-'));
 const socketPath=process.platform==='win32'?null:join(folder,'srv.sock');
 const s=startServer({port:0,host:'127.0.0.1',socketPath});
 t.after(async()=>{s.closeAllConnections();if(s.listening)await new Promise(r=>s.close(r));await rm(folder,{recursive:true,force:true});});
 await once(s,'listening');
 const ep=socketPath?{socketPath}:{host:'127.0.0.1',port:s.address().port};
 const req=(path,method='GET',payload)=>new Promise((resolve,reject)=>{
  const body=payload?JSON.stringify(payload):null,headers=body?{'content-type':'application/json','content-length':Buffer.byteLength(body)}:{};
  const r=http.request({...ep,path,method,headers},res=>{const a=[];res.on('data',b=>a.push(b));res.on('error',reject);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(a)}));});
  r.on('error',reject);r.end(body??undefined);
 });
 const index=await req('/?mode=multiplayer');assert.equal(index.status,200);assert.match(index.body.toString(),/MULTIPLAYER/);
 const app=await req('/app.mjs');assert.match(app.body.toString(),/DOWNLOAD HOST KIT/);assert.match(app.body.toString(),/JOIN INVITED ROOM/);
 const links=await req('/links.mjs');assert.equal(links.status,200);
 const kit=await req('/download/host-kit.zip');assert.equal(kit.status,200);assert.match(kit.headers['content-disposition'],/Apex-Afterdark-Public-Server\.zip/);
 assert.equal(kit.body.readUInt32LE(0),0x04034b50);assert.ok(kit.body.includes(Buffer.from('apex-afterdark/Start Multiplayer.command')));
 const head=await req('/download/host-kit.zip','HEAD');assert.equal(Number(head.headers['content-length']),kit.body.length);assert.equal(head.body.length,0);
 const h=await req('/api/rooms','POST',{name:'Host',tune:{driftDiff:1},settings:{bots:0}});assert.equal(h.status,201);
 const host=JSON.parse(h.body);
 const g=await req(`/api/rooms/${host.room.code}/join`,'POST',{name:'Friend'});assert.equal(g.status,201);
 const guest=JSON.parse(g.body);assert.equal(guest.room.code,host.room.code);assert.equal(guest.room.drivers.length,2);
});
