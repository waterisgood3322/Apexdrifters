import {at,locate,clamp,mix,angle,TAU} from './sim.mjs';

export const THEMES=[
 {sky:'#071321',haze:'#30475d',horizon:'#55717a',fog:'#263649',land:'#202634',road:'#303842',shoulder:'#272d39',wall:'#424e61',glow:'#55e9dd',light:'#89b9e0',sun:'#8effdd'},
 {sky:'#130c25',haze:'#423352',horizon:'#78536d',fog:'#30243b',land:'#261f31',road:'#363341',shoulder:'#302637',wall:'#594456',glow:'#ff74ba',light:'#c69fe1',sun:'#ff91c9'},
 {sky:'#241221',haze:'#744b55',horizon:'#ae755d',fog:'#4e2c39',land:'#49313a',road:'#38313a',shoulder:'#59393c',wall:'#684951',glow:'#ffb26a',light:'#f2b797',sun:'#ffab71'},
 {sky:'#060a11',haze:'#101926',horizon:'#222e40',fog:'#111923',land:'#171d28',road:'#2c3540',shoulder:'#1e2835',wall:'#47586b',glow:'#d5fc42',light:'#c4e7ff',sun:'#7fa5cd'}
];
function themeFor(t){const source=THEMES[t?.theme??3];return t?.accent?{...source,glow:t.accent,sun:t.accent}:source;}
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const palette=(h,k=1)=>rgb(h).map(x=>x*k);
const VERT=`attribute vec3 p;attribute vec3 n;attribute vec4 col;attribute float emiss;
uniform mat4 vp;uniform mat4 world;uniform vec3 tint;uniform vec3 eye;varying mediump vec4 vc;varying mediump vec3 vn;varying mediump float ve;varying mediump float vd;varying mediump vec3 toEye;
void main(){vec4 w=world*vec4(p,1.);gl_Position=vp*w;vc=vec4(col.rgb*tint,col.a);vn=mat3(world)*n;ve=emiss;toEye=eye-w.xyz;vd=length(toEye);}`;
const FRAG=`precision mediump float;varying mediump vec4 vc;varying mediump vec3 vn;varying mediump float ve;varying mediump float vd;varying mediump vec3 toEye;uniform vec3 haze;uniform vec3 lamp;uniform float fogScale;uniform float coat;
void main(){vec3 N=normalize(vn);vec3 L=normalize(vec3(-.42,.82,-.35));vec3 V=normalize(toEye);float d=max(dot(N,L),0.);float rim=pow(1.-clamp(abs(dot(N,V)),0.,1.),2.);float spec=pow(max(dot(N,normalize(V+L)),0.),26.);vec3 base=vc.rgb*(.57+d*.62)+lamp*(rim*.052+spec*.18)*(1.-min(ve,1.));base=mix(base,vc.rgb*(1.+ve*.24),min(ve,1.));vec3 R=reflect(-V,N);float fres=pow(1.-clamp(abs(dot(N,V)),0.,1.),3.);
float strip1=pow(max(dot(R,normalize(vec3(-.63,.69,.36))),0.),44.);
float strip2=pow(max(dot(R,normalize(vec3(.78,.42,-.34))),0.),22.);
float band=(R.y-.33)*5.2;float sheen=exp(-band*band)*(.5+.5*abs(R.x));
vec3 clearCoat=vec3(.54,.72,.90)*(.09*fres+.105*sheen)+vec3(.88,.99,1.)*(strip1*.36+strip2*.22)+lamp*.055*max(R.y,0.);
base+=coat*clearCoat*(1.-min(ve,1.));
float f=1.-exp(-vd*fogScale);gl_FragColor=vec4(mix(base,haze,f),vc.a);}`;
const SV=`attribute vec2 q;varying mediump vec2 uv;void main(){uv=q;gl_Position=vec4(q,0.99999,1.);}`;
const SF=`precision mediump float;varying mediump vec2 uv;uniform vec3 sky,haze,horizon,moon;uniform vec2 orb;uniform float pitch,aspect;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){float y=uv.y-pitch;vec3 c=mix(horizon,haze,smoothstep(-.15,.10,y));c=mix(c,sky,smoothstep(0.,.85,y));vec2 dv=(uv-orb)*vec2(aspect,1.);float d=length(dv);c+=moon*.12*exp(-d*13.)+moon*.43*(1.-smoothstep(.038,.044,d));float h=hash(floor((uv+1.)*vec2(355.,182.)));c+=step(.998,h)*smoothstep(.22,.75,y)*.31;c+=.018*sin(uv.x*8.+y*34.)*sin(uv.x*5.-y*19.)*exp(-abs(y-.17)*13.);gl_FragColor=vec4(c,1.);}`;
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const unit=a=>{const d=Math.hypot(...a)||1;return a.map(x=>x/d)};
const dot=(a,b)=>a.reduce((t,x,i)=>t+x*b[i],0);
const identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function model(x,y,z,a=0,sx=1,sy=1,sz=1){const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c*sx,0,-s*sx,0,0,sy,0,0,s*sz,0,c*sz,0,x,y,z,1]);}
function matmul(a,b){const d=new Float32Array(16);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)d[j*4+i]+=a[k*4+i]*b[j*4+k];return d;}
function matrix(eye,target,aspect,fov){
 const f=unit(sub(target,eye)),r=unit([f[2],0,-f[0]]),u=cross(f,r);
 const view=[r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-dot(r,eye),-dot(u,eye),dot(f,eye),1];
 const k=1/Math.tan(fov/2),n=.15,q=560;
 return {vp:matmul([k/aspect,0,0,0,0,k,0,0,0,0,(q+n)/(n-q),-1,0,0,2*q*n/(n-q),0],view),pitch:clamp(-f[1]*k,-.63,.8),head:Math.atan2(f[0],f[2])};
}
class Mesh{
 constructor(){this.v=[];}
 vert(p,n,c,e){this.v.push(...p,...n,c[0],c[1],c[2],c[3]??1,e);}
 tri(a,b,c,col,e=0,n=null){n=n||unit(cross(sub(b,a),sub(c,a)));this.vert(a,n,col,e);this.vert(b,n,col,e);this.vert(c,n,col,e);}
 quad(a,b,c,d,col,e=0,n=null){this.tri(a,b,c,col,e,n);this.tri(a,c,d,col,e,n);}
 box(x,y,z,w,h,d,col,e=0,ang=0){
  const ca=Math.cos(ang),sa=Math.sin(ang),P=(a,b,c)=>[x+a*w*ca+c*d*sa,y+b*h,z-a*w*sa+c*d*ca];
  const A=P(-.5,0,-.5),B=P(.5,0,-.5),C=P(.5,0,.5),D=P(-.5,0,.5),E=P(-.5,1,-.5),F=P(.5,1,-.5),G=P(.5,1,.5),H=P(-.5,1,.5);
  this.quad(A,E,F,B,col,e);this.quad(B,F,G,C,col,e);this.quad(C,G,H,D,col,e);this.quad(D,H,E,A,col,e);this.quad(H,G,F,E,col,e);this.quad(A,B,C,D,col,e);
 }
 beam(a,b,w,h,c,e=0){const x=b[0]-a[0],z=b[2]-a[2];this.box((a[0]+b[0])/2,a[1],(a[2]+b[2])/2,w,h,Math.hypot(x,z)+.035,c,e,Math.atan2(x,z));}
 ring(cx,y,cz,a,b,c,e=0,N=64){for(let j=0;j<N;j++){const p=j*TAU/N,q=(j+1)*TAU/N;const pt=(t,r)=>[cx+Math.sin(t)*r,y,cz+Math.cos(t)*r];this.quad(pt(p,a),pt(p,b),pt(q,b),pt(q,a),c,e,[0,1,0]);}}
}
const floor=(m,y,c,s)=>m.quad([-s,y,s],[s,y,s],[s,y,-s],[-s,y,-s],c,0,[0,1,0]);
const point=(p,w,y)=>[p.x+p.nx*w,y,p.z+p.nz*w];
function strip(m,t,start,end,lo,hi,y,col,em=0){const a=at(t,start),b=at(t,end);m.quad(point(a,lo,y),point(a,hi,y),point(b,hi,y),point(b,lo,y),col,em,[0,1,0]);}
function rng(seed){return ()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};}
function terrain(t){
 const m=new Mesh(),theme=themeFor(t),w=t.width, r=rng(174+t.map*347);floor(m,-.075,rgb(theme.land),380);
 for(let i=0;i<t.p.length;i++){
  const a=t.p[i],b=t.p[(i+1)%t.p.length],p=(o,y)=>point(a,o,y),q=(o,y)=>point(b,o,y);
  const slab=(x,z,y,c,e=0)=>m.quad(p(x,y),p(z,y),q(z,y),q(x,y),c,e,[0,1,0]);
  const road=palette(theme.road,.91+r()*.13);slab(-w,w,.008,road);
  for(const side of [-1,1]){
   slab(w*side,(w+3.48)*side,.014,palette(theme.shoulder,.91+r()*.2));
   slab((w-.13)*side,(w+.005)*side,.025,[.72,.75,.74],.12);
   slab((w+.1)*side,(w+.56)*side,.025,i%4<2?rgb(theme.glow):[.78,.79,.81],i%4<2?.45:0);
   const o=(w+3.15)*side, oo=(w+3.55)*side;
   m.quad(p(o,0),q(o,0),q(o,.75),p(o,.75),rgb(theme.wall));
   m.quad(p(o,.75),q(o,.75),q(oo,.75),p(oo,.75),palette(theme.wall,1.35),0,[0,1,0]);
   m.quad(p(o,.67),q(o,.67),q(o,.72),p(o,.72),rgb(theme.glow),i%7===0?1:.30);
   if(i%11===0){const u=p(oo,.01),h=5.7+r()*1.7;m.box(u[0],0,u[2],.12,h,.12,[.31,.37,.45]);m.box(u[0]-.3*a.nx*side,h,u[2]-.3*a.nz*side,.75,.08,.32,rgb(theme.light),1,a.head+Math.PI/2);slab((w-1.1)*side,(w-.65)*side,.027,palette(theme.light,.52),.2);}
  }
 }
 for(let s=11;s<t.len;s+=11){if(s>t.len-3)break;strip(m,t,s,Math.min(t.len-.2,s+4.4),-.075,.075,.023,[.62,.65,.69],.10);}
 for(let j=0;j<14;j++)for(let k=0;k<2;k++)strip(m,t,k*.67,(k+1)*.67,-w+j*2*w/14,-w+(j+1)*2*w/14,.026,(j+k)%2?[.84,.86,.84]:[.10,.13,.18],.08);
 for(let j=0;j<8;j++){
  const s=-7-Math.floor(j/2)*7,w=j%2===0?-2.6:2.6;
  strip(m,t,s-2.45,s-2.22,w-1.16,w+1.16,.028,[.72,.75,.76]);
  strip(m,t,s-2.45,s-1.40,w-1.16,w-.99,.028,[.72,.75,.76]);strip(m,t,s-2.45,s-1.40,w+.99,w+1.16,.028,[.72,.75,.76]);
 }
 const gate=at(t,3), A=point(gate,-w-2.2,0),B=point(gate,w+2.2,0);m.box(A[0],0,A[2],.42,5.1,.55,rgb(theme.wall),.15,gate.head);m.box(B[0],0,B[2],.42,5.1,.55,rgb(theme.wall),.15,gate.head);
 m.beam([A[0],4.75,A[2]],[B[0],4.75,B[2]],.76,1.1,[.10,.14,.20]);m.beam([A[0],4.70,A[2]],[B[0],4.70,B[2]],.83,.09,rgb(theme.glow),1);
 for(let k=-2;k<=2;k++){const Q=point(gate,k*1.03,5.07);m.box(Q[0],Q[1],Q[2],.58,.33,.86,k===0?[.92,.95,.94]:rgb(theme.glow),1,gate.head);}
 // Direction boards flag the tightest corners before turn-in.
 let lastBoard=-25;
 for(let s=14;s<t.len-16;s+=5){
  const delta=angle(at(t,s+7).head-at(t,s-7).head);if(Math.abs(delta)<.68||s-lastBoard<27)continue;lastBoard=s;
  const a=at(t,s-9),sign=Math.sign(delta),p=point(a,-sign*(w+2.45),0),f=[Math.sin(a.head),0,Math.cos(a.head)],Q=(u,y,v)=>[p[0]+a.nx*u+f[0]*v,y,p[2]+a.nz*u+f[2]*v];
  m.box(p[0],0,p[2],.14,1.85,.14,[.32,.35,.42]);m.box(p[0],1.62,p[2],2.06,.83,.14,[.10,.15,.21],.1,a.head);
  for(let j=-1;j<=1;j++){
   const O=(u,y)=>Q(j*.55+sign*u,y,-.077);
   m.quad(O(-.20,1.80),O(-.07,1.80),O(.21,2.04),O(.07,2.04),rgb(theme.glow),.9);
   m.quad(O(-.20,2.28),O(-.07,2.28),O(.21,2.04),O(.07,2.04),rgb(theme.glow),.9);
  }
 }
 for(let k=0;k<410;k++){
  const x=(r()-.5)*550,z=(r()-.5)*510,g=locate(t,x,z);if(Math.hypot(x-g.x,z-g.z)<w+9)continue;
  if(t.theme===2){
   const w=3+r()*17,h=2+r()*22,d=4+r()*16,y=-.05,rot=r()*TAU;
   if(Math.hypot(x-g.x,z-g.z)<t.width+4+Math.hypot(w,d))continue;
   const p=(i,f,hh)=>[x+Math.sin(i*TAU/6+rot)*w*f,y+hh,z+Math.cos(i*TAU/6+rot)*d*f];
   for(let j=0;j<6;j++){const k=j+1, c=palette(theme.land,.82+r()*.45);m.quad(p(j,1,0),p(k,1,0),p(k,.54,h*.73),p(j,.54,h*.73),c);m.tri(p(j,.54,h*.73),p(k,.54,h*.73),[x+2,h,z-1],palette(theme.haze,.72+r()*.19));}
  }else{
   const isContainer=t.theme===0&&r()<.78, w=isContainer?5+r()*5:6+r()*12,d=isContainer?3+r()*3:7+r()*9,h=isContainer?2.8*(r()>.6?2:1):10+r()*(t.theme===0?24:53);
   if(Math.hypot(x-g.x,z-g.z)<t.width+4+Math.hypot(w,d)*.5)continue;
   const base=palette(isContainer?(r()>.53?'#384b57':'#68434c'):theme.wall,.52+r()*.36);m.box(x,0,z,w,h,d,base);m.box(x,h,z,w+.2,.23,d+.2,palette(theme.wall,.62));
   if(isContainer){for(let s=-w/2+.36;s<w/2;s+=.65)m.box(x+s,.2,z,w*.016,h-.42,d+.055,palette(theme.wall,.91));}
   else{
    const lit=r()<.44?rgb(theme.glow):rgb(theme.light);
    for(let y=2.1;y<h-1;y+=2.8)for(let s=-w/2+1.3;s<w/2-.5;s+=2.4)if(r()>.47)for(const side of [-1,1]){const a=x+s,b=z+side*(d/2+.025);m.quad([a-.525,y,b],[a+.525,y,b],[a+.525,y+.60,b],[a-.525,y+.60,b],lit,.65,[0,0,side]);}
    for(let y=2.1;y<h-1;y+=3.6)for(let s=-d/2+1.5;s<d/2-.5;s+=2.7)if(r()>.55)for(const side of [-1,1]){const a=x+side*(w/2+.025),b=z+s;m.quad([a,y,b-.425],[a,y,b+.425],[a,y+.56,b+.425],[a,y+.56,b-.425],lit,.67,[side,0,0]);}
    if(r()>.62)m.box(x,h+.22,z,w*.62,.17,d+.08,lit,.8);
   }
  }
 }
 return m;
}
function showroom(){
 const m=new Mesh();floor(m,-.021,[.11,.14,.20],120);
 m.ring(0,.008,0,0,4.65,[.19,.23,.28],0,100);m.ring(0,.014,0,4.52,4.63,[.77,.92,.27],.7,100);m.ring(0,.005,0,5.05,5.11,[.38,.47,.56],.14,100);m.ring(0,.005,0,7.95,7.98,[.38,.47,.56],.1,110);
 for(let k=-13;k<=13;k++){m.box(k*2.3,-.013,0,.022,.01,66,[.24,.30,.35]);m.box(0,-.013,k*2.3,66,.01,.022,[.24,.30,.35]);}
 for(let j=0;j<12;j++){
  const a=j*TAU/12,r=16,x=Math.sin(a)*r,z=Math.cos(a)*r;
  m.box(x,0,z,7,5.8,.32,[.14,.19,.26],0,a);m.box(x,3.9,z,6.3,.13,.52,[.66,.83,.94],.83,a);
  m.box(x,0,z-0.2,7.2,.16,.55,[.33,.39,.48],0,a);
 }
 return m;
}
// Original procedural bodywork, proportions in meters; z is forward. Each chassis
// has its own silhouette, arches, glazing, lamp arrangement and aero hardware.
const STEEL=[.66,.72,.79], BLACK=[.036,.047,.062], CHARCOAL=[.107,.128,.156], WHITE=[.98,.98,.98];
const BUILDS=[
 {type:'turbo', R:.350, hw:.162, axle:[-1.395,1.355], hub:[.972,.966], arch:.383,
  skin:[[-2.28,.805,.30,.56,.653],[-2.18,.942,.25,.651,.734],[-1.94,1.056,.23,.722,.783],[-1.55,1.091,.222,.754,.802],[-1.22,1.062,.214,.749,.795],[-.89,1.014,.207,.69,.746],[-.29,.991,.193,.657,.707],[.56,1.004,.198,.656,.702],[1.095,1.073,.218,.734,.766],[1.46,1.062,.22,.738,.764],[1.78,1.019,.232,.704,.729],[2.10,.945,.259,.627,.657],[2.26,.811,.295,.533,.579]],
  glass:[[-1.70,.710,.785],[-.73,.572,1.184],[.13,.545,1.224],[.99,.734,.769]]},
 {type:'tuner', R:.345, hw:.157, axle:[-1.338,1.327], hub:[.965,.960], arch:.378,
  skin:[[-2.19,.825,.275,.56,.635],[-2.06,.942,.228,.64,.713],[-1.73,1.041,.218,.721,.760],[-1.36,1.079,.214,.735,.778],[-.96,1.039,.212,.676,.723],[-.40,.991,.203,.641,.715],[.32,.985,.195,.625,.689],[.90,1.024,.208,.691,.729],[1.28,1.055,.209,.718,.738],[1.54,1.052,.220,.717,.739],[1.91,.945,.229,.612,.661],[2.20,.801,.247,.498,.566]],
  glass:[[-1.66,.709,.760],[-.82,.590,1.246],[-.04,.559,1.274],[1.00,.753,.750]]},
 {type:'muscle', R:.375, hw:.186, axle:[-1.590,1.480], hub:[1.023,.996], arch:.412,
  skin:[[-2.57,.888,.330,.648,.742],[-2.47,1.021,.286,.741,.815],[-2.18,1.101,.250,.807,.862],[-1.72,1.152,.250,.825,.870],[-1.38,1.117,.249,.812,.849],[-1.00,1.064,.242,.762,.819],[-.48,1.050,.233,.729,.793],[.39,1.052,.228,.728,.794],[1.04,1.094,.238,.790,.842],[1.48,1.109,.241,.815,.863],[1.87,1.087,.249,.795,.836],[2.33,1.041,.271,.757,.795],[2.54,.945,.319,.684,.748]],
  glass:[[-1.76,.748,.849],[-1.075,.648,1.281],[-.23,.612,1.308],[.680,.775,.824]]},
];
const materialScale=(c,k)=>c.map(x=>x*k);
function skinAt(rows,z){
 let i=0;while(i<rows.length-2&&z>rows[i+1][0])i++;
 const p=rows[i],q=rows[i+1],a=rows[Math.max(0,i-1)],b=rows[Math.min(rows.length-1,i+2)];
 const d=q[0]-p[0],t=clamp((z-p[0])/d,0,1),t2=t*t,t3=t*t2;
 return p.slice(1).map((v,k)=>{
  k++;const m=(q[k]-a[k])/(q[0]-a[0]),n=(b[k]-p[k])/(b[0]-p[0]);
  return clamp((2*t3-3*t2+1)*v+(t3-2*t2+t)*m*d+(-2*t3+3*t2)*q[k]+(t3-t2)*n*d,Math.min(v,q[k])-.02,Math.max(v,q[k])+.02);
 });
}
function surf(m,fn,[ulo,uhi],[zlo,zhi],nu,nz,base,outer){
 const points=[];
 for(let j=0;j<=nz;j++){
  const z=mix(zlo,zhi,j/nz),row=[];
  for(let k=0;k<=nu;k++){
   const u=mix(ulo,uhi,k/nu),p=fn(u,z);
   const du=sub(fn(Math.min(uhi,u+.0025),z),fn(Math.max(ulo,u-.0025),z));
   const dz=sub(fn(u,Math.min(zhi,z+.007)),fn(u,Math.max(zlo,z-.007)));
   let n=unit(cross(du,dz));if(dot(n,outer)<0)n=n.map(v=>-v);
   if(Math.hypot(...n)<.2)n=outer;
   row.push([p,n,typeof base==='function'?base(u,z):base,0]);
  }
  points.push(row);
 }
 for(let j=0;j<nz;j++)for(let k=0;k<nu;k++){
  const a=points[j][k],b=points[j][k+1],c=points[j+1][k+1],d=points[j+1][k];
  for(const v of [a,b,c,a,c,d])m.vert(...v);
 }
}
function polygon(m,points,color,e=0,n=null){for(let i=1;i+1<points.length;i++)m.tri(points[0],points[i],points[i+1],color,e,n);}
function diskZ(m,x,y,z,rx,ry,color,e=0,facing=1,n=18){
 for(let i=0;i<n;i++){
  const a=i*TAU/n,b=(i+1)*TAU/n;
  m.tri([x,y,z],[x+Math.cos(a)*rx,y+Math.sin(a)*ry,z],[x+Math.cos(b)*rx,y+Math.sin(b)*ry,z],color,e,[0,0,facing]);
 }
}
function stripXYZ(m,a,b,delta,col,e=0,normal=null){const shift=v=>v.map((x,i)=>x+delta[i]);m.quad(a,b,shift(b),shift(a),col,e,normal);}
export function buildCar(shape){
 const spec=BUILDS[shape], {skin,axle,hub,R,hw,arch}=spec;
 const body=new Mesh(),hard=new Mesh(),glass=new Mesh(),metal=new Mesh(),lights=new Mesh(),brake=new Mesh(),wing=new Mesh();
 const lo=skin[0][0], hi=skin.at(-1)[0], isMuscle=shape===2;
 const lower=(z,y)=>{
  let cut=0;
  for(const f of axle){const d=Math.abs(z-f);if(d<arch)cut=Math.max(cut,(R+.014+Math.sqrt(arch*arch-d*d)-y)*clamp((arch-d)/.037,0,1));}
  return y+Math.max(0,cut);
 };
 const side=(sg,z,u,offset=0)=>{
  const [w,yb,upper]=skinAt(skin,z), floor=Math.min(upper-.026,lower(z,yb)), y=mix(floor,upper,u);
  const height=clamp((y-yb)/Math.max(.02,upper-yb),0,1);
  return [sg*(w*(.878+.122*Math.sin(height*Math.PI*.5))+offset),y,z];
 };
 const deck=(x,z,offset=0)=>{
  const [w,,upper,top]=skinAt(skin,z);
  return [x*w,upper+(top-upper)*(1-Math.pow(Math.abs(x),isMuscle?3.1:2.35))+offset,z];
 };
 for(const sg of [-1,1])surf(body,(u,z)=>side(sg,z,u),[0,1],[lo,hi],7,88,u=>materialScale(WHITE,.88+u*.12),[sg,0,0]);
 surf(body,(u,z)=>deck(u,z),[-1,1],[lo,hi],16,78,WHITE,[0,1,0]);
 // The charcoal sill is recessed; arch lips trace the actual wheel openings.
 for(const sg of [-1,1]){
  for(let k=0;k<87;k++){
   const a=mix(lo,hi,k/87),b=mix(lo,hi,(k+1)/87);
   const near=axle.some(f=>Math.abs((a+b)/2-f)<arch+.015);
   const u=near?.047:.072;
   hard.quad(side(sg,a,0,.012),side(sg,b,0,.012),side(sg,b,u,.014),side(sg,a,u,.014),near?[.089,.106,.128]:BLACK,0,[sg,0,0]);
   if(near)body.quad(side(sg,a,u,.011),side(sg,b,u,.011),side(sg,b,u+.055,.021),side(sg,a,u+.055,.021),[.97,.96,.96],0,[sg,.1,0]);
  }
  for(const z of [-.78,.67]){const a=side(sg,z,.22,.017),b=side(sg,z+.035,.8,.017);stripXYZ(hard,a,b,[0,0,.011],[.055,.069,.085],0,[sg,0,0]);}
  const h=side(sg,-.53,.79,.033);metal.box(h[0],h[1],h[2],.024,.025,.146,STEEL);
  const mir=side(sg,.68,.96,.055);body.box(mir[0],mir[1]+.01,mir[2]-.05,.227,.076,.174,[.85,.86,.87],0,sg*.18);
  metal.box(mir[0],mir[1]+.028,mir[2]-.145,.119,.045,.013,[.51,.69,.79]);
  const za=axle[0]+arch+.05,zb=axle[1]-arch-.045;
  const a=side(sg,za,.073,.017),b=side(sg,zb,.073,.017);
  hard.beam([a[0],a[1]-.024,a[2]],[b[0],a[1]-.024,b[2]],.076,.039,BLACK);
  if(isMuscle){const y=side(sg,0,.18,.021)[1];metal.beam([sg*1.025,y,za],[sg*1.037,y,zb],.026,.016,STEEL);}
 }
 // Domed roof and swept glass. Black seals, quarter glazing, and B pillars frame the cabin.
 const cabin=spec.glass, P=(j,s)=>[s*cabin[j][1],cabin[j][2],cabin[j][0]];
 function pane(j,m,c,detail){
  const [za,wa,ya]=cabin[j],[zb,wb,yb]=cabin[j+1];
  const shell=(u,z,off=0)=>{const t=(z-za)/(zb-za), w=mix(wa,wb,t);return [u*w,mix(ya,yb,t)+.057*(1-u*u)+off,z];};
  surf(m,(u,z)=>shell(u,z),[-1,1],[za,zb],12,16,c,[0,1,0]);
  if(detail){
   for(const s of [-1,1])surf(hard,(u,z)=>shell(u,z,.007),s<0?[-1,-.963]:[.963,1],[za,zb],1,8,BLACK,[0,1,0]);
   for(const y of [za,zb-.025])surf(hard,(u,z)=>shell(u,z,.008),[-1,1],[y,Math.min(y+.021,zb)],8,1,BLACK,[0,1,0]);
   for(const k of [.18,.20]){const z0=mix(za,zb,k),z1=Math.min(z0+.014,zb);surf(glass,(u,z)=>shell(u,z,.010),[-.86,.86],[z0,z1],10,1,[.28,.37,.47],[0,1,0]);}
  }
  return shell;
 }
 pane(0,glass,[.115,.168,.22],true);const roof=pane(1,body,[.94,.95,.96],false);pane(2,glass,[.136,.221,.295],true);
 for(const sg of [-1,1]){
  const a=P(0,sg),b=P(1,sg),c=P(2,sg),d=P(3,sg), center=a.map((x,i)=>(x+b[i]+c[i]+d[i])/4);
  hard.quad(a,b,c,d,BLACK,0,[sg,.12,0]);
  const inset=p=>p.map((x,i)=>mix(x,center[i],.065)+(i===0?sg*.009:0));
  glass.quad(inset(a),inset(b),inset(c),inset(d),[.102,.164,.222],0,[sg,.19,0]);
  const pillarA=inset(a.map((x,i)=>mix(x,d[i],.32))),pillarB=inset(b.map((x,i)=>mix(x,c[i],.29)));
  pillarA[0]+=sg*.008;pillarB[0]+=sg*.008;stripXYZ(hard,pillarA,pillarB,[0,0,.088],BLACK,0,[sg,.17,0]);
 }
 // Common bumper planes; details above them have unique silhouettes by chassis.
 const face=(m,dir,xy,col,e=0,pad=.016)=>polygon(m,xy.map(([x,y])=>[x,y,dir>0?hi+pad:lo-pad]),col,e,[0,0,dir]);
 const panel=(m,dir,x0,x1,y0,y1,col,e=0,pad=.016)=>face(m,dir,[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],col,e,pad);
 for(const dir of [-1,1]){
  const z=dir>0?hi:lo,[w,yb,upper]=skinAt(skin,z);
  for(const s of [-1,1])for(let j=0;j<8;j++){
   const a=side(s,z,j/8),b=side(s,z,(j+1)/8);
   body.quad([0,a[1],z],a,b,[0,b[1],z],WHITE,0,[0,0,dir]);
  }
  for(let j=0;j<16;j++){
   const a=deck(-1+j/8,z),b=deck(-1+(j+1)/8,z);
   body.quad([a[0],upper-.006,z],[b[0],upper-.006,z],b,a,WHITE,0,[0,0,dir]);
  }
  hard.box(0,yb-.053,z,w*1.93,.049,.17,BLACK);
 }
 // Hood vents and front cooling stack, sunk into the bumper with emissive projectors.
 function lamp(dir,x,y,zpad,rx,ry,c){const z=(dir>0?hi:lo)+dir*zpad;diskZ(metal,x,y,z-dir*.006,rx*1.19,ry*1.19,[.13,.17,.21],.06,dir);diskZ(lights,x,y,z,rx,ry,c,.95,dir);}
 const frost=[.70,.91,1], red=[1,.12,.26], hot=[1,.18,.31], amber=[1,.48,.12];
 if(shape<2){
  const wide=shape===0?.573:.652, by=shape===0?.32:.272, ty=shape===0?.453:.403;
  face(hard,1,[[-wide,by],[wide,by],[wide*.92,ty],[-wide*.92,ty]],BLACK,.03,.027);
  for(let j=0;j<6;j++)panel(metal,1,-wide*.77,wide*.77,by+.018+j*.015,by+.023+j*.015,[.33+j*.036,.41+j*.034,.48+j*.031],.05,.032);
  for(const s of [-1,1]){
   if(shape===0){
    face(hard,1,[[s*.468,.470],[s*.729,.447],[s*.780,.500],[s*.684,.536],[s*.492,.531]],BLACK,0,.024);
    face(lights,1,[[s*.503,.506],[s*.683,.470],[s*.743,.495],[s*.660,.519]],frost,.9,.028);
    lamp(1,s*.579,.504,.033,.043,.027,[.96,.98,1]);lamp(1,s*.676,.489,.033,.032,.020,[.68,.94,1]);
    panel(hard,-1,s*.235,s*.758,.464,.617,BLACK,.025,.022);
    for(const x of [.425,.640]){lamp(-1,s*x,.54,.030,.073,.061,red);diskZ(brake,s*x,.54,lo-.038,.066,.055,hot,1.45,-1);}
   }else{
    face(hard,1,[[s*.421,.420],[s*.687,.405],[s*.790,.449],[s*.687,.498],[s*.475,.485]],BLACK,.03,.026);
    face(lights,1,[[s*.473,.446],[s*.683,.421],[s*.761,.452],[s*.680,.476],[s*.486,.468]],frost,.95,.031);
    lamp(1,s*.638,.449,.033,.038,.020,[.96,.98,1]);
    face(lights,-1,[[s*.191,.493],[s*.784,.483],[s*.784,.559],[s*.588,.600],[s*.191,.570]],red,.84,.026);
    panel(brake,-1,s*.31,s*.705,.508,.551,hot,1.45,.034);
   }
   face(lights,1,[[s*.669,by+.014],[s*.758,by+.014],[s*.764,by+.047],[s*.673,by+.049]],amber,.93,.031);
   // Slim heat extractors sit on top of the hood, trailing the front arches.
   for(let j=0;j<5;j++){
    const z0=1.38+j*.079,x=s*(shape===0?.47:.53);
    surf(hard,(u,z)=>deck(u,z,.009),[Math.min(x,x+s*.207),Math.max(x,x+s*.207)],[z0,z0+.030],3,1,BLACK,[0,1,0]);
   }
  }
  if(shape===1)panel(lights,-1,-.190,.190,.510,.548,red,.68,.029);
 }else{
  panel(hard,1,-.904,.904,.436,.671,BLACK,.03,.025);
  for(let j=0;j<7;j++)panel(metal,1,-.874,.874,.455+j*.03,.458+j*.03,[.25,.31,.38],.045,.030);
  panel(metal,1,-.929,.929,.378,.422,STEEL,.08,.037);
  panel(metal,-1,-.902,.902,.367,.418,STEEL,.08,.037);
  panel(hard,-1,-.888,.888,.487,.644,BLACK,.03,.026);
  for(const s of [-1,1]){
   for(const x of [.680,.835])lamp(1,s*x,.538,.036,.053,.049,[.98,.84,.54]);
   panel(lights,1,s*.687,s*.899,.310,.351,amber,.74,.030);
   panel(lights,-1,s*.146,s*.834,.525,.591,red,.85,.032);
   panel(brake,-1,s*.163,s*.816,.531,.586,hot,1.60,.040);
  }
  // Blower case, pulley, fins, and a three-bore scoop over the long hood.
  const by=deck(0,1.38)[1];hard.box(0,by-.028,1.37,.803,.072,.795,BLACK);
  metal.box(0,by+.026,1.38,.664,.201,.643,[.48,.54,.60]);
  for(const s of [-1,1])for(let j=0;j<6;j++)metal.box(s*.335,by+.053+j*.024,1.38,.046,.011,.552,[.76,.82,.87]);
  metal.box(0,by+.231,1.40,.745,.149,.617,[.59,.67,.75]);
  for(const x of [-.224,0,.224]){
   diskZ(hard,x,by+.314,1.722,.102,.063,BLACK,.0);
   diskZ(metal,x,by+.314,1.727,.094,.053,[.38,.43,.49],.03);
   diskZ(lights,x,by+.309,1.732,.078,.038,[.73,.115,.08],.18);
  }
 }
 panel(hard,-1,-.223,.223,.413,.481,BLACK,.04,.033);
 panel(metal,-1,-.173,.173,.426,.464,[.58,.67,.73],.10,.038);
 for(const x of [-.114,-.065,-.017,.031,.078,.125])panel(hard,-1,x,x+.010,.435,.456,[.15,.17,.21],0,.041);
 for(const s of [-1,1]){
  const x=s*(isMuscle?.765:.735), z=lo+.081,y=shape===1?.263:.285;
  diskZ(metal,x,y,z-.125,.093,.063,[.42,.49,.57],.08,-1);
  diskZ(hard,x,y,z-.130,.068,.042,BLACK,.0,-1);
 }
 // The removable rear wing is specific to each chassis.
 {
  const z=lo+(shape===1?.407:.374), h=deck(0,z)[1], raise=shape===0?.294:shape===1?.191:.078, wx=shape===2?1.025:.982;
  for(const s of [-1,1]){
   const x=s*.566;wing.box(x,h-.018,z,.077,raise+.042,.131,[.45,.52,.60]);
   if(shape!==2)wing.box(s*wx,h+raise-.014,z-.012,.051,.120,.400,[.74,.78,.83]);
  }
  for(let s=0;s<19;s++){
   const xa=mix(-wx,wx,s/19),xb=mix(-wx,wx,(s+1)/19),ya=h+raise+(1-(xa/wx)**2)*.040,yb=h+raise+(1-(xb/wx)**2)*.040;
   wing.quad([xa,ya,z-.203],[xb,yb,z-.203],[xb,yb-.040,z+.178],[xa,ya-.040,z+.178],[.86,.88,.91],0,[0,1,0]);
   wing.quad([xa,ya-.043,z-.203],[xb,yb-.043,z-.203],[xb,yb,z-.203],[xa,ya,z-.203],[.505,.55,.64],0,[0,0,-1]);
  }
 }
 const decals=[];
 const hoodStart=cabin[3][0]+.013, tailStop=cabin[0][0]-.013;
 const bonnet=(m,a,b,start,end,c)=>surf(m,(u,z)=>deck(u,z,.012),[a,b],[start,end],4,32,c,[0,1,0]);
 const ribbon=(m,sg,points,col,offset=.024)=>{
  for(let j=0;j+1<points.length;j++){
   const [z0,a,b]=points[j],[z1,c,d]=points[j+1]; const N=Math.max(1,Math.ceil((z1-z0)/.11));
   for(let i=0;i<N;i++){
    const t=i/N,q=(i+1)/N;const p=(v,s)=>side(sg,mix(z0,z1,s),mix(v===0?a:b,v===0?c:d,s),offset);
    m.quad(p(0,t),p(0,q),p(1,q),p(1,t),col,.03,[sg,.17,0]);
   }
  }
 };
 for(let i=0;i<7;i++){
  const m=new Mesh();
  if(i===1||i===2||i===6){
   const bands=i===1?[[-.224,-.114],[.114,.224]]:i===2?[[.278,.515]]:[[-.357,-.326],[.326,.357]];
   for(const [a,b] of bands){bonnet(m,a,b,hoodStart,hi-.052,WHITE);bonnet(m,a,b,lo+.043,tailStop,WHITE);
    if(i!==6)surf(m,(u,z)=>roof(u,z,.011),[a,b],[cabin[1][0]+.018,cabin[2][0]-.018],4,13,WHITE,[0,1,0]);}
  }
  if(i===5){bonnet(m,-.756,.756,hoodStart,hi-.035,[.13,.164,.195]);for(const s of [-1,1])bonnet(m,Math.min(s*.781,s*.724),Math.max(s*.781,s*.724),hoodStart,hi-.035,WHITE);}
  for(const sg of [-1,1]){
   if(i===3)ribbon(m,sg,[[-1.36,.27,.31],[-.81,.27,.64],[.24,.47,.68],[1.03,.70,.74]],WHITE);
   if(i===4){
    ribbon(m,sg,[[-1.779,.39,.47],[-1.02,.24,.53],[-.42,.36,.48],[-.12,.31,.73],[.45,.39,.62],[1.18,.58,.64]],[.92,.95,1]);
    ribbon(m,sg,[[-1.60,.36,.39],[-.88,.24,.35],[-.38,.17,.34],[.06,.31,.43],[.56,.40,.49],[1.09,.52,.55]],[.72,.83,.88],.028);
   }
   if(i===5){
    ribbon(m,sg,[[-1.74,.64,.68],[-1.06,.39,.53],[-.39,.52,.83],[-.17,.38,.49],[.42,.52,.69],[1.24,.63,.66]],WHITE);
    ribbon(m,sg,[[-1.54,.53,.57],[-.85,.22,.30],[-.23,.30,.37],[.75,.50,.54]],[.66,.83,1],.027);
   }
   if(i===6)ribbon(m,sg,[[lo+.22,.402,.444],[axle[0],.44,.49],[.22,.407,.449],[hi-.18,.415,.449]],WHITE);
  }
  decals.push(m);
 }
 return {body,hard,glass,metal,lights,brake,wing,decals,R,hw,axle,hub,W:Math.max(...hub),F:Math.max(Math.abs(lo),hi)/2.30};
}
export function wheel(rim){
 const m=new Mesh(), R=1, N=36, ax=1;
 const pp=(x,r,a)=>[x,r*Math.sin(a),r*Math.cos(a)];
 const profile=[[-.98,.70],[-1.00,.83],[-.88,.944],[-.60,.986],[-.31,1.00],[.31,1.00],[.60,.986],[.88,.944],[1.00,.83],[.98,.70]];
 for(let i=0;i<N;i++){
  const a=i*TAU/N,b=(i+1)*TAU/N,mid=(a+b)*.5;
  for(let j=0;j+1<profile.length;j++){
   const [x,r]=profile[j],[y,s]=profile[j+1], n=unit([r-s,Math.sin(mid)*(y-x),Math.cos(mid)*(y-x)]);
   const c=j===4?(i%3===0?[.055,.064,.074]:[.076,.084,.093]):[.081,.091,.105];
   m.quad(pp(x,r,a),pp(y,s,a),pp(y,s,b),pp(x,r,b),c,0,n);
  }
  for(const sign of [-1,1]){
   const n=[sign,0,0],x=sign*.988,lip=rim===3?.759:.781,disc=sign*(rim===3?.68:.72);
   m.quad(pp(x,.812,a),pp(x,.812,b),pp(x,lip,b),pp(x,lip,a),[.67,.74,.82],.09,n);
   m.quad(pp(x,lip,a),pp(x,lip,b),pp(disc,lip-.076,b),pp(disc,lip-.076,a),rim===2?[.40,.34,.24]:[.30,.37,.46],.035,n);
   m.quad(pp(disc,.584,a),pp(disc,.584,b),pp(disc,.228,b),pp(disc,.228,a),[.24,.29,.34],.03,n);
   m.tri(pp(sign*.925,.171,a),pp(sign*.925,.171,b),[sign*.925,0,0],[.52,.57,.65],.1,n);
   if(i%3===0)m.quad(pp(disc+sign*.004,.53,a),pp(disc+sign*.004,.50,a),pp(disc+sign*.004,.47,a+.048),pp(disc+sign*.004,.50,a+.060),BLACK,0,n);
  }
 }
 const count=[5,10,12,5][rim], col=[[.73,.80,.88],[.29,.37,.47],[.77,.53,.27],[.68,.70,.76]][rim], width=[.18,.081,.074,.18][rim];
 for(let j=0;j<count;j++)for(const s of [-1,1]){
  const a=j*TAU/count+(rim===1&&j%2===0?.075:0),o=s*(rim===3?.83:.946),inner=s*.955, n=[s,0,0];
  m.quad(pp(inner,.157,a-width),pp(o,.687,a-.015),pp(o,.693,a+width),pp(inner,.173,a+width*.75),col,.09,n);
  m.quad(pp(inner+s*.003,.181,a-width),pp(o+s*.004,.685,a-.015),pp(o+s*.004,.685,a+.023),pp(inner+s*.003,.19,a-width+.04),materialScale(col,1.16),.10,n);
 }
 return m;
}
function caliper(){const m=new Mesh();for(const s of [-1,1])m.box(s*.74,.265,-.52,.25,.36,.22,[.94,.185,.085],.24);return m;}
function neonMat(){
 const m=new Mesh(),N=40;
 const pt=(a,r)=>[Math.sin(a)*1.88*r,.043,Math.cos(a)*2.54*r];
 for(let j=0;j<N;j++){
  const a=j*TAU/N,b=(j+1)*TAU/N,n=[0,1,0],v=(p,k)=>m.vert(p,n,[1,1,1,k],.95);
  v([0,.043,0],.16);v(pt(a,.64),.29);v(pt(b,.64),.29);
  v(pt(a,.64),.29);v(pt(a,1),0);v(pt(b,1),0);v(pt(a,.64),.29);v(pt(b,1),0);v(pt(b,.64),.29);
 }
 return m;
}
function shadow(){const m=new Mesh(),N=32;for(let j=0;j<N;j++){const a=j*TAU/N,b=(j+1)*TAU/N;const P=t=>[Math.sin(t)*1.47,.033,Math.cos(t)*2.72];m.vert([0,.033,0],[0,1,0],[.012,.019,.025,.82],1);m.vert(P(a),[0,1,0],[.012,.019,.025,0],1);m.vert(P(b),[0,1,0],[.012,.019,.025,0],1);}return m;}
function glProgram(gl,v,f){
 const p=gl.createProgram();for(const [k,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const s=gl.createShader(k);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));gl.attachShader(p,s);gl.deleteShader(s);}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p;
}
export class Renderer{
 constructor(canvas){
  this.canvas=canvas;const gl=this.gl=canvas.getContext('webgl',{antialias:true,alpha:false,preserveDrawingBuffer:false});
  if(!gl)throw new Error('WebGL is unavailable. Enable hardware acceleration or try another desktop browser.');
  this.p=glProgram(gl,VERT,FRAG);this.sp=glProgram(gl,SV,SF);
  this.loc=Object.fromEntries(['p','n','col','emiss'].map(k=>[k,gl.getAttribLocation(this.p,k)]));
  this.un=Object.fromEntries(['vp','world','tint','eye','haze','lamp','fogScale','coat'].map(k=>[k,gl.getUniformLocation(this.p,k)]));
  this.sl=Object.fromEntries(['sky','haze','horizon','moon','orb','pitch','aspect'].map(k=>[k,gl.getUniformLocation(this.sp,k)]));this.sq=gl.getAttribLocation(this.sp,'q');
  this.skyMesh=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.skyMesh);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  this.track=new Map();this.studio=this.upload(showroom());this.sh=this.upload(shadow());this.neon=this.upload(neonMat());this.caliper=this.upload(caliper());this.cars=Array.from({length:3},(_,i)=>{const c=buildCar(i);for(const k of ['body','hard','glass','metal','lights','brake','wing'])c[k]=this.upload(c[k]);c.decals=c.decals.map(m=>this.upload(m));return c;});this.wheels=[0,1,2,3].map(k=>this.upload(wheel(k)));this.cam=null;this.spin=0;this.resetDriftFX();
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 }
 upload(mesh){const gl=this.gl,b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.v),gl.STATIC_DRAW);return {b,n:mesh.v.length/11};}
 trackMesh(t){
  let m=this.track.get(t.map);
  if(m)this.track.delete(t.map);
  else{
   if(this.track.size>=3){const key=this.track.keys().next().value;this.gl.deleteBuffer?.(this.track.get(key).b);this.track.delete(key);}
   m=this.upload(terrain(t));
  }
  this.track.set(t.map,m);return m;
 }
 draw(m,world=identity,tint=[1,1,1],coat=0){
  if(!m.n)return;const gl=this.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER,m.b);
  for(const [k,n,start] of [['p',3,0],['n',3,3],['col',4,6],['emiss',1,10]]){const i=this.loc[k];gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,44,start*4);}
  gl.uniformMatrix4fv(this.un.world,false,world);gl.uniform3fv(this.un.tint,tint);gl.uniform1f(this.un.coat,coat);gl.drawArrays(gl.TRIANGLES,0,m.n);
 }
 resetDriftFX(){this.skids=[];this.smoke=[];this.driftEmit=new Map();this.driftClock=0;}
 updateDriftFX(track,cars,dt){
  if(dt<=0)return;
  this.driftClock+=dt;
  for(const p of this.smoke){p.age+=dt;p.x+=p.dx*dt;p.z+=p.dz*dt;}
  this.smoke=this.smoke.filter(p=>p.age<p.life);
  for(const c of cars){
   let e=this.driftEmit.get(c.id);
   if(!e){e={time:0,xy:null};this.driftEmit.set(c.id,e);}
   const speed=Math.hypot(c.vx,c.vz),slip=Math.abs(c.slip??0),load=c.driftLoad??0;
   if(c.finish!==null||speed<8.5||(slip<.15&&load<.68)){e.xy=null;e.time=0;continue;}
   const mesh=this.cars[c.tune.car], w=mesh.hub[0],f=-mesh.axle[0], sin=Math.sin(c.a),cos=Math.cos(c.a);
   const xy=[-1,1].map(side=>[c.x-f*sin+w*side*cos,c.z-f*cos-w*side*sin]);
   const severity=clamp(Math.max(slip*1.52,load*.48),.18,1);
   const ground=locate(track,c.x,c.z,c.idx);
   if(Math.abs(ground.off)<track.width-.8){
    const prev=e.xy, step=prev?Math.hypot(xy[0][0]-prev[0][0],xy[0][1]-prev[0][1]):0;
    if(!prev||step>4.8)e.xy=xy;
    else if(step>=.60){
     for(let i=0;i<2;i++)this.skids.push({a:prev[i],b:xy[i],at:this.driftClock,k:severity});
     e.xy=xy;
    }
   }else e.xy=null;
   e.time+=dt;
   if(e.time>=.11-severity*.055){e.time=0;
    for(const [x,z] of xy)this.smoke.push({x,z,age:0,k:severity,life:.58+severity*.51,dx:c.vx*.1+(Math.random()-.5)*.95,dz:c.vz*.1+(Math.random()-.5)*.95});
   }
  }
  if(this.skids.length>420)this.skids.splice(0,this.skids.length-420);
  while(this.skids.length&&this.driftClock-this.skids[0].at>19)this.skids.shift();
  if(this.smoke.length>96)this.smoke.splice(0,this.smoke.length-96);
 }
 drawDriftMesh(mesh,kind){
  if(!mesh.v.length)return;
  const gl=this.gl,key=kind==='marks'?'skidBuffer':'smokeBuffer';this[key]??=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,this[key]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.v),gl.DYNAMIC_DRAW);
  gl.depthMask(false);this.draw({b:this[key],n:mesh.v.length/11});gl.depthMask(true);
 }
 drawSkids(){
  const m=new Mesh();
  for(const {a,b,at,k} of this.skids){
   const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);if(d<.001)continue;
   const thickness=.072+k*.035, nx=dz/d*thickness,nz=-dx/d*thickness;
   const P=(p,v)=>[p[0]+v*nx,.032,p[1]+v*nz];
   m.quad(P(a,-1),P(a,1),P(b,1),P(b,-1),[.018,.022,.027,(.37+k*.48)*clamp((19-this.driftClock+at)/3,0,1)],.9,[0,1,0]);
  }
  this.drawDriftMesh(m,'marks');
 }
 drawSmoke(eye,target){
  if(!this.smoke.length)return;
  const f=unit(sub(target,eye)),right=unit([f[2],0,-f[0]]),up=cross(f,right),m=new Mesh(), N=9;
  const visible=this.smoke.map(p=>({p,depth:dot(sub([p.x,0,p.z],eye),f)})).filter(x=>x.depth>.32).sort((a,b)=>b.depth-a.depth);
  for(const {p} of visible){
   const amp=p.age/p.life,rad=(.32+amp*1.50)*(.72+p.k*.49),y=.19+amp*.68;
   const opacity=(.27+p.k*.18)*Math.pow(1-amp,1.5)*clamp((p.age+.025)*17,0,1);
   const center=[p.x,y,p.z], hue=[.74,.83,.88];
   const ring=(i,k)=>{const a=i*TAU/N;const X=Math.cos(a)*rad*k*1.12,Y=Math.sin(a)*rad*k*.64;return [p.x+X*right[0]+Y*up[0],Math.max(.04,y+Y*up[1]),p.z+X*right[2]+Y*up[2]];};
   const add=(v,alpha)=>m.vert(v,[0,1,0],[...hue,alpha],.70);
   for(let i=0;i<N;i++){
    const a=ring(i,.47),b=ring(i+1,.47),c=ring(i,1),d=ring(i+1,1),mid=opacity*.50;
    add(center,opacity);add(a,mid);add(b,mid);
    add(a,mid);add(c,0);add(b,mid);
    add(b,mid);add(c,0);add(d,0);
   }
  }
  this.drawDriftMesh(m,'smoke');
 }
 car(c,skip=false,dt=0){
  const t=c.tune, mesh=this.cars[t.car], gl=this.gl, mat=model(c.x,0,c.z,c.a), color=rgb(t.paint), trim=rgb(t.trim);
  const colors=[null,[.068,.79,1],[.49,.98,.15],[.64,.31,1],[1,.12,.22]];
  gl.depthMask(false);this.draw(this.sh,model(c.x,0,c.z,c.a,mesh.W,1,mesh.F));
  if(colors[t.glow])this.draw(this.neon,model(c.x,0,c.z,c.a,mesh.W,1,mesh.F),colors[t.glow]);
  gl.depthMask(true);if(skip)return;
  const sway=(c.steer||0)*.049*clamp(Math.hypot(c.vx,c.vz)/20,0,1),Cs=Math.cos(sway),Ss=Math.sin(sway);
  const roll=new Float32Array([Cs,-Ss,0,0,Ss,Cs,0,0,0,0,1,0,0,0,0,1]);
  const body=matmul(model(c.x,.006,c.z,c.a),roll);
  this.draw(mesh.body,body,color,1.3);this.draw(mesh.hard,body,undefined,.16);this.draw(mesh.glass,body,undefined,1.05);
  this.draw(mesh.metal,body,undefined,.67);this.draw(mesh.decals[t.livery],body,trim,.66);this.draw(mesh.lights,body);
  if(t.wing)this.draw(mesh.wing,body,trim.map(x=>.40+x*.60),.67);
  if(c.braking>.15)this.draw(mesh.brake,body);
  const speed=c.vx*Math.sin(c.a)+c.vz*Math.cos(c.a);
  c.wheelSpin=((c.wheelSpin||0)+speed*dt/mesh.R)%TAU;
  const cw=Math.cos(c.wheelSpin),sw=Math.sin(c.wheelSpin),r=mesh.R,hw=mesh.hw;
  const rot=new Float32Array([hw,0,0,0,0,cw*r,-sw*r,0,0,sw*r,cw*r,0,0,0,0,1]);
  for(const s of [-1,1])for(let i=0;i<2;i++){
   const width=mesh.hub[i],z=mesh.axle[i],a=i===1?(c.steer||0):0;
   const base=matmul(mat,model(s*width,r+.005,z,a));
   this.draw(this.caliper,matmul(base,model(0,0,0,0,hw,r,r)),undefined,.26);
   this.draw(this.wheels[t.rims],matmul(base,rot),undefined,.65);
  }
 }
 frame({track=null,cars=[],driver=null,tune,t,dt=.016,fxDt=dt,view=0,menu='home',orbit=0}){
  const gl=this.gl,canvas=this.canvas, ratio=Math.min(1.55,window.devicePixelRatio||1), width=Math.round(canvas.clientWidth*ratio),height=Math.round(canvas.clientHeight*ratio);
  if(!width||!height)return;if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const aspect=width/height;let eye,target,fov,speed=0,hood=false,theme=themeFor(track);
  if(!track||!driver){
   this.cam=null;const a=-.91+t*.093+orbit, compact=aspect<.9, radius=compact?12.2:menu==='garage'?8.6:9.35,y=menu==='garage'?3.1:2.96;
   const offset=compact?0:clamp(aspect*.46*radius*(menu==='garage'?.44:.39),1.6,4.6);
   const center=[Math.cos(a)*offset,0,-Math.sin(a)*offset];
   eye=[Math.sin(a)*radius+center[0],y,Math.cos(a)*radius+center[2]];target=[center[0],compact?-1.32:.47,center[2]];fov=compact?.91:.86;
  }else{
   speed=Math.hypot(driver.vx,driver.vz);const h=driver.a, d=view===0?7.40:9.65, y=view===0?3.55:5.25, wob=driver.impact*Math.sin(t*73)*.13;
   if(view===2){hood=true;eye=[driver.x+Math.sin(h)*1.58,.94,driver.z+Math.cos(h)*1.58];target=[driver.x+Math.sin(h)*12,.83,driver.z+Math.cos(h)*12];this.cam=null;}
   else{
    const chase=h+clamp(driver.slip??0,-.82,.82)*.40;
    const desired=[driver.x-Math.sin(chase)*d+Math.cos(chase)*wob,y+wob*.4,driver.z-Math.cos(chase)*d-Math.sin(chase)*wob];
    if(!this.cam||Math.hypot(this.cam[0]-desired[0],this.cam[2]-desired[2])>23)this.cam=desired;else this.cam=this.cam.map((x,i)=>mix(x,desired[i],1-Math.exp(-dt*9.7)));
    eye=this.cam;target=[driver.x+Math.sin(chase)*4.2,.91,driver.z+Math.cos(chase)*4.2];
   }
   fov=.96+clamp(speed/65,0,1)*.22;
  }
  const {vp,pitch,head}=matrix(eye,target,aspect,fov);
  gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.useProgram(this.sp);gl.bindBuffer(gl.ARRAY_BUFFER,this.skyMesh);gl.enableVertexAttribArray(this.sq);gl.vertexAttribPointer(this.sq,2,gl.FLOAT,false,0,0);
  const su=this.sl;
  for(const [k,color] of [['sky',theme.sky],['haze',theme.haze],['horizon',theme.horizon],['moon',theme.sun]])gl.uniform3fv(su[k],rgb(color));
  gl.uniform2f(su.orb,Math.sin(head-.8)*1.52,pitch+.36);gl.uniform1f(su.pitch,pitch);gl.uniform1f(su.aspect,aspect);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.useProgram(this.p);gl.uniformMatrix4fv(this.un.vp,false,vp);gl.uniform3fv(this.un.eye,eye);gl.uniform3fv(this.un.haze,rgb(theme.fog));gl.uniform3fv(this.un.lamp,rgb(theme.light));gl.uniform1f(this.un.fogScale,track?.theme===2?.0078:track?.theme===1?.007:track?.theme===0?.006:.027);
  if(track){const model=this.trackMesh(track);this.updateDriftFX(track,cars,fxDt);this.draw(model);this.drawSkids();for(const c of cars)this.car(c,hood&&c.id===driver?.id,dt);this.drawSmoke(eye,target);}
  else{this.draw(this.studio);this.car({x:0,z:0,a:.25,tune,vx:0,vz:0,steer:0,braking:0});}
 }
}
