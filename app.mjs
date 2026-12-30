import {TRACKS,CARS,FILM_BUILDS,CHAPTERS,STOCK,DT,DRIFT_LINK,angle,at,clamp,mix,locate,cleanTune,empty,grid,step,ai,botTune,collide,closeDrift,order,BOT_NAMES} from './sim.mjs';
import {Renderer} from './render.mjs';
import {EngineAudio} from './audio.mjs';
import {launchLanHints,roomInvite,normalizeRoomCode} from './links.mjs';
import {openRoomStream} from './room-stream.mjs';

const $=id=>document.getElementById(id), esc=x=>String(x).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[k]);
const saveKey='apex-afterdark-profile-1', prices=[0,1000,2200];
const fmt=ms=>{ms=Math.max(0,Math.round(ms));return `${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;};
const ordinal=n=>n===1?'1ST':n===2?'2ND':n===3?'3RD':`${n}TH`;
const money=n=>`${n.toLocaleString('en-US')} CR`;
const pts=n=>Math.floor(Math.max(0,n??0)).toLocaleString('en-US');
const settingsDefault={map:0,laps:3,bots:4,level:2,collisions:true,equal:false};
const choose=values=>values.map(([v,l,on])=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`).join('');
const select=(scope,id,label,list,value)=>`<label class="field"><span>${label}</span><select data-${scope}="${id}">${choose(list.map((x,i)=>Array.isArray(x)?[x[0],x[1],x[0]===value]:[i,x,i===value]))}</select></label>`;
const check=(scope,id,label,on)=>`<label class="check"><input type="checkbox" data-${scope}="${id}" ${on?'checked':''}> ${label}</label>`;
const btn=(id,txt,cls='',extra='')=>`<button class="btn ${cls}" data-action="${id}" ${extra}>${txt}</button>`;
const back=`<button class="back" data-action="home">← MAIN MENU</button>`;
const base=(label,title,sub,html)=>`<div class="side">${back}<div class="eyebrow">${label}</div><h1 class="page-title">${title}</h1>${sub?`<p class="intro muted">${sub}</p>`:''}${html}</div>`;
function profile(){
 let s;try{s=JSON.parse(localStorage.getItem(saveKey))||{};}catch{s={};}
 const owned=[true,...[1,2].map(i=>s.owned?.[i]===true)];
 const active=Number.isInteger(s.active)&&owned[s.active]?s.active:0;
 const num=(v,def=0)=>Number.isFinite(v)?Math.max(0,Math.round(v)):def;
 return {active,owned,credits:num(s.credits,350),cleared:CHAPTERS.map((_,i)=>s.cleared?.[i]===true),best:CHAPTERS.map((_,i)=>num(s.best?.[i])),name:typeof s.name==='string'?s.name.slice(0,22):'Rookie',tunes:CARS.map((_,i)=>cleanTune({...STOCK,...(s.tunes?.[i]??FILM_BUILDS[i].look),car:i}))};
}
const state=profile(), tune=()=>state.tunes[state.active];
function save(){try{localStorage.setItem(saveKey,JSON.stringify(state));}catch{}renderHeader();}
const unlocked=i=>i===0||state.cleared[i-1];
let screen='home',chapter=CHAPTERS.findIndex((_,i)=>unlocked(i)&&!state.cleared[i]), selectedCar=state.active,orbit=0;
if(chapter<0)chapter=0;
const quickSettings={map:9,laps:2,bots:4,level:2};
const audio=new EngineAudio();
let renderer, graphicsError='', toastTimer, lastFocus=null, dialogKind='', run=null, view=0, acc=0, last=performance.now(), time=0, hudClock=0;
let session=null, room=null, stream=null, connected=false, flight=false, inputRTT=0, inputSend=0, loading=false, settings={...settingsDefault};
const params=new URLSearchParams(location.search);let joinHint=normalizeRoomCode(params.get('room'));
let listThisRoom=false, publicRooms=[], listing='idle';
const lanHosts=launchLanHints(location);let inviteLan=lanHosts[0]??'';
const keys=new Set();const touches=new Map();let seq=empty(), gamepadHeld=new Set();
const blockedKeys=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','KeyQ','KeyE','KeyR','KeyC','KeyF','Escape']);
function standardPad(){try{return document.hidden?null:[...(navigator.getGamepads?.()||[])].find(p=>p?.mapping==='standard');}catch{return null;}}
function readInput(){
 const down=(...a)=>a.some(k=>keys.has(k)||[...touches.values()].some(x=>x.code===k));
 const gp=standardPad();
 const axis=gp?.axes[0]??0, analog=Math.abs(axis)>.12?Math.sign(axis)*(Math.abs(axis)-.12)/.88:0, b=(n)=>gp?.buttons[n]?.value??0;
 const digital=+down('KeyD','ArrowRight')-+down('KeyA','ArrowLeft');
 return {gas:Math.max(+down('KeyW','ArrowUp'),b(7)),brake:Math.max(+down('KeyS','ArrowDown'),b(6)),steer:digital||analog,hand:down('Space')||b(0)>.5,handTap:seq.handTap,up:seq.up,down:seq.down,reset:seq.reset};
}
function pollGamepad(){
 const p=standardPad();
 if(!p){gamepadHeld.clear();return;}
 for(const [i,code] of [[5,'KeyE'],[4,'KeyQ'],[3,'KeyR'],[2,'KeyC'],[0,'Space']]){const pressed=p.buttons[i]?.pressed;if(pressed&&!gamepadHeld.has(i)&&!dialogKind)oneKey(code);if(pressed)gamepadHeld.add(i);else gamepadHeld.delete(i);}
}
function clearKeys(){keys.clear();for(const t of touches.values())t.el.classList.remove('held');touches.clear();}
function oneKey(code){if(code==='Space')seq.handTap++;if(code==='KeyE')seq.up++;if(code==='KeyQ')seq.down++;if(code==='KeyR')seq.reset++;if(code==='KeyC')camera();}
function toast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3100);}
function renderHeader(){const c=CARS[state.active];$('balance').textContent=money(state.credits);$('hero-car').textContent=c.name.toUpperCase();$('hero-spec').textContent=`${c.layout} / ${tune().turbo>0?'TURBO SPEC':'STREET SPEC'}`;}
function changeScreen(view){
 if(screen!==view){$(screen).hidden=true;screen=view;$(screen).hidden=false;document.body.dataset.screen=view;$(screen).scrollTop=0;}
 if(view==='story')renderStory();if(view==='quick')renderQuick();if(view==='garage'){selectedCar=state.active;renderGarage();}if(view==='online'){renderOnline();if(!session)refreshPublicRooms();}renderHeader();
}
function showModal(kind,tag,title,body){
 if($('modal').hidden)lastFocus=document.activeElement;
 dialogKind=kind;const d=$('dialog');d.innerHTML=`<div class="eyebrow">${tag}</div><h2 id="modal-title">${title}</h2>${body}`;$('modal').hidden=false;$('app').inert=true;d.focus();clearKeys();
}
function closeModal(){if($('modal').hidden)return;$('modal').hidden=true;$('app').inert=false;dialogKind='';if(lastFocus?.isConnected&&!lastFocus.closest('[hidden]'))lastFocus.focus({preventScroll:true});lastFocus=null;}
function renderStory(){
 const c=CHAPTERS[chapter],t=TRACKS[c.map], clear=state.cleared.filter(Boolean).length;
 const cards=CHAPTERS.map((x,i)=>`<button class="chapter ${chapter===i?'selected':''}" ${unlocked(i)?'':'disabled'} data-action="chapter" data-i="${i}"><small>${String(i+1).padStart(2,'0')} / ${state.cleared[i]?'CLEAR':unlocked(i)?'OPEN':'LOCKED'}</small><b>${x.name}</b></button>`).join('');
 $('story').innerHTML=base('01 / STORY MODE','THE MIDNIGHT RUN','Earn a place in Mara’s crew. Each race sets a tougher pace or a higher finish requirement.',`<div class="chapter-grid">${cards}</div><article class="panel"><div class="section-head"><div><span class="kicker">CHAPTER 0${chapter+1} / ${t.name.toUpperCase()}</span><h3>${c.name}</h3></div><span class="pill on">${clear} / 6 CLEAR</span></div><p class="story-copy muted">${c.story}</p><div class="info-row"><span class="pill">${c.laps} LAPS</span><span class="pill">${c.bots+1} DRIVERS</span><span class="pill">GOAL: ${ordinal(c.goal)} OR BETTER</span><span class="pill on">${money(c.reward)}</span></div>${state.best[chapter]?`<p class="callout">Your best finish time: ${fmt(state.best[chapter])}</p>`:''}<p class="callout">Solo Practice is a good place to try the handbrake and link drifts without traffic.</p><div class="button-row">${btn('launch-story','ENTER RACE ↗','primary')}${btn('practice','SOLO PRACTICE')}</div></article>`);
}
function previewCircuit(t){
 const x=t.p.map(p=>p.x),z=t.p.map(p=>p.z),xmin=Math.min(...x),zmin=Math.min(...z);
 const w=Math.max(...x)-xmin,h=Math.max(...z)-zmin,scale=Math.min(220/w,95/h);
 const pos=p=>[(122+(p.x-xmin-w*.5)*scale).toFixed(1),(57-(p.z-zmin-h*.5)*scale).toFixed(1)];
 const route=t.p.filter((_,i)=>i%3===0).map(pos).map(p=>p.join(',')).join(' '),[cx,cy]=pos(t.p[0]);
 return `<svg class="circuit-preview" viewBox="0 0 244 114" role="img" aria-label="${esc(t.name)} circuit outline"><polygon points="${route}" class="circuit-shadow"/><polygon points="${route}" class="circuit-line"/><circle cx="${cx}" cy="${cy}" r="4" class="circuit-grid"/></svg>`;
}
function renderQuick(){
 const q=quickSettings,t=TRACKS[q.map];
 const trackLabels=TRACKS.map(x=>x.name+(x.generated?' · Generated':''));
 $('quick').innerHTML=base('04 / FREE PLAY','QUICK RACE','All 12 circuits are available immediately. Race bots or switch them off for solo drift practice.',`<article class="panel"><div class="section-head"><div><span class="kicker">${esc(t.district)}</span><h3>${esc(t.name)}</h3></div><span class="pill">${(t.len/1000).toFixed(2)} KM</span></div><div class="field-grid">${select('quick','map','CIRCUIT',trackLabels,q.map)}${select('quick','laps','LAPS',Array.from({length:8},(_,i)=>[i+1,`${i+1} ${i===0?'lap':'laps'}`]),q.laps)}${select('quick','bots','AI OPPONENTS',Array.from({length:8},(_,i)=>[i,i===0?'Off · Solo drift practice':`${i} ${i===1?'bot':'bots'}`]),q.bots)}${select('quick','level','AI PACE',['Rookie','Street','Sport','Pro','Elite','Legend'],q.level)}</div><p class="callout">${esc(t.tag)}</p>${previewCircuit(t)}<div class="button-row">${btn('start-quick',q.bots?'START QUICK RACE ↗':'START PRACTICE ↗','primary')}${btn('random-track','RANDOM GENERATED CIRCUIT')}</div></article>`);
}
function renderGarage(){
 const i=selectedCar,t=state.tunes[i],c=CARS[i],film=FILM_BUILDS[i],owned=state.owned[i];
 const cars=CARS.map((x,j)=>`<button class="car-choice ${i===j?'selected':''}" data-action="car" data-i="${j}"><small>${state.active===j?'ACTIVE':state.owned[j]?'OWNED':money(prices[j])}</small><b>${x.name}</b></button>`).join('');
 $('garage').innerHTML=base('03 / GARAGE','THE GARAGE','Story and multiplayer use your active build. Changes to owned cars save automatically.',`<div class="garage-spacer" aria-hidden="true"></div><div class="car-selector">${cars}</div><div class="panel"><div class="section-head"><div><span class="kicker">CHASSIS ${String(i+1).padStart(2,'0')}</span><h3>${c.name}</h3></div><span class="pill ${state.active===i?'on':''}">${state.active===i?'ACTIVE':owned?'OWNED':'FOR SALE'}</span></div><p class="muted garage-copy">${c.blurb}</p><div class="info-row garage-tags"><span class="pill">${c.layout}</span><span class="pill">${c.mass} KG</span></div><div class="button-row">${!owned?btn('buy',`BUY &amp; EQUIP · ${money(prices[i])}`,'primary',state.credits>=prices[i]?'':'disabled'):state.active!==i?btn('equip','EQUIP THIS BUILD','primary'):''}${btn('orbit','ROTATE VIEW ↻')}</div></div><div class="panel film-card" style="--film:${film.look.paint}"><div class="film-stamp"><span class="kicker">CINEMA GARAGE / 0${i+1}</span><h3>${film.name}</h3></div><p class="muted garage-copy">${film.note}</p><div class="button-row">${btn('apply-film','APPLY MOVIE LOOK','primary',owned?'':'disabled')}</div><p class="callout">Paint, graphics, rims and underglow only. Your performance tune stays put.</p></div><fieldset ${owned?'':'disabled'}><div class="panel"><span class="kicker">EXTERIOR</span><div class="field-grid"><label class="field"><span>BODY PAINT</span><input type="color" data-tune="paint" value="${t.paint}"></label><label class="field"><span>ACCENT PAINT</span><input type="color" data-tune="trim" value="${t.trim}"></label>${select('tune','livery','LIVERY',['Clean','Twin stripes','Offset stripe','Side slash','Sunset lightning','Neon street','Muscle pinstripe'],t.livery)}${select('tune','rims','WHEELS',['Chrome five','Graphite split','Bronze mesh','Deep dish'],t.rims)}${select('tune','glow','UNDERGLOW',['Off','Ice blue','Acid lime','Ultraviolet','Ruby red'],t.glow)}</div>${check('tune','wing','Rear wing (adds stability and drag)',t.wing)}</div><div class="panel"><span class="kicker">PERFORMANCE</span><div class="field-grid">${select('tune','tires','TIRES',['Vintage','Street sport','Track compound'],t.tires)}${select('tune','turbo','TURBO',['Stock','Stage 1','Stage 2'],t.turbo)}${select('tune','gearing','FINAL DRIVE',['Short','Balanced','Long'],t.gearing)}<label class="field"><span id="bias-label">FRONT BRAKE BIAS · ${t.bias}%</span><input type="range" min="48" max="72" value="${t.bias}" data-tune="bias"></label>${select('tune','driftDiff','REAR DIFFERENTIAL',['Street','Drift LSD'],t.driftDiff)}</div><p class="callout">Drift LSD keeps the rear loose under throttle. Rear-wheel-drive cars are easier to keep sideways.</p>${check('tune','manual','Manual transmission (Q / E)',t.manual)}</div></fieldset>`)+`<div class="garage-tag"><span>STUDIO PREVIEW · CINEMA GARAGE</span><strong>${c.name}</strong><span>${c.layout} / ${c.mass} KG</span></div>`;
}
function settingsHtml(s,enabled){return `<fieldset ${enabled?'':'disabled'}><div class="field-grid">${select('setting','map','CIRCUIT',TRACKS.map(x=>x.name),s.map)}${select('setting','laps','LAPS',Array.from({length:8},(_,i)=>[i+1,`${i+1} ${i===0?'lap':'laps'}`]),s.laps)}${select('setting','bots','AI OPPONENTS',Array.from({length:8},(_,i)=>[i,i===0?'Off':`${i} ${i===1?'bot':'bots'}`]),s.bots)}${select('setting','level','AI PACE',['Rookie','Street','Sport','Pro','Elite','Legend'],s.level)}</div><p class="map-note" id="map-note">${TRACKS[s.map].tag}</p>${check('setting','collisions','Car-to-car contact',s.collisions)}${check('setting','equal','Stock performance parts (chassis choice still applies)',s.equal)}</fieldset>`;}
const formatCode=value=>normalizeRoomCode(value).toUpperCase();
function renderDirectory(){
 const node=$('public-directory');if(!node)return;
 const list=publicRooms.map(r=>`<li><span><b>${esc(TRACKS[r.map]?.name??'Race lobby')}</b><small>${r.drivers} / 8 drivers · ${r.laps} ${r.laps===1?'lap':'laps'}</small></span>${btn('public-join','JOIN ↗','',`data-code="${esc(r.code)}" ${loading?'disabled':''}`)}</li>`).join('');
 const placeholder=listing==='loading'?'Checking for rooms…':listing==='error'?'Could not load the room list. You can still try a link or code.':'No listed rooms are open. Create one or join by invite.';
 node.innerHTML=`<div class="section-head"><span class="kicker">OPEN ROOMS ON THIS SERVER</span><button class="btn" data-action="public-refresh" ${listing==='loading'?'disabled':''}>REFRESH</button></div>${list?`<ul class="public-list">${list}</ul>`:`<p class="callout">${placeholder}</p>`}`;
}
async function refreshPublicRooms(){
 if(listing==='loading')return;listing='loading';renderDirectory();
 try{
  const res=await fetch('/api/rooms',{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error('Room list unavailable');
  const data=await res.json();
  publicRooms=(Array.isArray(data.rooms)?data.rooms:[]).slice(0,24).filter(r=>r&&normalizeRoomCode(r.code)&&Number.isInteger(r.drivers)&&r.drivers>0&&r.drivers<8&&Number.isInteger(r.map)&&Number.isInteger(r.laps));
  listing='ready';
 }catch{publicRooms=[];listing='error';}
 if(screen==='online'&&!session)renderDirectory();
}
function renderOnline(){
 if(screen!=='online')return;
 if(!session||!room){
  const invite=!!normalizeRoomCode(joinHint), disabled=loading?'disabled':'', serverLabel=esc(location.host||location.hostname||'Current server');
  $('online').innerHTML=base('02 / MULTIPLAYER',invite?'JOIN YOUR FRIEND':'ONLINE MULTIPLAYER',invite?'This link chose the server and filled in the code. Enter your name and select Join.':'Create or join a room on this server. Nobody needs to run a local launcher.',`<div class="panel online-form"><p class="server-badge"><span>SERVER</span> ${serverLabel}</p><div class="field-grid"><label class="field"><span>DRIVER NAME</span><input id="driver-name" maxlength="22" value="${esc(state.name)}" autocomplete="nickname"></label><label class="field"><span>INVITE CODE</span><input id="join-code" maxlength="9" value="${esc(joinHint.toUpperCase())}" placeholder="Example: A1B2C3D4" autocomplete="off" spellcheck="false" ${invite?'':'aria-describedby="code-hint"'}></label></div><div class="button-row">${invite?btn('join','JOIN INVITED ROOM ↗','primary',disabled)+btn('create','CREATE A ROOM','',disabled):btn('create','CREATE ROOM ↗','primary',disabled)+btn('join','JOIN BY CODE','',disabled)}</div><p class="callout" id="code-hint">Codes work on the server that created them. The full invite link opens the right server automatically.</p></div><details class="panel setup-options"><summary class="kicker">ROOM SETTINGS</summary>${settingsHtml(settings,true)}<label class="check"><input id="new-public-room" type="checkbox" ${listThisRoom?'checked':''}> List my new room so anyone on this server can join</label></details><div class="panel" id="public-directory"></div><details class="panel setup-options"><summary class="kicker">SERVER OPERATOR TOOLS</summary><p class="muted">Set up a shared public server from the Host Kit. Local launchers are only for optional LAN testing.</p><div class="button-row"><a class="btn kit-link" href="/download/host-kit.zip" download="Apex-Afterdark-Public-Server.zip">DOWNLOAD HOST KIT ↓</a></div><div class="launcher-row"><a class="btn kit-link" href="/download/launcher/windows" download="Apex-Afterdark-Lobby-Windows.cmd">WINDOWS ↓</a><a class="btn kit-link" href="/download/launcher/macos" download="Apex-Afterdark-Lobby-macOS.sh">MACOS ↓</a><a class="btn kit-link" href="/download/launcher/linux" download="Apex-Afterdark-Lobby-Linux.sh">LINUX ↓</a></div></details>`);
  renderDirectory();return;
 }
 const host=room.host===session.id, me=room.drivers.find(x=>x.id===session.id), others=room.drivers.filter(x=>x.id!==room.host);
 if(!me){disconnect(false);toast('This room session expired.');renderOnline();return;}
 const eligible=connected&&room.drivers.every(x=>x.online)&&others.every(x=>x.ready);
 const drivers=room.drivers.map((x,i)=>`<li><i>${String(i+1).padStart(2,'0')}</i><strong>${esc(x.name)}${x.id===session.id?' (YOU)':''}</strong><span>${!x.online?'RECONNECTING':x.id===room.host?'HOST':x.ready?'READY':'NOT READY'}</span></li>`).join('');
 const local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
 const addresses=local&&lanHosts.length?`<label class="field invite-address"><span>INVITE ADDRESS</span><select id="invite-address">${choose([...lanHosts.map(ip=>[ip,`Same network · ${ip}`,ip===inviteLan]),['','This computer only',!inviteLan]])}</select></label>`:'';
 const inviteNote=local?(inviteLan?'This link only reaches players on the same network.':'This link only works on this computer. Use a public server for internet play.'):'Share either the link or the code. If sharing the code, make sure your friend opens this same server.';
 const phase=room.phase==='results'?'RESULTS':connected?'LOBBY OPEN':'RECONNECTING';
 const actions=room.phase==='results'?(host?btn('reopen','REOPEN LOBBY ↗','primary',connected?'':'disabled'):'<span class="callout">Waiting for the host to reopen the lobby.</span>'):host?btn('start','START RACE ↗','primary',eligible?'':'disabled'):btn('ready',me.ready?'CANCEL READY':'READY UP ↗','primary',connected?'':'disabled');
 $('online').innerHTML=base('02 / MULTIPLAYER',room.listed?'LISTED ROOM':'FRIENDS ROOM','Send an invite or let people join from the server’s list.',`<div class="panel"><div class="section-head"><div><span class="kicker">INVITE CODE</span><h3 class="room-code">${esc(formatCode(room.code))}</h3></div><span class="pill ${connected?'on':''}">${phase}</span></div><ul class="driver-list">${drivers}</ul><div class="room-meta"><span class="callout">${room.drivers.length} / 8 drivers · ${Math.min(room.settings.bots,8-room.drivers.length)} bots</span></div><div class="button-row">${btn('copy','COPY INVITE LINK','primary')}${btn('copy-code','COPY CODE')}</div>${addresses}<p id="invite-note" class="callout"${inviteNote?'':' hidden'}>${inviteNote}</p><div class="button-row">${actions}${btn('leave','LEAVE ROOM','danger')}</div></div><div class="panel"><span class="kicker">${host?'HOST SETTINGS':'HOST SETTINGS / READ ONLY'}</span>${settingsHtml(room.settings,host&&room.phase==='lobby'&&connected)}<label class="check"><input id="current-public-room" type="checkbox" ${room.listed?'checked':''} ${host&&room.phase==='lobby'&&connected?'':'disabled'}> List this room on the server</label></div>`);
}
async function req(path,data,key){
 const response=await fetch(path,{method:'POST',headers:{'content-type':'application/json',...(key?{authorization:`Bearer ${key}`}:{})},body:JSON.stringify(data)});
 const j=await response.json().catch(()=>null);if(!response.ok||!j)throw new Error(j?.error||`Server did not respond (${response.status}).`);return j;
}
const action=(type,d={})=>session?req(`/api/rooms/${session.code}/action`,{type,...d},session.key):Promise.reject(new Error('Room is not connected.'));
const inviteUrl=code=>roomInvite(code,location,inviteLan);
function disconnect(notify=true){if(notify&&session)action('leave').catch(()=>{});stream?.close();stream=null;session=null;room=null;connected=false;flight=false;}
function connect(p){
 disconnect();session={key:p.key,id:p.id,code:p.room.code};const active=session;room=p.room;inputRTT=0;
 stream=openRoomStream(`/api/rooms/${room.code}/events`,active.key,{
  open(){if(session!==active)return;connected=true;renderOnline();},
  retry(){if(session!==active)return;connected=false;renderOnline();},
  closed(){if(session!==active)return;disconnect(false);if(run?.online){run=null;closeModal();changeScreen('online');}else renderOnline();toast('Room connection closed. Join again using the invite.');},
  event(type,data){if(session!==active)return;
   if(type==='room'){room=data;if(room.phase==='race'&&run?.heat!==room.heat)beginOnline(room);if(room.phase==='lobby'&&run?.online){run=null;closeModal();changeScreen('online');}renderOnline();}
   if(type==='frame'&&run?.online&&data.heat===run.heat)readFrame(data);
  },
 });
 renderOnline();
}
async function join(create){
 if(loading)return;
 const name=$('driver-name').value.trim()||'Rookie', typed=$('join-code').value.trim(), code=normalizeRoomCode(typed);
 state.name=name;joinHint=typed;save();if(!create&&!code){toast('Enter the 8-character invite code.');return;}
 loading=true;renderOnline();
 try{const p=await req(create?'/api/rooms':`/api/rooms/${code}/join`,{name,tune:tune(),settings,listed:create&&listThisRoom});if(screen==='online'){connect(p);joinHint='';}else req(`/api/rooms/${p.room.code}/action`,{type:'leave'},p.key).catch(()=>{});}
 catch(e){toast(e.message);}finally{loading=false;renderOnline();}
}
async function copyInvite(asCode=false){
 if(!room)return;
 const value=asCode?formatCode(room.code):inviteUrl(room.code), label=asCode?'Invite code':'Invite link';
 try{if(!navigator.clipboard)throw 0;await navigator.clipboard.writeText(value);toast(`${label} copied.`);}
 catch{showModal('copy','ONLINE ROOM',`COPY ${label.toUpperCase()}`,`<p class="muted">Select and copy the ${asCode?'code':'link'}, then share it with your friends.</p><div class="field"><input id="invite-copy" value="${esc(value)}" readonly aria-label="${label}"></div><div class="button-row">${btn('close','DONE','primary')}</div>`);$('invite-copy').focus();$('invite-copy').select();}
}
function beginLocal(practice=false,quick=false){
 if(!renderer)return toast(graphicsError||'WebGL is required.');
 const c=quick?quickSettings:CHAPTERS[chapter],t=TRACKS[c.map], cars=[grid(t,'you',state.name,tune(),0)];
 if(!practice)for(let j=0;j<c.bots;j++){const slot=j+1,b={level:c.level,lane:slot%2?2.6:-2.6,pace:(j%4)*.47};cars.push(grid(t,`bot-${j}`,!quick&&c.level===5&&j===1?'MARA':!quick&&c.level===5&&j===0?'GHOST':BOT_NAMES[j],botTune(j,c.level),slot,b));}
 run={online:false,practice,quick,chapter,t,cars,driver:cars[0],laps:quick?c.laps:practice?2:c.laps,ms:-3400,rank:cars,winAt:null,lapBest:null,lapFrom:0,lapSeen:0,done:false};
 startScreen(practice?'PRACTICE':quick?'QUICK RACE':'STORY / CHAPTER '+String(chapter+1).padStart(2,'0'),practice?'Free Run':quick?'Quick Race':c.name);
}
function beginOnline(r){
 if(!renderer){toast(graphicsError||'WebGL is required.');return;}
 const t=TRACKS[r.settings.map], cars=r.entry.map((x,i)=>grid(t,x.id,x.name,x.tune,i,x.bot?{level:r.settings.level,lane:i%2?2.6:-2.6,pace:0}:null));
 const driver=cars.find(x=>x.id===session?.id);if(!driver)return;
 run={online:true,heat:r.heat,t,cars,driver,laps:r.settings.laps,ms:-3400,targetMS:-3400,rank:cars,collisions:r.settings.collisions,frameAt:performance.now(),hasFrame:false,done:false};
 startScreen(`ONLINE / ${r.code.toUpperCase()}`,'Online Heat');
}
function startScreen(mode,title){
 closeModal();clearKeys();seq=empty();view=0;acc=0;hudClock=0;renderer.cam=null;renderer.resetDriftFX();changeScreen('race');
 $('race-mode').textContent=mode;$('race-title').textContent=title;$('race-track').textContent=run.t.name.toUpperCase();$('map-label').textContent=run.t.district;$('cam-label').textContent='01';
 $('race-hint').textContent=run.driver.tune.manual?'WASD / ARROWS · DRIVE　 TAP SPACE · DRIFT ENTRY　 Q / E · SHIFT　 R · RECOVER':'WASD / ARROWS · DRIVE　 TAP SPACE · DRIFT ENTRY　 C · CAMERA　 R · RECOVER';
 run.mini=drawMapBase(run.t);drawHUD();
}
function readFrame(frame){
 const now=performance.now(),r=run, first=!r.hasFrame;r.hasFrame=true;r.frameAt=now;r.targetMS=frame.ms;
 if(first||Math.abs(frame.ms-r.ms)>225||frame.end)r.ms=frame.ms;
 for(const s of frame.cars){
  const c=r.cars.find(x=>x.id===s.id);if(!c)continue;
  if(c===r.driver){
   r.driftServer=s;
   const resetChanged=s.reset!==c.serverReset&&c.serverReset!==undefined;c.serverReset=s.reset;
   if(first||frame.ms<0||frame.end||s.finish!==null||s.retired||resetChanged||Math.hypot(c.x-s.x,c.z-s.z)>10){Object.assign(c,s);c.correct=null;}
   else{
    const copy={...c,...s};const n=clamp(Math.round((inputRTT*.5+20)/16.67),1,6),i=dialogKind?{...empty(),up:s.up,down:s.down,reset:s.reset}:readInput();
    // Prediction uses the same tire model as the server; offsets are eased between network snapshots.
    for(let k=0;k<n;k++)step(copy,{...i,up:s.up,down:s.down,reset:s.reset},r.t);
    c.correct=copy;
   }
  }else if(first||frame.ms<0||s.retired||s.finish!==null||Math.hypot(c.x-s.x,c.z-s.z)>24){Object.assign(c,s);c.target=null;}
  else{c.target=s;c.targetAt=now;Object.assign(c,{finish:s.finish,retired:s.retired,gear:s.gear,rpm:s.rpm,steer:s.steer,braking:s.braking,impact:s.impact,slide:s.slide,slip:s.slip,driftLoad:s.driftLoad,driftActive:s.driftActive});}
 }
 r.rank=order(frame.cars.map(s=>({...s,name:r.cars.find(c=>c.id===s.id)?.name??'Driver'})));
 if(frame.end&&!r.done){r.done=true;showResults();}
}
function advance(r,i,dt){
 if(r.done)return;
 if(r.online){
  if(!r.hasFrame)return;
  const now=performance.now(), target=r.targetMS+Math.min(180,now-r.frameAt);
  r.ms+=dt*1000;r.ms=mix(r.ms,target,dt*7.5);
  if(r.ms>=0&&r.targetMS>=-70){step(r.driver,i,r.t);const c=r.driver,p=c.correct;if(p&&!c.retired&&c.finish===null){
   const f=dt*9;for(const k of ['x','z','vx','vz','progress'])c[k]+=clamp(p[k]-c[k],-2.5,2.5)*f;
   c.a=angle(c.a+angle(p.a-c.a)*f);c.yaw=mix(c.yaw,p.yaw,f);c.driftLoad=mix(c.driftLoad,p.driftLoad,f*.32);if((!c.tune.manual||seq.up===p.up&&seq.down===p.down)&&c.gear!==p.gear)c.gear=p.gear;
   step(p,{...i,up:p.up,down:p.down,reset:p.reset},r.t);
  }}
  for(const c of r.cars){const s=c.target;if(!s||c.finish!==null||c.retired)continue;const f=1-Math.exp(-dt*16),ahead=clamp((now-c.targetAt)/1000,0,.17);c.x=mix(c.x,s.x+s.vx*ahead,f);c.z=mix(c.z,s.z+s.vz*ahead,f);c.a=angle(c.a+angle(s.a+s.yaw*ahead-c.a)*f);c.progress=mix(c.progress,s.progress,f);c.vx=s.vx;c.vz=s.vz;}
 }else if(!dialogKind){
  r.ms+=dt*1000;if(r.ms<0)return;
  for(const c of r.cars){
   if(c.finish!==null||c.retired)continue;step(c,c.bot?ai(c,r.t):i,r.t);
   if(c.progress>=r.t.len*r.laps){closeDrift(c,true);c.finish=Math.round(r.ms);c.vx=0;c.vz=0;if(r.winAt===null)r.winAt=r.ms;}
  }
  collide(r.cars,r.t);r.rank=order(r.cars);const lap=Math.max(0,Math.floor(r.driver.progress/r.t.len));
  if(lap>r.lapSeen){const lapMS=r.ms-r.lapFrom;if(r.lapSeen>0)r.lapBest=Math.min(r.lapBest??Infinity,lapMS);r.lapFrom=r.ms;r.lapSeen=lap;}
  if(r.driver.finish!==null||r.ms>720000||r.winAt!==null&&r.ms-r.winAt>65000){if(r.driver.finish===null){closeDrift(r.driver,false);r.driver.retired=true;}r.rank=order(r.cars);r.done=true;showResults();}
 }
}
function raceMenu(){
 if(!run)return;if(run.done){showResults();return;}
 showModal('pause',run.online?'NETWORK HEAT':'RACE MENU',run.online?'RACE STILL LIVE':'RACE PAUSED',`<p class="muted">${run.online?'Online races keep running while this menu is open.':'Take a break, restart on the grid, or head back.'}</p><div class="button-row">${btn('resume','RESUME ↗','primary')}${run.online?'':btn('restart','RESTART')}${btn('recover','RECOVER CAR')}${btn('full','FULLSCREEN')}${btn('sound',audio.on?'MUTE ENGINE':'ENGINE AUDIO')}${btn('exit-race',run.online?'LEAVE HEAT':'EXIT RACE','danger')}</div>`);
}
function showResults(){
 const r=run;if(!r)return;const ranking=r.rank, idx=ranking.findIndex(c=>c.id===r.driver.id), user=ranking[idx], success=user?.finish!==null&&user?.finish!==undefined;
 let earned=0, advanceNext=false, text='', next='';
 if(!r.online&&!r.practice&&!r.quick){
  const ch=CHAPTERS[r.chapter], goal=success&&idx+1<=ch.goal;
  if(!r.rewardDone){
   if(success&&(!state.best[r.chapter]||user.finish<state.best[r.chapter]))state.best[r.chapter]=user.finish;
   if(goal&&!state.cleared[r.chapter]){state.cleared[r.chapter]=true;state.credits+=ch.reward;r.earned=ch.reward;}
   r.rewardDone=true;save();
  }
  earned=r.earned||0;advanceNext=goal&&r.chapter<CHAPTERS.length-1;
  text=goal?`Target met.${earned?` You earned ${money(earned)}.`:''}${advanceNext?' Next chapter unlocked.':state.cleared.every(Boolean)?' The Midnight Run is complete.':''}`:`The target was ${ordinal(ch.goal)} or better. Tune the car or adjust your line and try again.`;
  next=`${advanceNext?btn('next-chapter','NEXT CHAPTER ↗','primary'):btn('restart','RETRY ↗','primary')}${btn('exit-race','BACK TO STORY')}`;
 }else if(r.practice){text=r.lapBest?`Best flying lap: ${fmt(r.lapBest)}.`:'Practice complete.';next=btn('restart','RUN AGAIN ↗','primary')+btn('exit-race',r.quick?'CIRCUIT SELECT':'BACK TO STORY');}
 else if(r.quick){text=success?'Quick Race complete.':'Quick Race ended.';next=btn('restart','RACE AGAIN ↗','primary')+btn('exit-race','CIRCUIT SELECT');}
 else{text='Official results from the race server.';next=btn('return-room','BACK TO ROOM ↗','primary')+btn('exit-race','LEAVE ROOM','danger');}
 const d=(r.online?user:r.driver)??{};
 const style=`<div class="info-row drift-results"><span class="pill on">DRIFT SCORE · ${pts(d.driftBank)} PTS</span><span class="pill">BEST CHAIN · ${pts(d.driftBest)} PTS</span></div>`;
 const rows=ranking.map((x,j)=>`<tr class="${x.id===r.driver.id?'result-you':''}"><td>${x.retired?'—':j+1}</td><td>${esc(x.name)}${x.id===r.driver.id?' (YOU)':''}</td><td>${x.retired?'DNF':x.finish===null?'ON TRACK':fmt(x.finish)}</td></tr>`).join('');
 showModal('results',r.online?'ONLINE / OFFICIAL CLASSIFICATION':r.practice?'PRACTICE / SESSION COMPLETE':r.quick?'QUICK RACE / RESULTS':'STORY / RACE RESULTS',success?`${ordinal(idx+1)} PLACE`:'DID NOT FINISH',`<p class="muted">${text}</p>${style}<table class="results"><thead><tr><th>POS</th><th>DRIVER</th><th>TIME</th></tr></thead><tbody>${rows}</tbody></table><div class="button-row">${next}</div>`);
}
function exitRace(){const {online,quick}=run??{};run=null;closeModal();if(online){disconnect();changeScreen('online');}else changeScreen(quick?'quick':'story');}
function drawMapBase(t){
 const src=$('minimap'), w=src.width,h=src.height, c=document.createElement('canvas');c.width=w;c.height=h;
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(const p of t.p){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);}
 const k=Math.min((w-24)/(maxX-minX),(h-22)/(maxZ-minZ)),ax=(minX+maxX)/2,az=(minZ+maxZ)/2;
 const point=(x,z)=>[(x-ax)*k+w/2,(az-z)*k+h/2],g=c.getContext('2d');
 g.beginPath();t.p.forEach((p,i)=>{const a=point(p.x,p.z);if(i===0)g.moveTo(...a);else g.lineTo(...a);});g.closePath();g.lineWidth=7;g.lineJoin='round';g.strokeStyle='#293746';g.stroke();g.lineWidth=2.5;g.strokeStyle='#a7b6c3';g.stroke();
 const a=at(t,0);g.beginPath();g.moveTo(...point(a.x+a.nx*8,a.z+a.nz*8));g.lineTo(...point(a.x-a.nx*8,a.z-a.nz*8));g.strokeStyle='#fff';g.stroke();return {c,point};
}
function drawHUD(){
 const r=run;if(!r)return;const c=r.driver,k=r.rank.findIndex(x=>x.id===c.id)+1, lap=clamp(Math.floor(c.progress/r.t.len)+1,1,r.laps),speed=Math.hypot(c.vx,c.vz), g=locate(r.t,c.x,c.z,c.idx);
 $('position').innerHTML=`${k||1}<span>/${r.cars.length}</span>`;$('laps').innerHTML=`${lap}<span>/${r.laps}</span>`;$('race-time').textContent=fmt(c.finish??r.ms);
 $('speed').textContent=String(Math.round(speed*3.6)).padStart(3,'0');$('gear').textContent=c.vx*Math.sin(c.a)+c.vz*Math.cos(c.a)<-.5?'R':c.gear;
 $('revfill').style.transform=`scaleX(${clamp(c.rpm/7800,0,1)})`;$('rpm').textContent=c.rpm.toFixed(0);$('transmission').textContent=c.tune.manual?'MANUAL':'AUTO';
 $('surface').textContent=Math.abs(g.off)>r.t.width+.4?'OFF TRACK':c.driftActive?'DRIFT':c.slide>.27&&speed>8?'SLIP':'ASPHALT';
 const d=r.online?(r.driftServer??c):c, box=$('drift-meter');
 const chaining=d.driftAge>=.16, notice=d.driftFlash>0&&!chaining;
 box.hidden=r.ms<0||(!r.practice&&!chaining&&!notice);
 if(!box.hidden){
  const phase=d.driftActive?'slide':chaining?'link':notice?(d.driftOutcome>0?'bank':'loss'):'idle';
  const labels={slide:'DRIFTING',link:'LINK WINDOW',bank:'COMBO BANKED',loss:'COMBO LOST',idle:'DRIFT PRACTICE'};
  box.dataset.phase=phase;
  $('drift-state').textContent=labels[phase];$('drift-angle').textContent=`${Math.round(Math.abs(c.slip)*180/Math.PI)}°`;
  $('drift-points').textContent=chaining?pts(d.driftCombo):notice?`${d.driftOutcome>0?'+':'−'}${pts(d.driftLast)}`:'0';
  $('drift-multi').textContent=`×${chaining?d.driftMulti:1}`;$('drift-bank').textContent=`${pts(d.driftBank)} PTS BANKED`;
  $('drift-link').style.transform=`scaleX(${chaining?(d.driftActive?1:clamp(1-d.driftGap/DRIFT_LINK,0,1)):0})`;
 }
 const label=!r.hasFrame&&r.online?'SYNC':r.ms<0?(r.ms<-3000?'GRID':Math.ceil(-r.ms/1000)):r.ms<720?'GO':'';
 if($('count').textContent!==String(label))$('count').textContent=label;
 const warning=r.online&&(!connected||performance.now()-r.frameAt>1800)&&!r.done?'RECONNECTING…':c.finish!==null&&r.online&&!r.done?'FINISHED / WAITING FOR THE GRID':speed>8&&speed>0&&Math.cos(angle(c.a-at(r.t,g.s).head))<-.47?'WRONG WAY':Math.abs(g.off)>r.t.width+1&&speed>9?'LOW GRIP / REJOIN TRACK':'';
 $('warning').hidden=!warning;if(warning&&$('warning').textContent!==warning)$('warning').textContent=warning;
 const canvas=$('minimap'),m=canvas.getContext('2d');m.clearRect(0,0,canvas.width,canvas.height);m.drawImage(r.mini.c,0,0);
 for(const q of [...r.cars.filter(x=>x!==c),c])if(!q.retired){m.fillStyle=q===c?'#dcfa4e':q.tune.paint;m.beginPath();m.arc(...r.mini.point(q.x,q.z),q===c?4.8:3.5,0,Math.PI*2);m.fill();}
}
function camera(){view=(view+1)%3;if(renderer)renderer.cam=null;$('cam-label').textContent=`0${view+1}`;}
async function fullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else if(document.documentElement.webkitRequestFullscreen)document.documentElement.webkitRequestFullscreen();else toast('Fullscreen is not available in this browser.');}
 catch{toast('Could not enter fullscreen. Open the game in its own browser tab.');}
}
function help(){showModal('help','DRIVER BRIEFING','CONTROLS',`<table class="controls"><thead><tr><th>INPUT</th><th>ACTION</th></tr></thead><tbody><tr><td>W / ↑ · S / ↓</td><td>Throttle · brake, then reverse</td></tr><tr><td>A / ← · D / →</td><td>Steer</td></tr><tr><td>Space</td><td>Rear handbrake</td></tr><tr><td>Q / E</td><td>Downshift / upshift in manual</td></tr><tr><td>R</td><td>Recover below 68 km/h; costs track position</td></tr><tr><td>C / F / Esc</td><td>Change camera / fullscreen / race menu</td></tr></tbody></table><p class="muted">Standard gamepad: left stick steers; RT / LT accelerate and brake; A handbrakes; LB / RB shift; X changes camera; Y recovers.</p><p class="muted">Brake while straight, come off the brakes as you turn, and roll back onto the throttle as you unwind the steering. Braking and accelerating take away grip you need to turn. Avoid the low-grip shoulders.</p><p class="muted"><strong>Drifting:</strong> Turn in and tap Space (gamepad A / touch HB), release it as the rear steps out, then countersteer and feed in steady throttle to hold the slide. Ease off and unwind the wheel to recover grip. Straighten to bank your points, or link the next slide before the meter runs out. Hitting something, spinning or leaving the road drops the active combo. Drift score does not change race position.</p><div class="button-row">${btn('close','BACK ↗','primary')}</div>`);}
async function click(el){
 const k=el.dataset.action;
 try{
  if(k==='home'){if(session)disconnect();run=null;closeModal();changeScreen('home');}
  else if(['story','online','garage','quick'].includes(k)){closeModal();changeScreen(k);}
  else if(k==='chapter'){chapter=Number(el.dataset.i);renderStory();}
  else if(k==='launch-story'||k==='practice')beginLocal(k==='practice');
  else if(k==='start-quick')beginLocal(quickSettings.bots===0,true);
  else if(k==='random-track'){const pool=TRACKS.filter(t=>t.generated&&t.map!==quickSettings.map);quickSettings.map=pool[Math.floor(Math.random()*pool.length)].map;renderQuick();}
  else if(k==='car'){selectedCar=Number(el.dataset.i);renderGarage();}
  else if(k==='orbit')orbit+=Math.PI/3;
  else if(k==='apply-film'&&state.owned[selectedCar]){
   const f=FILM_BUILDS[selectedCar];state.tunes[selectedCar]=cleanTune({...state.tunes[selectedCar],...f.look});save();renderGarage();toast(`${f.name} look applied.`);
  }
  else if(k==='buy'||k==='equip'){
   if(k==='buy'){if(state.credits<prices[selectedCar]||state.owned[selectedCar])return;state.owned[selectedCar]=true;state.credits-=prices[selectedCar];}
   if(state.owned[selectedCar]){state.active=selectedCar;save();renderGarage();toast(`${CARS[state.active].name} equipped.`);}
  }else if(k==='join'||k==='create')await join(k==='create');
  else if(k==='leave'){disconnect();renderOnline();refreshPublicRooms();toast('You left the room.');}
  else if(k==='copy'||k==='copy-code')await copyInvite(k==='copy-code');
  else if(k==='public-refresh')await refreshPublicRooms();
  else if(k==='public-join'){const code=normalizeRoomCode(el.dataset.code);if(code&&$('join-code')){$('join-code').value=code;await join(false);}}
  else if(k==='ready')await action('ready',{ready:!room.drivers.find(x=>x.id===session.id)?.ready});
  else if(k==='start'){if(!renderer)return toast(graphicsError||'WebGL is required.');await action('start');}
  else if(k==='reopen')await action('lobby');
  else if(k==='full')await fullscreen();
  else if(k==='sound'){const enabled=await audio.toggle();$('sound').setAttribute('aria-pressed',String(enabled));toast(enabled?'Engine audio on.':'Engine audio muted.');if(dialogKind==='pause')raceMenu();}
  else if(k==='help')help();
  else if(k==='close'||k==='resume')closeModal();
  else if(k==='camera')camera();
  else if(k==='pause')raceMenu();
  else if(k==='recover'&&run){if(Math.hypot(run.driver.vx,run.driver.vz)>=19)toast('Slow below 68 km/h to recover.');else{oneKey('KeyR');closeModal();}}
  else if(k==='restart'&&run&&!run.online){const {chapter:i,practice,quick}=run;chapter=i;beginLocal(practice,quick);}
  else if(k==='exit-race')exitRace();
  else if(k==='next-chapter'&&run){chapter=Math.min(CHAPTERS.length-1,run.chapter+1);exitRace();}
  else if(k==='return-room'&&run?.online){run=null;closeModal();changeScreen('online');}
 }catch(e){toast(e.message||'That action is unavailable.');}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b&&!b.disabled)click(b);});
