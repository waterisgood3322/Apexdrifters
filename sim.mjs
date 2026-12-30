export const TAU=Math.PI*2, DT=1/60, DRIFT_LINK=1.15;
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export const mix=(a,b,t)=>a+(b-a)*t;
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const STOCK={car:0,paint:'#d5fc42',trim:'#131b25',livery:1,rims:0,wing:true,glow:0,tires:1,turbo:0,gearing:1,bias:60,driftDiff:0,manual:false};
export const CARS=[
 {name:'Kestrel R',layout:'RWD',mass:1310,torque:7900,grip:1.00, front:.53, shape:0, blurb:'Lightweight coupe. Sharp on entry, lively when the rear steps out.'},
 {name:'Vector S4',layout:'AWD',mass:1520,torque:9700,grip:1.04,front:.56,shape:1,blurb:'All-wheel drive. Hook up early and pull hard out of slow corners.'},
 {name:'Cinder GT',layout:'RWD',mass:1540,torque:10400,grip:1.04,front:.49,shape:2,blurb:'Long-wheelbase GT. Strong on the straights; mind the throttle on exit.'}
];
// Original film-inspired appearance presets. Applying one never touches physics fields.
export const FILM_BUILDS=[
 {name:'Sunset Turbo',note:'Supra-inspired turbo coupe with vivid orange paint, lime lightning, chrome wheels and a tall wing.',look:{paint:'#ff7422',trim:'#a5fa37',livery:4,rims:0,glow:2}},
 {name:'Lime Street',note:'Eclipse-inspired lime tuner with cyan graphics, a dark hood, graphite wheels and ice-blue underglow.',look:{paint:'#9fe22f',trim:'#40b9ff',livery:5,rims:1,glow:1}},
 {name:'Midnight Muscle',note:'Charger-inspired charcoal muscle car with an exposed three-bore blower, deep-dish wheels and a red pinstripe.',look:{paint:'#1a1e27',trim:'#d34e42',livery:6,rims:3,glow:0}},
];
export const MAPS=[
 {name:'Harbor Loop',district:'01 / DOCKLANDS',tag:'Fast sweepers · Floodlit docks',width:8.4,theme:0,points:[[-95,-74],[-95,18],[-76,78],[-20,97],[57,89],[102,47],[112,-15],[82,-70],[21,-91],[-41,-86]]},
 {name:'Metro Grid',district:'02 / CITY CORE',tag:'Heavy braking · Tight junctions',width:7.1,theme:1,points:[[-110,-76],[-111,5],[-100,79],[-43,86],[-22,68],[-21,24],[6,10],[31,18],[41,66],[88,79],[111,46],[111,-47],[78,-78],[12,-79],[-49,-77]]},
 {name:'Ember Pass',district:'03 / BADLANDS',tag:'Linked bends · Low-grip shoulders',width:7.4,theme:2,points:[[-107,-75],[-110,-5],[-80,28],[-42,25],[-25,49],[-54,76],[-27,104],[36,97],[76,57],[48,23],[71,-4],[112,3],[128,-42],[85,-86],[10,-87],[-43,-84]]}
];
export const CHAPTERS=[
 {name:'First Contact',map:0,laps:2,bots:3,level:0,goal:3,reward:650,story:'Mara has one open spot in the docklands crew. Put the Kestrel on the podium and she’ll give you the next address.'},
 {name:'Late Freight',map:0,laps:3,bots:4,level:1,goal:2,reward:900,story:'The freight crew is quicker than it looks. Finish second or better to earn an invitation downtown.'},
 {name:'Red Light District',map:1,laps:3,bots:5,level:2,goal:2,reward:1200,story:'Downtown is all blind entries and late braking. Mara wants a top-two finish before she puts her name behind yours.'},
 {name:'Crosswind',map:2,laps:3,bots:5,level:3,goal:1,reward:1750,story:'You have one shot at a direct challenge. Beat the Pass regulars on their own road.'},
 {name:'The Blackout',map:1,laps:4,bots:6,level:4,goal:1,reward:2500,story:'The crew that shut Mara out is on the grid. Take first under the city lights.'},
 {name:'Last Light',map:2,laps:4,bots:7,level:5,goal:1,reward:4000,story:'Mara is finally in the other lane. Four laps. First place decides who runs after dark.'}
];
function cat(a,b,c,d,t){return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)}
function trackFrom(p,map){
 const q=p.points, n=q.length, points=[];
 for(let i=0;i<n;i++)for(let j=0;j<18;j++){
  const a=q[(i+n-1)%n],b=q[i],c=q[(i+1)%n],d=q[(i+2)%n],t=j/18;
  points.push({x:cat(a[0],b[0],c[0],d[0],t),z:cat(a[1],b[1],c[1],d[1],t)});
 }
 let len=0;
 for(let i=0;i<points.length;i++){
  const a=points[i], b=points[(i+1)%points.length], pre=points[(i+points.length-1)%points.length];
  a.dx=b.x-a.x;a.dz=b.z-a.z;a.length=Math.hypot(a.dx,a.dz);a.s=len;len+=a.length;
  const h=Math.hypot(b.x-pre.x,b.z-pre.z);a.nx=(b.z-pre.z)/h;a.nz=-(b.x-pre.x)/h;a.head=Math.atan2(-a.nz,a.nx);
 }
 return {...p,map,p:points,len};
}
// Separate fixed seeds keep the generated course catalog synchronized across servers and clients.
// Dimensions, bend profiles and accents are chosen per district; control points come from the seed.
const CIRCUITS=[
 {seed:146137,  name:'Breakwater Run',zone:'TIDE GATES',theme:0,size:[153,94],n:13,shape:.90,bends:[.055,.08,.035],width:9.1,accent:'#6fe8ff',tag:'Wide dock straights · Flowing turns'},
 {seed:9610743, name:'Freightline GP',zone:'RAIL YARDS',theme:0,size:[170,108],n:16,shape:.81,bends:[.06,.14,.06],width:8.5,accent:'#ffc76a',tag:'Industrial straights · Tight exits'},
 {seed:741015,  name:'Tideglass Circuit',zone:'NORTH QUAY',theme:0,size:[122,130],n:14,shape:.94,bends:[.12,.10,.09],width:8.7,accent:'#69f4bc',tag:'Quayside esses · Mixed-radius bends'},
 {seed:3577192, name:'Neon Switchback',zone:'LOWER METRO',theme:1,size:[143,114],n:17,shape:1,bends:[.035,.17,.085],width:7.9,accent:'#ff59a9',tag:'Linked bends · Technical braking'},
 {seed:589602,  name:'Skyline Exchange',zone:'SKYLINE DISTRICT',theme:1,size:[175,110],n:15,shape:.79,bends:[.12,.07,.05],width:8.6,accent:'#af9dff',tag:'Long rhythm sections · Urban sweepers'},
 {seed:9042716, name:'Midnight Ring',zone:'UPTOWN LOOP',theme:1,size:[137,150],n:13,shape:.97,bends:[.04,.05,.035],width:9.2,accent:'#54d6ff',tag:'Fast ring · Wide drift lines'},
 {seed:838112,  name:'Copper Basin',zone:'COPPER FLATS',theme:2,size:[154,124],n:14,shape:.97,bends:[.17,.105,.03],width:8.8,accent:'#ffb461',tag:'Broad basin curves · Best for long drifts'},
 {seed:2086679, name:'Cinder Switch',zone:'VOLCANIC RIM',theme:2,size:[141,148],n:18,shape:1.03,bends:[.08,.19,.065],width:8.1,accent:'#ff774e',tag:'Changing turn radii · Low-grip shoulders'},
 {seed:6310523, name:'Dustline Enduro',zone:'OUTER MESA',theme:2,size:[178,135],n:16,shape:.86,bends:[.10,.13,.065],width:9.3,accent:'#ffe283',tag:'Long desert loop · High-speed sweepers'}
];
function rngCircuit(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function finishZone(t){
 let chosen=0,best=Infinity;
 for(let i=0;i<t.points.length;i++){
  const s=t.p[i*18].s, h=at(t,s).head;
  let cost=0;for(const offset of [-31,-22,-12,10,21,31,41]){const d=angle(at(t,s+offset).head-h);cost+=d*d;}
  if(cost<best){best=cost;chosen=i;}
 }
 return chosen;
}
// Reject pinched or overly tight circuits before picking the grid/finish location.
export function generatedCircuitClear(t){
 const p=t.p,n=p.length,clear=t.width*2+9;
 if(t.len<570||t.len>1480||p.some(a=>a.length<.50||Math.abs(a.x)>252||Math.abs(a.z)>252))return false;
 for(let i=0;i<n;i++){
  const a=p[(i+n-2)%n],b=p[(i+2)%n],dg=Math.abs(angle(b.head-a.head));
  const arc=wrap(b.s-a.s,t.len);
  if(dg>arc/(t.width+5.5))return false;
 }
 for(let i=0;i<n;i+=2)for(let j=i+2;j<n;j+=2){
  const ds=p[j].s-p[i].s;
  if(Math.min(ds,t.len-ds)<50)continue;
  const dx=p[j].x-p[i].x,dz=p[j].z-p[i].z;
  if(dx*dx+dz*dz<clear*clear)return false;
 }
 return true;
}
function generateCircuit(recipe,map){
 const r=rngCircuit(recipe.seed), n=recipe.n;
 const meta={...recipe,district:String(map+1).padStart(2,'0')+' / '+recipe.zone,generated:true};
 for(let attempt=0;attempt<20;attempt++){
  const phase=[r()*TAU,r()*TAU,r()*TAU], start=r()*TAU, tilt=(r()-.5)*.55;
  const [a,b,c]=recipe.bends, strength=Math.max(.32,1-.049*attempt), [sx,sz]=recipe.size;
  const pow=component=>Math.sign(component)*Math.pow(Math.abs(component),recipe.shape);
  const points=Array.from({length:n},(_,i)=>{
   const q=start-i*TAU/n+(r()-.5)*.12;
   const radius=1+strength*(a*Math.cos(2*q+phase[0])+b*Math.cos(3*q+phase[1])+c*Math.sin(4*q+phase[2])+(r()-.5)*.059);
   const x=sx*pow(Math.cos(q))*radius, z=sz*pow(Math.sin(q))*radius;
   return [Math.round((x*Math.cos(tilt)+z*Math.sin(tilt))*100)/100,Math.round((z*Math.cos(tilt)-x*Math.sin(tilt))*100)/100];
  });
  const trial=trackFrom({...meta,points},map);
  if(!generatedCircuitClear(trial))continue;
  const startNode=finishZone(trial);
  return {...meta,points:points.slice(startNode).concat(points.slice(0,startNode)),recipeAttempt:attempt+1};
 }
 // A broad seeded oval keeps the catalog complete if all heavily deformed trials fail.
 const phi=r()*TAU;
 const points=Array.from({length:n},(_,i)=>{const q=phi-i*TAU/n;
  return [Math.round(recipe.size[0]*Math.cos(q)*100)/100,Math.round(recipe.size[1]*Math.sin(q)*100)/100];});
 const start=finishZone(trackFrom({...meta,points},map));
 return {...meta,points:points.slice(start).concat(points.slice(0,start)),recipeAttempt:21};
}
export function buildTrack(map){return trackFrom(MAPS[map],map);}
export const wrap=(s,l)=>((s%l)+l)%l;
export function at(t,s){
 s=wrap(s,t.len);let lo=0,hi=t.p.length-1;
 while(lo<hi){const m=(lo+hi+1)>>1;if(t.p[m].s<=s)lo=m;else hi=m-1;}
 const a=t.p[lo],b=t.p[(lo+1)%t.p.length],f=(s-a.s)/a.length;
 let nx=mix(a.nx,b.nx,f),nz=mix(a.nz,b.nz,f);const l=Math.hypot(nx,nz);nx/=l;nz/=l;
 return {x:a.x+a.dx*f,z:a.z+a.dz*f,nx,nz,head:Math.atan2(-nz,nx),i:lo};
}
export function locate(t,x,z,near=-1){
 let best=Infinity,e=null;const p=t.p,N=p.length;
 for(let k=near<0?0:near-12;k<(near<0?N:near+13);k++){
  const i=(k+N)%N,a=p[i], dx=x-a.x,dz=z-a.z, u=clamp((dx*a.dx+dz*a.dz)/(a.length*a.length),0,1);
  const ex=dx-a.dx*u,ez=dz-a.dz*u,d=ex*ex+ez*ez;
  if(d<best){best=d;e={i,s:wrap(a.s+a.length*u,t.len),off:ex*a.nx+ez*a.nz,nx:a.nx,nz:a.nz,x:x-ex,z:z-ez};}
 }
 return e;
}
MAPS.push(...CIRCUITS.map((spec,i)=>generateCircuit(spec,3+i)));
export const TRACKS=MAPS.map((_,i)=>buildTrack(i));
const number=(v,d)=>typeof v==='number'&&Number.isFinite(v)?v:d;
const integer=(v,a,b,d)=>clamp(Math.round(number(v,d)),a,b);
const color=(v,d)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:d;
export const empty=()=>({gas:0,brake:0,steer:0,hand:false,handTap:0,up:0,down:0,reset:0});
export function cleanInput(i={}){
 i=i&&typeof i==='object'?i:{};
 return {gas:clamp(number(i.gas,0),0,1),brake:clamp(number(i.brake,0),0,1),steer:clamp(number(i.steer,0),-1,1),hand:i.hand===true,handTap:integer(i.handTap,0,1e6,0),up:integer(i.up,0,1e6,0),down:integer(i.down,0,1e6,0),reset:integer(i.reset,0,1e6,0)};
}
export function cleanTune(o={}){
 o=o&&typeof o==='object'?o:{};
 return {car:integer(o.car,0,2,0),paint:color(o.paint,STOCK.paint),trim:color(o.trim,STOCK.trim),livery:integer(o.livery,0,6,1),rims:integer(o.rims,0,3,0),wing:o.wing!==false,glow:integer(o.glow,0,4,0),tires:integer(o.tires,0,2,1),turbo:integer(o.turbo,0,2,0),gearing:integer(o.gearing,0,2,1),bias:integer(o.bias,48,72,60),driftDiff:integer(o.driftDiff,0,1,0),manual:o.manual===true};
}
export function grid(t,id,name,tune,slot,bot=null){
 const progress=-7-Math.floor(slot/2)*7, a=at(t,progress), w=slot%2===0?-2.6:2.6;
 return {id,name,tune,bot,x:a.x+a.nx*w,z:a.z+a.nz*w,a:a.head,vx:0,vz:0,yaw:0,steer:0,gear:1,rpm:1050,progress,idx:a.i,slide:0,slip:0,handSeen:0,handPulse:0,driftLoad:0,driftActive:false,driftCombo:0,driftBank:0,driftBest:0,driftAge:0,driftGap:0,driftDir:0,driftLinks:0,driftMulti:1,driftFlash:0,driftLast:0,driftOutcome:0,finish:null,retired:false,braking:0,impact:0,up:0,down:0,reset:0,shift:0};
}
const gears=[3.32,2.35,1.75,1.38,1.12,.93];
// Scores are simulation state, not client inputs. Exiting cleanly banks a chain;
// recovery, leaving the road, contact or a spin cancels unbanked points.
export function closeDrift(c,clean){
 if(c.driftAge>=.26&&c.driftCombo>0){
  const points=Math.floor(c.driftCombo);
  if(clean){c.driftBank+=points;c.driftBest=Math.max(c.driftBest,points);}
  c.driftLast=points;c.driftOutcome=clean?1:-1;c.driftFlash=1.65;
 }
 Object.assign(c,{driftActive:false,driftCombo:0,driftAge:0,driftGap:0,driftDir:0,driftLinks:0,driftMulti:1});
}
export function updateDrift(c,dt,ds,offTrack,blocked){
 c.driftFlash=Math.max(0,c.driftFlash-dt);
 const speed=Math.hypot(c.vx,c.vz), signed=c.slip, deg=Math.abs(signed)*180/Math.PI;
 if(blocked||offTrack||deg>59||ds<-.05){if(c.driftAge>0)closeDrift(c,false);return;}
 const qualifies=speed>=10.8&&ds>dt*3&&deg>=(c.driftActive?9:12)&&deg<=54;
 c.driftActive=qualifies;
 if(!qualifies){
  if(c.driftAge>0&&(c.driftGap+=dt)>DRIFT_LINK)closeDrift(c,true);
  return;
 }
 const dir=Math.sign(signed);
 if(c.driftDir&&c.driftDir!==dir&&c.driftGap>=.055&&c.driftAge>=.38)c.driftLinks++;
 c.driftDir=dir;c.driftAge+=dt;c.driftGap=0;
 c.driftMulti=Math.min(3,1+.5*(Math.floor(c.driftAge/1.1)+c.driftLinks));
 c.driftCombo+=dt*(40+Math.min(40,speed)*4+Math.min(43,deg)*2.1)*c.driftMulti;
}
export function step(c,i,t,dt=DT){
 if(c.retired||c.finish!==null)return;
 const setup=c.tune, car=CARS[setup.car], mass=car.mass, wb=2.63+setup.car*.11, lf=wb*(1-car.front),lr=wb-lf;
 const u=Math.sin(c.a),v=Math.cos(c.a),f=c.vx*u+c.vz*v,l=c.vx*v-c.vz*u, speed=Math.hypot(f,l);
 const ground=locate(t,c.x,c.z,c.idx), gravel=Math.abs(ground.off)>t.width+.40;
 c.impact=Math.max(0,c.impact-dt*2.8);
 if(i.reset>c.reset){
  c.reset=i.reset;
  if(speed<19){const a=at(t,c.progress-5);closeDrift(c,false);Object.assign(c,{x:a.x,z:a.z,a:a.head,vx:0,vz:0,yaw:0,idx:a.i,progress:c.progress-5,steer:0,slip:0,slide:0,handPulse:0,handSeen:Math.max(c.handSeen,i.handTap??0),driftLoad:0,impact:.55});return;}
 }
 const beta=Math.atan2(l,Math.max(.1,f)), amount=Math.abs(beta), isAWD=car.layout==='AWD';
 c.handPulse=Math.max(0,c.handPulse-dt);
 if((i.handTap??0)>c.handSeen){c.handSeen=i.handTap;if(f>7)c.handPulse=.19;}
 const hand=(i.hand||c.handPulse>0)&&f>3;
 // A tap quickly unloads the rear. On release, grip returns progressively;
 // throttle and a drift differential can keep the rear moving, but do not steer for you.
 const diff=setup.driftDiff??0, powered=f>9&&!gravel&&i.brake<.18;
 // More progressive rear grip after a tap. Throttle and actual sideslip sustain the slide;
 // lifting the throttle, braking, or straightening returns normal grip.
 const counter=clamp(i.steer*Math.sign(beta)*1.45,0,1);
 const onPower=clamp((i.gas-.14)/.62,0,1), inSlide=clamp((amount-.075)/.24,0,1);
 const carry=powered?(isAWD?.55:1)*inSlide*onPower*(.36+.40*diff):0;
 const loadTarget=hand?1:carry;
 const regain=powered&&i.gas>.18&&amount>.105?(diff?1.35:2.25):4.5;
 c.driftLoad=mix(c.driftLoad,loadTarget,1-Math.exp(-dt*(loadTarget>c.driftLoad?21:regain)));
 let steerTarget=i.steer*((.52+(f>7?(.24+.10*counter)*c.driftLoad+.075*diff*clamp(amount/.22,0,1):0))/(1+speed*.020));
 // Progressive countersteer takes the edge off a full digital steering input.
 // Still nothing steers the car unless the player does.
 if(counter>0&&c.driftLoad>.18&&amount>.12){
  const align=Math.abs(Math.atan2(l+c.yaw*lf,Math.max(f,4.5)));
  const stop=clamp(align+.032-.014*diff,.18,.68);
  steerTarget=mix(steerTarget,clamp(steerTarget,-stop,stop),clamp(c.driftLoad*2.1,0,.92));
 }
 c.steer=mix(c.steer,steerTarget,1-Math.exp(-dt*(i.steer===0?11:6.7+5*c.driftLoad)));
 const ratio=[1.15,1,.88][setup.gearing];
 const engineRpm=g=>Math.max(1000,Math.abs(f)*gears[g-1]*ratio*110);
 c.shift=Math.max(0,c.shift-dt);
 if(setup.manual){
  if(i.up>c.up&&c.gear<6){c.gear++;c.shift=.14;}
  if(i.down>c.down&&c.gear>1){c.gear--;c.shift=.14;}
 }else if(c.shift===0){
  if(engineRpm(c.gear)>6700&&c.gear<6){c.gear++;c.shift=.13;}
  else if(c.gear>1&&engineRpm(c.gear-1)<5600&&engineRpm(c.gear)<4650){c.gear--;c.shift=.12;}
 }
 c.up=Math.max(c.up,i.up);c.down=Math.max(c.down,i.down);
 c.rpm=clamp(mix(c.rpm,engineRpm(c.gear)+i.gas*530,dt*10),960,8200);
 const torque=c.shift>0?.18:clamp(1.04-Math.abs(c.rpm-5050)/8600,.56,1);
 const limiter=clamp((7975-engineRpm(c.gear))/660,0,1);
 const power=limiter*car.torque*(1+setup.turbo*.115)*torque*Math.pow(gears[c.gear-1]/gears[0],.72)*ratio;
 const reverse=i.brake>.3&&f<.45&&i.gas<.1;
 const drive=reverse?-i.brake*2700*(f>-9?1:0):i.gas*power;
 const decel=reverse?0:Math.min(i.brake*(mass*11.7),Math.max(0,f)*mass/dt);
 c.braking=reverse?0:i.brake;
 const aero=setup.wing?1:.44, df=aero*speed*speed*.45;
 const shiftLoad=clamp((drive-decel)*.17,-mass*1.75,mass*1.75);
 const mu=(gravel?(t.theme===2?.52:.61):1)*car.grip*[.92,1,1.11][setup.tires];
 const nf=mass*9.81*car.front-shiftLoad+df*.42,nr=mass*9.81*(1-car.front)+shiftLoad+df*.58;
 const frontDrive=isAWD?.38:0;
 const ff0=drive*frontDrive-decel*(setup.bias/100), rr0=drive*(1-frontDrive)*(hand?.23:1)-decel*(1-setup.bias/100)-(hand?Math.min(Math.max(0,f)*mass/dt,3900):0);
 const aF=c.steer-Math.atan2(l+c.yaw*lf,Math.max(Math.abs(f),4.5)),aR=-Math.atan2(l-c.yaw*lr,Math.max(Math.abs(f),4.5));
 function tire(slip,long,load,loose,traction=0){
  const capacity=load*mu, peak=capacity*(1-.54*loose), raw=peak*Math.tanh(slip*(8.4-4.5*loose))/(1+.8*Math.max(0,Math.abs(slip)-.19));
  const longPeak=peak+capacity*traction;
  const use=Math.max(1,Math.hypot(raw/peak,long/longPeak));return [raw/use,long/use];
 }
 const traction=powered&&!hand?c.driftLoad*inSlide*onPower*(.10+.12*diff):0;
 const [latF,longF]=tire(aF,ff0,nf,0), [latR,longR]=tire(aR,rr0,nr,hand?Math.max(.82,c.driftLoad):c.driftLoad*.90,traction);
 const side=latF*Math.cos(c.steer)+longF*Math.sin(c.steer), grip=clamp(Math.abs(f)/4.5,0,1);
 const drag=(.53+aero*.10)*f*Math.abs(f)+f*(gravel?108:22);
 const accF=(longF*Math.cos(c.steer)-latF*Math.sin(c.steer)+longR-drag)/mass;
 const accL=(side+latR)*grip/mass-l*(1-grip)*5.9-l*(gravel?.47:.18);
 c.vx+=(accF*u+accL*v)*dt;c.vz+=(accF*v-accL*u)*dt;
 const unwind=c.driftLoad*Math.sign(beta)*Math.max(0,amount-.54)*7.0;
 const yawDrag=.56+2*(1-grip)+c.driftLoad*inSlide*(.62+.50*counter+1.6*clamp((amount-.32)/.37,0,1));
 c.yaw+=((side*lf-latR*lr)*grip/(mass*1.37)-c.yaw*yawDrag+unwind)*dt;
 c.yaw=clamp(c.yaw,-2.7,2.7);
 c.a=angle(c.a+mix(c.vx*u+c.vz*v,0,grip)*Math.tan(c.steer)/wb*dt+c.yaw*dt);
 c.x+=c.vx*dt;c.z+=c.vz*dt;
 const g=locate(t,c.x,c.z,c.idx);c.idx=g.i;
 const wall=t.width+2.8;
 if(Math.abs(g.off)>wall){
  const sign=Math.sign(g.off), nt=(c.vx*g.nx+c.vz*g.nz)*sign, pen=Math.abs(g.off)-wall;
  c.x-=g.nx*sign*(pen+.04);c.z-=g.nz*sign*(pen+.04);
  if(nt>0){c.impact=Math.max(c.impact,clamp(nt/10,.16,1));c.vx=(c.vx-g.nx*sign*nt*1.20)*.76;c.vz=(c.vz-g.nz*sign*nt*1.20)*.76;c.yaw*=.58;}
 }
 let ds=g.s-wrap(c.progress,t.len);if(ds>t.len/2)ds-=t.len;if(ds<-t.len/2)ds+=t.len;
 // Track position must advance in order; prohibit jumps to a nonadjacent sector.
 const forward=clamp(ds,-2.5,2.5);c.progress+=forward;
 const faceX=Math.sin(c.a),faceZ=Math.cos(c.a),f2=c.vx*faceX+c.vz*faceZ,l2=c.vx*faceZ-c.vz*faceX;
 c.slip=Math.atan2(l2,Math.max(.1,f2));
 c.slide=clamp(Math.abs(l2)/Math.max(8,Math.hypot(c.vx,c.vz))+(hand?.23:0),0,1);
 updateDrift(c,dt,forward,Math.abs(g.off)>t.width+.25,Math.abs(g.off)>wall||f2<3);
}
export const BOT_NAMES=['MARA','GHOST','NEON','STATIC','RIVET','SABLE','HEX','DRIFT'];
export const botTune=(n,level)=>cleanTune({car:n%3,paint:['#ff4f79','#39c7ff','#bd8cff','#ffd052','#4ef5ab','#ff6b38','#f6eef7','#6a7bff'][n%8],livery:n%4,rims:n%3,turbo:level>=4?1:0,tires:level>=3?2:1,wing:true});
export function ai(c,t){
 const skill=clamp(c.bot.level,0,5), speed=Math.hypot(c.vx,c.vz), s=c.progress;
 const look=5.0+speed*.26, aim=at(t,s+look), lane=c.bot.lane*Math.min(1,Math.max(0,(70-s)/40));
 const heading=Math.atan2(aim.x+aim.nx*lane-c.x,aim.z+aim.nz*lane-c.z);
 const err=angle(heading-c.a), targetSteer=clamp(err*(2.4+speed*.024)-c.yaw*.26,-1,1);
 const max=23+skill*3.5+c.bot.pace*2.15, lat=6.4+skill*.48, brake=6.6+skill*.25;
 let desired=max;
 for(let d=3;d<70;d+=5){
  const h1=at(t,s+d-4).head,h2=at(t,s+d+4).head, cur=Math.abs(angle(h2-h1))/8;
  const corner=Math.sqrt(lat/(cur+.005));desired=Math.min(desired,Math.sqrt(corner*corner+2*brake*Math.max(0,d-5)));
 }
 if(Math.abs(err)>.55&&speed>8)desired=Math.min(desired,13);
 return {gas:clamp(.55+(desired-speed)*.34,0,1),brake:clamp((speed-desired-1)*.24,0,.92),steer:targetSteer,hand:false,handTap:0,up:0,down:0,reset:0};
}
export function collide(cars,t){
 for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
  const a=cars[i],b=cars[j];if(a.finish!==null||b.finish!==null||a.retired||b.retired)continue;
  const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d>=2.05||d<.001)continue;
  const nx=dx/d,nz=dz/d,pen=(2.05-d)*.39;
  a.x-=nx*pen;a.z-=nz*pen;b.x+=nx*pen;b.z+=nz*pen;
  const closing=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
  if(closing>0){const kick=closing*.58;a.vx-=nx*kick;a.vz-=nz*kick;b.vx+=nx*kick;b.vz+=nz*kick;a.impact=b.impact=clamp(closing*.09,.1,1);closeDrift(a,false);closeDrift(b,false);}
 }
}
export const order=cars=>[...cars].sort((a,b)=>(a.retired-b.retired)||(a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.progress-a.progress));
export function pack(c){const r=v=>Math.round(v*1000)/1000;return {id:c.id,x:r(c.x),z:r(c.z),a:r(c.a),vx:r(c.vx),vz:r(c.vz),yaw:r(c.yaw),steer:r(c.steer),gear:c.gear,rpm:Math.round(c.rpm),progress:r(c.progress),idx:c.idx,slide:r(c.slide),slip:r(c.slip),handSeen:c.handSeen,handPulse:r(c.handPulse),driftLoad:r(c.driftLoad),driftActive:c.driftActive,driftCombo:r(c.driftCombo),driftBank:c.driftBank,driftBest:c.driftBest,driftAge:r(c.driftAge),driftGap:r(c.driftGap),driftDir:c.driftDir,driftLinks:c.driftLinks,driftMulti:c.driftMulti,driftFlash:r(c.driftFlash),driftLast:c.driftLast,driftOutcome:c.driftOutcome,finish:c.finish,retired:c.retired,braking:r(c.braking),impact:r(c.impact),up:c.up,down:c.down,reset:c.reset,shift:r(c.shift)};}
