import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {hostKit,kitName} from './host-kit.mjs';
import {makeLauncher} from './launcher-download.mjs';
import {TRACKS,DT,cleanTune,cleanInput,empty,grid,step,ai,collide,closeDrift,pack,botTune,BOT_NAMES,order} from './public/sim.mjs';

const FILES={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/app.mjs':'app.mjs','/sim.mjs':'sim.mjs','/render.mjs':'render.mjs','/audio.mjs':'audio.mjs','/links.mjs':'links.mjs','/room-stream.mjs':'room-stream.mjs'};
const MIME={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',mjs:'text/javascript; charset=utf-8'};
const token=(n=20)=>randomBytes(n).toString('hex');
const LIMIT=8, ROOMCAP=150;
const integer=(x,min,max,d)=>typeof x==='number'&&Number.isInteger(x)?Math.min(max,Math.max(min,x)):d;
function options(x={}){return {map:integer(x.map,0,TRACKS.length-1,0),laps:integer(x.laps,1,8,3),bots:integer(x.bots,0,7,4),level:integer(x.level,0,5,2),collisions:x.collisions!==false,equal:x.equal===true};}
const driverName=x=>typeof x==='string'?(x.trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e]/g,'').slice(0,22)||'Driver'):'Driver';
const fail=(code,msg)=>Object.assign(new Error(msg),{code});
function reply(res,data,code=200){res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw fail(415,'Use JSON.');
 const chunks=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>4096)throw fail(413,'Request too large.');chunks.push(chunk);}
 try{const x=JSON.parse(Buffer.concat(chunks));if(!x||typeof x!=='object'||Array.isArray(x))throw 0;return x;}catch{throw fail(400,'Invalid JSON.');}
}
const bib=c=>({id:c.id,name:c.name,tune:c.tune,bot:!!c.bot});
export function startServer({port=Number(process.env.PORT??8080),host=process.env.HOST||'0.0.0.0',socketPath=null,publicMode=process.env.APEX_PUBLIC==='1'}={}){
 const rooms=new Map(), bursts=new Map(), joins=new Map();
 const roomCap=publicMode?32:ROOMCAP;
 const roomView=r=>({code:r.code,host:r.host,listed:r.listed,settings:r.settings,phase:r.phase,drivers:[...r.players.values()].map(p=>({id:p.id,name:p.name,tune:p.tune,ready:p.ready,online:!!p.stream})),entry:r.cars.map(bib),heat:r.heat});
 const emit=(res,event,data)=>{
  if(!res||res.destroyed||res.writableEnded)return;
  if(res.writableLength>96*1024){res.destroy();return;}
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
 };
 const send=(r,event,data)=>{for(const p of r.players.values())emit(p.stream,event,data);};
 const roomPush=r=>send(r,'room',roomView(r));
 const snapshot=r=>({heat:r.heat,ms:Math.round(r.ms),cars:r.cars.map(pack),end:r.phase==='results'});
 function remove(r,p){
  r.players.delete(p.id);p.stream?.end();
  const car=r.cars.find(c=>c.id===p.id);if(car&&car.finish===null){closeDrift(car,false);car.retired=true;}
  if(r.host===p.id)r.host=r.players.keys().next().value;
  if(!r.players.size)rooms.delete(r.code);else roomPush(r);
 }
 function getPlayer(r,s){const p=[...r.players.values()].find(q=>q.key===s);if(!p)throw fail(401,'Reconnect using your invite.');return p;}
 function join(r,data){
  if(!rooms.has(r.code))throw fail(404,'Room not found. It may have closed.');
  if(r.phase!=='lobby')throw fail(409,'A heat is in progress. Ask the host to reopen the lobby.');
  if(r.players.size>=LIMIT)throw fail(409,'The room is full.');
  const p={id:token(5),key:token(),name:driverName(data.name),tune:cleanTune(data.tune),ready:false,stream:null,lastSeen:Date.now(),inputAt:0,input:empty()};
  r.players.set(p.id,p);if(!r.host)r.host=p.id;
  roomPush(r);return {key:p.key,id:p.id,room:roomView(r)};
 }
 const server=http.createServer(async(req,res)=>{
  res.setHeader('x-content-type-options','nosniff');res.setHeader('referrer-policy','no-referrer');res.setHeader('x-frame-options','SAMEORIGIN');
  res.setHeader('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'");
  try{
   const url=new URL(req.url,'http://localhost'), path=url.pathname;
   if((req.method==='GET'||req.method==='HEAD')&&path==='/healthz'){
    res.writeHead(200,{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'});
    res.end(req.method==='HEAD'?undefined:'ok');return;
   }
   if(req.method==='GET'&&path==='/api/rooms'){
    const visible=[...rooms.values()].reverse().filter(r=>r.listed&&r.phase==='lobby'&&r.players.size<LIMIT&&r.players.get(r.host)?.stream).slice(0,24);
    reply(res,{rooms:visible.map(r=>({code:r.code,drivers:r.players.size,map:r.settings.map,laps:r.settings.laps}))});return;
   }
   const launcherRoute=/^\/download\/launcher\/(windows|macos|linux)$/.exec(path);
   if((req.method==='GET'||req.method==='HEAD')&&launcherRoute){
    const {name,bytes}=await makeLauncher(launcherRoute[1]);
    res.writeHead(200,{'content-type':'application/octet-stream','content-length':bytes.length,'content-disposition':`attachment; filename="${name}"`,'cache-control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:bytes);return;
   }
   if((req.method==='GET'||req.method==='HEAD')&&path==='/download/host-kit.zip'){
    const zip=await hostKit();
    res.writeHead(200,{'content-type':'application/zip','content-length':zip.length,'content-disposition':`attachment; filename="${kitName}"`,'cache-control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:zip);return;
   }
   if(req.method==='GET'&&Object.hasOwn(FILES,path)){
    const f=FILES[path], bytes=await readFile(new URL(`public/${f}`,import.meta.url));
    res.writeHead(200,{'content-type':MIME[f.split('.').pop()],'cache-control':'no-cache'});res.end(bytes);return;
   }
   if(req.method==='POST'&&path==='/api/rooms'){
    const ip=req.socket.remoteAddress??'', now=Date.now(), b=bursts.get(ip)||{time:now,n:0};
    if(now-b.time>60000){b.time=now;b.n=0;}if(++b.n>24)throw fail(429,'Too many rooms created. Try again in a minute.');bursts.set(ip,b);
    if(rooms.size>=roomCap)throw fail(503,'Room limit reached. Try again later.');
    const d=await body(req);if(rooms.size>=roomCap)throw fail(503,'Room limit reached. Try again later.');let code;do{code=token(4);}while(rooms.has(code));
    const r={code,players:new Map(),host:null,listed:d.listed===true,settings:options(d.settings||{}),cars:[],phase:'lobby',heat:0,ms:0,lastFrame:0,startAt:0,winAt:null};
    rooms.set(code,r);reply(res,join(r,d),201);return;
   }
   if(req.method==='POST'&&/^\/api\/rooms\/[a-f0-9]{8}\/join$/i.test(path)){
    const ip=req.socket.remoteAddress??'', now=Date.now(), b=joins.get(ip)||{time:now,n:0};
    if(now-b.time>60000){b.time=now;b.n=0;}if(++b.n>60)throw fail(429,'Too many join attempts. Try again in a minute.');joins.set(ip,b);
   }
   const match=/^\/api\/rooms\/([a-fA-F0-9]{8})\/(join|events|action)$/.exec(path);
   if(!match)throw fail(404,'Not found.');
   const r=rooms.get(match[1].toLowerCase()), action=match[2];if(!r)throw fail(404,'Room not found on this server. Check which server your friend is using, or ask for their full invite link.');
   if(req.method==='POST'&&action==='join'){reply(res,join(r,await body(req)),201);return;}
   if(req.method==='GET'&&action==='events'){
    const supplied=req.headers.authorization?.replace(/^Bearer /,'')??(publicMode?null:url.searchParams.get('key'));
    const p=getPlayer(r,supplied), old=p.stream;
    res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform','x-accel-buffering':'no','connection':'keep-alive'});
    p.stream=res;p.lastSeen=Date.now();old?.end();
    res.write('retry: 1400\n\n');res.once('close',()=>{if(p.stream===res){p.stream=null;p.lastSeen=Date.now();roomPush(r);}});
    roomPush(r);if(r.phase!=='lobby')emit(res,'frame',snapshot(r));return;
   }
   if(req.method!=='POST'||action!=='action')throw fail(405,'Method not allowed.');
   const p=getPlayer(r,req.headers.authorization?.replace(/^Bearer /,'')), d=await body(req);
   if(d.type==='input'){
    if(r.phase==='race'&&Date.now()-p.inputAt>=20){p.input=cleanInput(d.input);p.inputAt=Date.now();}
   }else if(d.type==='leave'){remove(r,p);}
   else if(d.type==='ready'&&r.phase==='lobby'){p.ready=d.ready===true;roomPush(r);}
   else if(d.type==='settings'&&r.phase==='lobby'&&r.host===p.id){r.settings=options(d.settings||{});roomPush(r);}
   else if(d.type==='visibility'&&r.phase==='lobby'&&r.host===p.id){r.listed=d.listed===true;roomPush(r);}
   else if(d.type==='start'&&r.phase==='lobby'&&r.host===p.id){
    if([...r.players.values()].some(q=>!q.stream||(!q.ready&&q!==p)))throw fail(409,'Waiting for every guest to connect and ready up.');
    const t=TRACKS[r.settings.map];
    r.cars=[...r.players.values()].map((q,j)=>{
     q.input=empty();q.inputAt=0;
     return grid(t,q.id,q.name,r.settings.equal?cleanTune({...q.tune,tires:1,turbo:0,gearing:1,bias:60,driftDiff:0}):q.tune,j);
    });
    const count=Math.min(r.settings.bots,LIMIT-r.cars.length);
    for(let j=0;j<count;j++){
     const bot={level:r.settings.level,lane:r.cars.length%2===0?-2.6:2.6,pace:(j%4)*.47};
     r.cars.push(grid(t,`bot-${j}`,BOT_NAMES[j],botTune(j,r.settings.equal?0:r.settings.level),r.cars.length,bot));
    }
    r.phase='race';r.heat++;r.ms=-3400;r.startAt=performance.now()+3400;r.winAt=null;roomPush(r);send(r,'frame',snapshot(r));
   }else if(d.type==='lobby'&&r.phase==='results'&&r.host===p.id){r.phase='lobby';r.cars=[];for(const q of r.players.values())q.ready=false;roomPush(r);}
   else throw fail(409,'This action is not available now.');
   reply(res,{ok:true});
  }catch(e){if(!res.headersSent)reply(res,{error:e.code>=400&&e.code<600?e.message:'Server error.'},e.code>=400&&e.code<600?e.code:500);else res.end();}
 });
 let prev=performance.now(), acc=0, lastTrim=0;
 const tick=setInterval(()=>{
  const now=performance.now();acc=Math.min(.20,acc+(now-prev)/1000);prev=now;
  while(acc>=DT){
   acc-=DT;
   for(const r of rooms.values()){
    if(r.phase!=='race')continue;
    if(r.ms<0){r.ms=now-r.startAt;if(r.ms<0)continue;r.ms=0;}
    r.ms+=DT*1000;const t=TRACKS[r.settings.map];
    for(const c of r.cars){
     if(c.retired||c.finish!==null)continue;
     const p=r.players.get(c.id);
     const held=p?.input??{...empty(),up:c.up,down:c.down,reset:c.reset,handTap:c.handSeen};
     step(c,c.bot?ai(c,t):p&&Date.now()-p.inputAt<450?held:{...held,gas:0,brake:0,steer:0,hand:false,handTap:c.handSeen},t);
     if(c.progress>=t.len*r.settings.laps){closeDrift(c,true);c.finish=Math.round(r.ms);c.vx=0;c.vz=0;if(r.winAt===null)r.winAt=r.ms;}
    }
    if(r.settings.collisions)collide(r.cars,t);
    if(r.cars.every(c=>c.retired||c.finish!==null)||r.ms>720000||(r.winAt!==null&&r.ms-r.winAt>=60000)){
     for(const c of r.cars)if(c.finish===null){closeDrift(c,false);c.retired=true;}
     r.phase='results';roomPush(r);send(r,'frame',snapshot(r));
    }
   }
  }
  for(const r of rooms.values())if(r.phase==='race'&&now-r.lastFrame>=45){r.lastFrame=now;send(r,'frame',snapshot(r));}
  if(now-lastTrim>1000){
   lastTrim=now;const epoch=Date.now();
   for(const r of rooms.values())for(const p of r.players.values()){
    if(!p.stream&&epoch-p.lastSeen>35000)remove(r,p);
    else if(r.phase!=='race'&&p.stream&&Math.floor(now/1000)%12===0)p.stream.write(': ping\n\n');
   }
   for(const rates of [bursts,joins])for(const [ip,b] of rates)if(epoch-b.time>65000)rates.delete(ip);
  }
 },8);
 server.on('close',()=>clearInterval(tick));server.once('error',()=>clearInterval(tick));
 if(socketPath)server.listen(socketPath);else server.listen(port,host);return server;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const s=startServer();s.on('listening',()=>console.log(`APEX / AFTERDARK · http://localhost:${s.address().port}`));
 s.on('error',e=>{console.error(`Could not start Apex Afterdark: ${e.message}`);process.exitCode=1;});
}
