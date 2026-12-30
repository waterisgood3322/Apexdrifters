import test from 'node:test';
import assert from 'node:assert/strict';
import {Renderer} from '../public/render.mjs';
import {TRACKS,STOCK,cleanTune,grid} from '../public/sim.mjs';

// Validate mesh data, attribute ranges, draw wiring, and camera transforms without a GPU.
export function fakeGL(){
 const programs=[], draws=[];let current,bound;
 const gl={
  ARRAY_BUFFER:34962, STATIC_DRAW:35044, FLOAT:5126, TRIANGLES:4,
  VERTEX_SHADER:35633, FRAGMENT_SHADER:35632, COMPILE_STATUS:35713, LINK_STATUS:35714,
  BLEND:3042, DEPTH_TEST:2929, SRC_ALPHA:770, ONE_MINUS_SRC_ALPHA:771, COLOR_BUFFER_BIT:16384, DEPTH_BUFFER_BIT:256,
  createProgram(){const p={id:programs.length,attrs:{},uniform:{},shaders:[]};programs.push(p);return p;},
  createShader(k){return {k};},shaderSource(s,src){assert.match(src,/void main\(\)/);s.source=src;},compileShader(){},getShaderParameter(){return true;},
  attachShader(p,s){p.shaders.push(s);},deleteShader(){},linkProgram(p){assert.equal(p.shaders.length,2);},getProgramParameter(){return true;},
  getAttribLocation(p,k){p.attrs[k]??=Object.keys(p.attrs).length;return p.attrs[k];},getUniformLocation(p,k){return {p,k};},
  createBuffer(){return {};},bindBuffer(k,b){assert.equal(k,this.ARRAY_BUFFER);bound=b;},
  bufferData(k,data){assert.ok(data instanceof Float32Array&&data.length>0||data.length===0);for(const v of data)assert.ok(Number.isFinite(v));bound.data=data;},
  enable(){},disable(){},blendFunc(){},depthMask(){},enableVertexAttribArray(){},vertexAttribPointer(i,n,k,normalized,stride,start){current.pointers??={};current.pointers[i]={n,k,stride,start,bound};},
  viewport(x,y,w,h){assert.ok(w>0&&h>0);},clear(){},useProgram(p){current=p;},
  uniformMatrix4fv(l,b,m){assert.equal(m.length,16);for(const n of m)assert.ok(Number.isFinite(n));l.p.uniform[l.k]=[...m];},
  uniform3fv(l,v){assert.equal(v.length,3);assert.ok(v.every(Number.isFinite));l.p.uniform[l.k]=[...v];},uniform2f(l,a,b){assert.ok([a,b].every(Number.isFinite));},uniform1f(l,v){assert.ok(Number.isFinite(v));},
  drawArrays(k,start,n){
   assert.equal(k,this.TRIANGLES);assert.equal(n%3,0);
   const attr=current.pointers[0];assert.ok(attr.bound.data.length*4>=attr.start+(n-1)*(attr.stride||attr.n*4)+attr.n*4);
   draws.push({id:current.id,data:attr.bound.data,n,...current.uniform});
  }
 };
 return {gl,draws};
}
function project(mat,v){return Array.from({length:4},(_,i)=>v.reduce((u,a,j)=>u+a*mat[i+4*j],0));}
const green=x=>x.tint&&x.tint[1]>.9&&x.tint[2]<.3;
function onScreen(draw){
 let passed=0,sum=0;
 for(let k=0;k<draw.n;k++){
  const j=k*11, f=project(draw.vp,project(draw.world,[...draw.data.subarray(j,j+3),1]));
  if(f[3]>0&&Math.abs(f[0])<f[3]&&Math.abs(f[1])<f[3]&&Math.abs(f[2])<f[3]){passed++;sum+=f[0]/f[3];}
 }
 return {fraction:passed/draw.n,x:sum/passed};
}
test('Procedural 3D scene submits valid car, showroom, and all track meshes',()=>{
 globalThis.window={devicePixelRatio:1};
 const {gl,draws}=fakeGL(), c={clientWidth:1440,clientHeight:810,getContext:()=>gl};
 const r=new Renderer(c);r.frame({tune:STOCK,t:0});
 const shop=draws.find(green);assert.equal(onScreen(shop).fraction,1);assert.ok(onScreen(shop).x>.25);
 c.clientWidth=390;c.clientHeight=844;draws.length=0;r.frame({tune:STOCK,t:.2,menu:'garage'});assert.equal(onScreen(draws.find(green)).fraction,1);
 c.clientWidth=1280;c.clientHeight=720;
 for(const t of TRACKS){
  const driver=grid(t,'a','Driver',STOCK,0), second=grid(t,'b','Rival',cleanTune({car:2,paint:'#ff6032',livery:3,rims:2}),1);
  draws.length=0;r.frame({track:t,driver,cars:[driver,second],t:1});assert.ok(draws.some(x=>x.n>20000));
  assert.equal(onScreen(draws.find(green)).fraction,1);
  draws.length=0;r.frame({track:t,driver,cars:[driver,second],t:1,view:2});assert.equal(draws.filter(green).length,0);
 }
});

