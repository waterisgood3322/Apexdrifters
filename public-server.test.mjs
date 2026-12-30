import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import http from 'node:http';
import {startServer} from '../server.mjs';
import {normalizeRoomCode,publicLobbyUrl,publicInviteUrl,roomInvite} from '../public/links.mjs';
import {eventParser,openRoomStream} from '../public/room-stream.mjs';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function waitFor(get,timeout=7000){
 const end=Date.now()+timeout;do{const v=get();if(v)return v;await pause(20);}while(Date.now()<end);throw Error('Timed out waiting for server state');
}

test('Full invite chooses the server; typed codes normalize and remain server-scoped',()=>{
 const origin=new URL('https://race.example.com/');
 assert.equal(normalizeRoomCode('  ABcd-Ef01 '),'abcdef01');
 assert.equal(normalizeRoomCode('AB12XXXX'),'');
 assert.equal(publicLobbyUrl(origin.href).href,origin.href+'?mode=multiplayer');
 assert.equal(publicLobbyUrl(origin.href,'ABCD-EF01').href,roomInvite('abcdef01',origin));
 assert.equal(publicInviteUrl('https://another.example/?room=abcd-ef01').href,'https://another.example/?room=abcdef01');
 assert.throws(()=>publicInviteUrl('https://race.example.com'),/invite code/);
 assert.throws(()=>publicLobbyUrl('http://localhost'),/public https/);
 assert.throws(()=>publicLobbyUrl('https://user:pass@race.example.com'),/without a username/);
 assert.throws(()=>publicLobbyUrl('https://race.example.com','abc'),/8-character/);
});

test('Browser room stream parses split events, reconnects, and sends a header instead of a URL credential',async()=>{
 let calls=0;const events=[];let finish;const done=new Promise(ok=>finish=ok);
 const handle=openRoomStream('/api/rooms/abcdef01/events','test-key',{
  open(){events.push('open');},event(type,value){events.push([type,value]);},retry(){events.push('retry');},closed(){events.push('closed');finish();},
 },{retryMs:10,fetcher:async (path,options)=>{
  assert.equal(path,'/api/rooms/abcdef01/events');assert.equal(options.headers.authorization,'Bearer test-key');
  if(++calls===2)return new Response('closed',{status:404});
  const chunks=[': ping\n\nevent: room\nda','ta: {"phase":"lobby"}\n','\n'];
  return new Response(new ReadableStream({start(c){for(const part of chunks)c.enqueue(new TextEncoder().encode(part));c.close();}}),{headers:{'content-type':'text/event-stream; charset=utf-8'}});
 }});
 try{await Promise.race([done,pause(900).then(()=>{throw Error('Reconnect timed out');})]);}
 finally{handle.close();}
 assert.deepEqual(events,['open',['room',{phase:'lobby'}],'retry','closed']);
});

test('Public server: HTTPS-style invite and typed code join one room, then all three players start a race', {timeout:13000},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'apex-public-http-'));
 const socketPath=process.platform==='win32'?null:join(dir,'apex.sock');
 const server=startServer({port:0,host:'127.0.0.1',socketPath,publicMode:true});
 const streams=[];t.after(async()=>{for(const res of streams)res.destroy();server.closeAllConnections();if(server.listening)await new Promise(ok=>server.close(ok));await rm(dir,{recursive:true,force:true});});
 await once(server,'listening');
 const ep=socketPath?{socketPath}:{host:'127.0.0.1',port:server.address().port};
 const request=(path,method='GET',payload=null,key='')=>new Promise((ok,bad)=>{
  const bytes=payload?Buffer.from(JSON.stringify(payload)):null,headers={host:'race.example.com'};
  if(bytes){headers['content-type']='application/json';headers['content-length']=bytes.length;}
  if(key)headers.authorization=`Bearer ${key}`;
  const req=http.request({...ep,path,method,headers},res=>ok(res));req.on('error',bad);req.end(bytes??undefined);
 });
 const call=async (...args)=>{
  const res=await request(...args),parts=[];for await(const x of res)parts.push(x);
  const text=Buffer.concat(parts).toString('utf8');let data=null;try{data=JSON.parse(text);}catch{}
  return {code:res.statusCode,text,data};
 };
 assert.equal((await call('/healthz')).text,'ok');
 assert.match((await call('/app.mjs')).text,/COPY CODE/);
 const fresh=await call('/api/rooms','POST',{name:'Creator',settings:{map:11,bots:0,laps:1}});assert.equal(fresh.code,201);assert.equal(fresh.data.room.settings.map,11);
 const owner=fresh.data, origin=new URL('https://race.example.com/');assert.equal(owner.room.listed,false);
 const code=owner.room.code, invited=publicInviteUrl(roomInvite(code,origin));
 const guestLink=await call(`/api/rooms/${invited.searchParams.get('room')}/join`,'POST',{name:'From Link'});assert.equal(guestLink.code,201);
 const humanCode=code.toUpperCase().replace(/(.{4})/,'$1-');
 const guestCode=await call(`/api/rooms/${normalizeRoomCode(humanCode)}/join`,'POST',{name:'From Code'});assert.equal(guestCode.code,201);
 assert.equal(guestLink.data.room.code,guestCode.data.room.code);assert.equal(guestCode.data.room.drivers.length,3);
 const seats=[owner,guestLink.data,guestCode.data], seen=seats.map(()=>({}));
 const old=await call(`/api/rooms/${code}/events?key=${owner.key}`);assert.equal(old.code,401);
 for(const [i,seat] of seats.entries()){
  const res=await request(`/api/rooms/${code}/events`,'GET',null,seat.key);streams.push(res);assert.equal(res.statusCode,200);
  const parse=eventParser((kind,payload)=>{seen[i][kind]=payload;});res.setEncoding('utf8');res.on('data',parse);
 }
 await waitFor(()=>seen[0].room?.drivers.every(x=>x.online));
 assert.deepEqual((await call('/api/rooms')).data.rooms,[]);
 const action=(seat,type,more={})=>call(`/api/rooms/${code}/action`,'POST',{type,...more},seat.key);
 assert.equal((await action(guestCode.data,'visibility',{listed:true})).code,409);
 assert.equal((await action(owner,'visibility',{listed:true})).code,200);
 const listed=(await call('/api/rooms')).data.rooms;
 assert.equal(listed.length,1);assert.equal(listed[0].drivers,3);assert.equal(listed[0].code,code);
 assert.deepEqual(Object.keys(listed[0]).sort(),['code','drivers','laps','map']);
 assert.equal((await action(owner,'start')).code,409);
 for(const seat of seats.slice(1))assert.equal((await action(seat,'ready',{ready:true})).code,200);
 assert.equal((await action(owner,'start')).code,200);
 await waitFor(()=>seen.every(x=>x.room?.phase==='race'&&x.frame?.cars.length===3));
 assert.deepEqual((await call('/api/rooms')).data.rooms,[]);
 await waitFor(()=>seen.every(x=>x.frame?.ms>0));
 const status=await call(`/api/rooms/${code.toUpperCase()}/join`,'POST',{name:'Late guest'});assert.equal(status.code,409);
});
