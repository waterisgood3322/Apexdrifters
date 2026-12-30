import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {startServer} from '../server.mjs';
import {ai, grid, TRACKS, cleanTune, empty} from '../public/sim.mjs';

test('A released handbrake tap travels to the race server; snapshots carry authoritative drift state', {timeout:20000}, async t=>{
 const folder=await mkdtemp(join(tmpdir(),'apex-drift-'));
 const socketPath=process.platform==='win32'?null:join(folder,'race.sock');
 const server=startServer({port:0,host:'127.0.0.1',socketPath});
 const abort=new AbortController();let sse;
 t.after(async()=>{abort.abort();sse?.destroy();server.closeAllConnections();if(server.listening)await new Promise(r=>server.close(r));await rm(folder,{force:true,recursive:true});});
 await once(server,'listening');
 const ep=socketPath?{socketPath}:{host:'127.0.0.1',port:server.address().port};
 const request=(path,payload,key)=>new Promise((resolve,reject)=>{
  const input=payload===undefined?null:JSON.stringify(payload);
  const headers=input?{'content-type':'application/json','content-length':Buffer.byteLength(input)}:{};
  if(key)headers.authorization=`Bearer ${key}`;
  const req=http.request({...ep,path,method:input?'POST':'GET',headers,signal:abort.signal},resolve);
  req.on('error',reject);req.end(input??undefined);
 });
 async function post(path,payload,key,expected=200){const res=await request(path,payload,key);let data='';for await(const a of res)data+=a;assert.equal(res.statusCode,expected);return JSON.parse(data);}
 const session=await post('/api/rooms',{name:'Drift tester',settings:{map:0,laps:1,bots:0,equal:true},tune:{driftDiff:1}},null,201);
 const root=`/api/rooms/${session.room.code}`, act=(type,d={})=>post(`${root}/action`,{type,...d},session.key);
 sse=await request(`${root}/events?key=${session.key}`);assert.equal(sse.statusCode,200);
 let frame,entry,buffer='';
 sse.setEncoding('utf8');sse.on('error',()=>{});sse.on('data',s=>{
  buffer+=s;let p;while((p=buffer.indexOf('\n\n'))>=0){const event=buffer.slice(0,p);buffer=buffer.slice(p+2);const raw=event.match(/^data: (.*)$/m)?.[1];if(!raw)continue;
   if(event.startsWith('event: frame'))frame=JSON.parse(raw);
   if(event.startsWith('event: room'))entry=JSON.parse(raw).entry[0]??entry;
  }
 });
 await act('start');
 const track=TRACKS[0], proxy=grid(track,'x','proxy',cleanTune({}),0,{level:2,lane:-2.6,pace:0});
 async function until(f,max=10000){const end=Date.now()+max;while(Date.now()<end){const c=frame?.cars[0];if(c&&f(c,frame))return c;await delay(24);}assert.fail(`Timed out waiting for race frame (${frame?.ms}): ${JSON.stringify(frame?.cars[0])}`);}
 await until((_,f)=>f.ms>=0);
 assert.equal(entry.tune.driftDiff,0,'stock-parts lobbies also normalize the new differential');
 const driveEnd=Date.now()+9000;
 while(Date.now()<driveEnd){
  const c=frame.cars[0];if(c.progress>=54&&Math.hypot(c.vx,c.vz)>13)break;
  Object.assign(proxy,c);await act('input',{input:ai(proxy,track)});await delay(48);
 }
 assert.ok(Math.hypot(frame.cars[0].vx,frame.cars[0].vz)>12);
 await act('input',{input:{...empty(),hand:false,handTap:1,steer:1,driftBank:999999}});
 const tapped=await until(c=>c.handSeen===1&&c.driftLoad>.15,1000);
 assert.ok(tapped.handPulse>0);assert.equal(tapped.driftBank,0);
 assert.equal(typeof tapped.driftCombo,'number');assert.equal(typeof tapped.slip,'number');
 await act('input',{input:empty()});
 await until(c=>c.handPulse===0&&c.handSeen===1,1000);
});