test('Client wiring opens story and garage, saves a tune, and drives and pauses a practice session',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const ids=[...html.matchAll(/\bid="([\w-]+)"/g)].map(m=>m[1]);
 const handlers={}, raf=[], data=new Map(), nodes=new Map(), {gl,draws}=fakeGL();
 const ctx=Object.fromEntries(['beginPath','moveTo','lineTo','closePath','stroke','clearRect','drawImage','arc','fill'].map(k=>[k,()=>{}]));
 const node=(id='')=>({id,dataset:{},style:{},tagName:'DIV',hidden:false,isConnected:true,clientWidth:1100,clientHeight:660,width:190,height:150,
  textContent:'',innerHTML:'',value:'',setAttribute(k,v){this[k]=v;},focus(){},closest(){return null;},addEventListener(){}, getContext(k){return k==='2d'?ctx:gl;}});
 for(const id of [...ids,'bias-label','driver-name','join-code','map-note'])nodes.set(id,node(id));
 nodes.get('modal').hidden=true;
 globalThis.window={devicePixelRatio:1,addEventListener(){}};
 globalThis.document={body:node('body'),documentElement:node('html'),getElementById:id=>nodes.get(id),createElement:()=>node(),querySelectorAll:()=>[],addEventListener:(k,v)=>{handlers[k]=v;}};
 globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 globalThis.location={search:'',origin:'http://localhost:8080',hostname:'localhost'};
 globalThis.requestAnimationFrame=cb=>raf.push(cb);
 await import('../public/app.mjs');
 const go=(action,ix)=>handlers.click({target:{closest:()=>({dataset:{action,i:ix}})}});
 const key=code=>handlers.keydown({code,target:{tagName:'BODY'},preventDefault(){}});
 const screen=()=>document.body.dataset.screen;
 assert.equal(screen(),'home');go('garage');assert.equal(screen(),'garage');assert.match(nodes.get('garage').innerHTML,/REAR|Rear wing/);
 handlers.input({target:{id:'',dataset:{tune:'paint'},type:'color',value:'#086fcb'}});
 assert.equal(JSON.parse([...data.values()][0]).tunes[0].paint,'#086fcb');
 go('home');go('online');assert.equal(screen(),'online');assert.match(nodes.get('online').innerHTML,/CREATE ROOM/);
 go('home');go('story');assert.equal(screen(),'story');assert.match(nodes.get('story').innerHTML,/First Contact/);
 go('practice');assert.equal(screen(),'race');assert.match(nodes.get('race-title').textContent,/Free Run/);
 key('KeyW');const start=performance.now();
 for(let k=1;k<=52;k++){assert.equal(raf.length,1);raf.shift()(start+k*100);draws.length=0;}
 assert.ok(Number(nodes.get('speed').textContent)>6);
 key('Escape');assert.equal(nodes.get('modal').hidden,false);assert.match(nodes.get('dialog').innerHTML,/RACE PAUSED/);
 go('exit-race');assert.equal(screen(),'story');assert.equal(nodes.get('modal').hidden,true);
});