document.addEventListener('input',e=>{
 const x=e.target;if(x.id==='driver-name'){state.name=x.value.slice(0,22);save();return;}if(x.id==='join-code'){joinHint=x.value;return;}
 const id=x.dataset.tune;if(!id||!state.owned[selectedCar])return;
 const value=x.type==='checkbox'?x.checked:x.type==='color'?x.value:Number(x.value);
 state.tunes[selectedCar]=cleanTune({...state.tunes[selectedCar],[id]:value});if(id==='bias')$('bias-label').textContent=`FRONT BRAKE BIAS · ${value}%`;save();
});
document.addEventListener('change',e=>{
 const x=e.target;
 if(x.dataset.quick){
  const k=x.dataset.quick,v=Number(x.value), max={map:TRACKS.length-1,laps:8,bots:7,level:5}[k];
  if(max!==undefined&&Number.isInteger(v)&&v>=(k==='laps'?1:0)&&v<=max){quickSettings[k]=v;renderQuick();}
  return;
 }
 if(x.id==='new-public-room'){listThisRoom=x.checked;return;}
 if(x.id==='current-public-room'){action('visibility',{listed:x.checked}).catch(err=>{toast(err.message);renderOnline();});return;}
 if(x.id==='invite-address'){
  inviteLan=lanHosts.includes(x.value)?x.value:'';
  $('invite-note').textContent=inviteLan?'This link only reaches players on the same network.':'This link only works on this computer. Use a public server for internet play.';
  return;
 }
 const k=x.dataset.setting;if(!k)return;const v=x.type==='checkbox'?x.checked:Number(x.value);
 if(session){if(room?.host!==session.id)return;room.settings={...room.settings,[k]:v};action('settings',{settings:room.settings}).catch(e=>toast(e.message));}
 else{settings={...settings,[k]:v};if(k==='map')$('map-note').textContent=TRACKS[v].tag;}
});
document.addEventListener('keydown',e=>{
 if(e.code==='Tab'&&dialogKind){const nodes=[...$('dialog').querySelectorAll('button:not(:disabled),input:not(:disabled)')];if(!nodes.length)return;const a=document.activeElement;if(e.shiftKey&&(a===nodes[0]||!nodes.includes(a))){e.preventDefault();nodes.at(-1).focus();}else if(!e.shiftKey&&(a===nodes.at(-1)||!nodes.includes(a))){e.preventDefault();nodes[0].focus();}return;}
 if(e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.code==='Enter'&&screen==='online'&&!session&&!e.repeat&&['driver-name','join-code'].includes(e.target.id)){e.preventDefault();join(!($('join-code')?.value??'').trim());return;}
 if(e.code==='Escape'){
  if(document.fullscreenElement&&!dialogKind)return;
  if(dialogKind==='results')return;
  if(dialogKind){e.preventDefault();closeModal();return;}
  if(screen==='race'){e.preventDefault();raceMenu();return;}
 }
 if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
 if(e.code==='KeyF'&&!e.repeat){e.preventDefault();fullscreen();return;}
 if(screen==='race'&&!dialogKind&&blockedKeys.has(e.code)){
  e.preventDefault();keys.add(e.code);if(!e.repeat)oneKey(e.code);
 }
});
document.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',clearKeys);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearKeys();});
document.addEventListener('fullscreenchange',()=>$('full').setAttribute('aria-pressed',String(!!document.fullscreenElement)));
for(const b of document.querySelectorAll('[data-key]')){
 const release=e=>{const item=touches.get(e.pointerId);if(item){touches.delete(e.pointerId);if(![...touches.values()].some(x=>x.el===item.el))item.el.classList.remove('held');}};
 b.addEventListener('pointerdown',e=>{e.preventDefault();const code=b.dataset.key;b.setPointerCapture(e.pointerId);touches.set(e.pointerId,{code,el:b});b.classList.add('held');oneKey(code);});
 for(const k of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(k,release);
 b.addEventListener('contextmenu',e=>e.preventDefault());
}
function sendInput(now,i){
 if(!session||!connected||flight||now-inputSend<49||run.done)return;
 flight=true;inputSend=now;const s=session;
 action('input',{input:i}).then(()=>{if(session===s)inputRTT=mix(inputRTT||performance.now()-now,performance.now()-now,.13);}).catch(()=>{}).finally(()=>{if(session===s)flight=false;});
}
function frame(now){
 const dt=Math.min(.10,Math.max(0,(now-last)/1000));last=now;time+=dt;acc=Math.min(.12,acc+dt);
 if(run&&screen==='race')pollGamepad();
 const i=dialogKind?{...empty(),up:seq.up,down:seq.down,reset:seq.reset}:run?readInput():empty();
 if(run&&screen==='race'){
  if(run.online)sendInput(now,i);
  while(acc>=DT){acc-=DT;advance(run,i,DT);}
  if(now-hudClock>62){hudClock=now;drawHUD();}
  audio.update(run.driver,i.gas,!run.done&&(!dialogKind||run.online));
  renderer?.frame({track:run.t,cars:run.cars.filter(c=>!c.retired&&((c.finish===null)||c===run.driver)),driver:run.driver,t:time,dt,view,fxDt:run.done||(!run.online&&dialogKind)?0:dt});
 }else{acc=0;audio.update(null,0,false);renderer?.frame({tune:screen==='garage'?state.tunes[selectedCar]:tune(),t:time,dt,menu:screen,orbit});}
 requestAnimationFrame(frame);
}
try{renderer=new Renderer($('world'));}catch(e){graphicsError=e.message;toast(graphicsError);}
$('world').addEventListener('webglcontextlost',event=>{event.preventDefault();renderer=null;graphicsError='3D context interrupted. Waiting for the browser to restore it.';toast(graphicsError);});
$('world').addEventListener('webglcontextrestored',()=>{try{renderer=new Renderer($('world'));graphicsError='';toast('3D graphics restored.');}catch(e){graphicsError=e.message;toast(graphicsError);}});
document.body.dataset.screen=screen;renderHeader();if(joinHint||params.get('mode')==='multiplayer')changeScreen('online');requestAnimationFrame(frame);
