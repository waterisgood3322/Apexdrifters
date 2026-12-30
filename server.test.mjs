import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import http from 'node:http';
import {Readable} from 'node:stream';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {startServer} from '../server.mjs';
import {TRACKS,cleanTune,grid,ai} from '../public/sim.mjs';
const full=process.env.APEX_FULL_RACE==='1';
async function feed(root,p){
 const abort=new AbortController(), r=await root(`/api/rooms/${p.room.code}/events?key=${p.key}`,{signal:abort.signal});
 assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/event-stream/);
 const list=[];let latest={};
 const parse=(async()=>{let carry='';try{for await(const s of r.body.pipeThrough(new TextDecoderStream())){
  carry+=s;let i;while((i=carry.indexOf('\n\n'))>=0){const chunk=carry.slice(0,i);carry=carry.slice(i+2);const m=/^event: (.+)\ndata: (.+)$/.exec(chunk);if(m){const obj=JSON.parse(m[2]);latest[m[1]]=obj;list.push({event:m[1],obj});}}}
 }catch(e){if(!abort.signal.aborted)throw e;}})();
 async function until(event,f,timeout=4000){const time=Date.now();for(;;){const n=list.find(x=>x.event===event&&f(x.obj));if(n)return n.obj;if(Date.now()-time>timeout)throw new Error(`No expected ${event}; latest: ${JSON.stringify(latest[event])?.slice(0,450)}`);await sleep(20);}}
 return {abort,parse,latest,until};
}
test('Served client, invite path, two network drivers, host settings and synchronized race state', {timeout:full?100000:12000}, async(t)=>{
 const socketPath=process.platform==='win32'?null:join(tmpdir(),`apex-test-${randomUUID()}.sock`);
 const s=startServer({host:'127.0.0.1',port:0,socketPath});await once(s,'listening');const sockets=[];
 const get=(path,options={})=>new Promise((resolve,reject)=>{
  const route=socketPath?{socketPath}:{hostname:'127.0.0.1',port:s.address().port};
  const r=http.request({...route,path,method:options.method??'GET',headers:options.headers,signal:options.signal},m=>{
   const text=async()=>{const all=[];for await(const x of m)all.push(x);return Buffer.concat(all).toString('utf8');};
   resolve({status:m.statusCode,headers:{get:k=>m.headers[k]},get body(){return Readable.toWeb(m);},text,json:async()=>JSON.parse(await text())});
  });r.on('error',reject);r.end(options.body);
 });
 t.after(async()=>{for(const f of sockets)f.abort.abort();s.closeAllConnections();s.close();await Promise.all(sockets.map(f=>f.parse));});
 const post=async(path,data,token)=>{const r=await get(path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},body:JSON.stringify(data)});return {status:r.status,data:await r.json()};};
 const hostBuild=cleanTune({car:0,turbo:2,tires:2}), guestBuild=cleanTune({car:1,paint:'#2288ff',turbo:2,tires:2});
 const host=await post('/api/rooms',{name:'Host',tune:hostBuild,settings:{map:2,bots:7,laps:8}});assert.equal(host.status,201);
 const hp=host.data, prefix=`/api/rooms/${hp.room.code}`;assert.match(hp.room.code,/^[a-f0-9]{8}$/);
 const page=await get(`/?room=${hp.room.code}`);assert.equal(page.status,200);assert.match(await page.text(),/STORY MODE/);
 for(const path of ['app.mjs','sim.mjs','render.mjs','audio.mjs','style.css']){const asset=await get(`/${path}`);assert.equal(asset.status,200);assert.ok((await asset.text()).length>200);}
 const hf=await feed(get,hp);sockets.push(hf);
 const guest=await post(`${prefix}/join`,{name:'Guest',tune:guestBuild});assert.equal(guest.status,201);const gp=guest.data;
 const gf=await feed(get,gp);sockets.push(gf);
 const act=(p,type,d={})=>post(`${prefix}/action`,{type,...d},p.key);
 await hf.until('room',a=>a.drivers.length===2&&a.drivers.every(p=>p.online));
 assert.equal((await act(gp,'settings',{settings:{laps:7}})).status,409);
 assert.equal((await act(hp,'start')).status,409);
 assert.equal((await act(hp,'settings',{settings:{map:0,bots:1,laps:1,level:1,collisions:false,equal:true}})).status,200);
 const set=await gf.until('room',a=>a.settings.laps===1);assert.deepEqual(set.settings,{map:0,bots:1,laps:1,level:1,collisions:false,equal:true});
 assert.equal((await act(gp,'ready',{ready:true})).status,200);
 await hf.until('room',a=>a.drivers.some(p=>p.id===gp.id&&p.ready));
 assert.equal((await act(hp,'start')).status,200);
 const heat=await hf.until('room',a=>a.phase==='race');const other=await gf.until('room',a=>a.phase==='race');assert.deepEqual(heat.entry,other.entry);assert.equal(heat.entry.length,3);assert.equal(heat.entry[2].bot,true);assert.equal(heat.entry[1].tune.turbo,0);assert.equal(heat.entry[1].tune.paint,'#2288ff');
 const f0=await hf.until('frame',f=>f.ms<0);assert.equal(f0.cars[0].progress,-7);
 const pins=heat.entry.slice(0,2).map((p,k)=>grid(TRACKS[0],p.id,p.name,p.tune,k,{level:3,lane:k%2?2.6:-2.6,pace:k*.30}));
 const start=Date.now(), seconds=full?82:5.7;
 while(Date.now()-start<seconds*1000){
  const h=hf.latest.frame;if(h?.end)break;
  await Promise.all([hp,gp].map((p,k)=>{
   const car=pins[k], v=h?.cars.find(q=>q.id===p.id);if(v)Object.assign(car,v);
   return act(p,'input',{input:ai(car,TRACKS[0])});
  }));
  if(!full&&h?.ms>=700&&h.cars.slice(0,2).every(c=>Math.hypot(c.vx,c.vz)>1.3))break;
  await sleep(57);
 }
 const moves=f=>f.ms>=500&&f.cars.slice(0,2).every(c=>Math.hypot(c.vx,c.vz)>1.0&&c.progress>-6.9);
 await hf.until('frame',moves,2000);await gf.until('frame',moves,2000);
 if(full){const h=await hf.until('frame',f=>f.end,1000),g=await gf.until('frame',f=>f.end,1000);assert.deepEqual(h,g);assert.ok(h.cars.every(c=>c.finish!==null&&!c.retired));assert.equal((await act(hp,'lobby')).status,200);await gf.until('room',r=>r.phase==='lobby'&&r.heat===1);}
 assert.equal((await act(hp,'leave')).status,200);await gf.until('room',a=>a.host===gp.id&&a.drivers.length===1);
});
