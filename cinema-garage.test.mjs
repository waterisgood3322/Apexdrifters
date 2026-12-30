import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCar,wheel,Renderer} from '../public/render.mjs';
import {CARS,FILM_BUILDS,STOCK,cleanTune,grid,step,empty,TRACKS} from '../public/sim.mjs';
const bounds=mesh=>{
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let k=0;k<mesh.v.length;k+=11)for(let i=0;i<3;i++){min[i]=Math.min(min[i],mesh.v[k+i]);max[i]=Math.max(max[i],mesh.v[k+i]);}
 return {min,max};
};
test('Three body shells, four wheel designs and seven livery meshes use distinct bounded geometry',()=>{
 const models=CARS.map((_,i)=>buildCar(i));
 for(const m of models){
  for(const layer of ['body','hard','glass','metal','lights','brake','wing']){
   assert.ok(m[layer].v.length>60 && m[layer].v.length%33===0,layer);
   assert.ok(m[layer].v.every(Number.isFinite),layer);
  }
  assert.ok(m.body.v.length/11>14000);
  assert.equal(m.decals.length,7);
  assert.ok(m.decals.slice(1).every(d=>d.v.length&&d.v.every(Number.isFinite)));
  const {min,max}=bounds(m.body);assert.ok(min[1]>=.12&&max[1]<1.5);
 }
 assert.equal(new Set(models.map(m=>JSON.stringify(bounds(m.body)))).size,3);
 const twoT=entry=>bounds(entry).max[2]-bounds(entry).min[2];
 assert.ok(twoT(models[2].body)>twoT(models[0].body)+.5);
 assert.ok(bounds(models[2].metal).max[1]>1.19,'muscle car has a protruding blower');
 assert.equal(new Set([0,1,2,3].map(i=>JSON.stringify(wheel(i).v))).size,4);
});
test('Applying film looks changes only cosmetics; the physics trajectory and saved performance fields are identical',()=>{
 for(const [i,preset] of FILM_BUILDS.entries()){
  const saved=cleanTune({...STOCK,car:i,turbo:2,tires:2,bias:72,gearing:0,wing:false,driftDiff:1,manual:true}),look=cleanTune({...saved,...preset.look});
  for(const k of ['car','tires','turbo','gearing','bias','driftDiff','manual','wing'])assert.equal(saved[k],look[k],k);
  assert.notEqual(saved.paint,look.paint);assert.ok(look.livery>=4);
  const a=grid(TRACKS[0],'a','Driver',saved,0),b=grid(TRACKS[0],'b','Driver',look,0);
  for(let j=0;j<290;j++){
   const controls={...empty(),gas:1,up:j>83?1:0,steer:j>128?.41:0};
   step(a,controls,TRACKS[0]);step(b,controls,TRACKS[0]);
  }
  for(const k of ['x','z','a','vx','vz','gear','progress','driftLoad'])assert.equal(a[k],b[k],k);
 }
 assert.equal(cleanTune({livery:99,rims:99,glow:99}).glow,4);
 assert.equal(cleanTune({glow:'<html>'}).glow,0);
});
function captureCanvas(aspect){
 const all=[], draws=[], u={}, at={};let bound, shader, id=1;
 const nop=()=>{};
 const gl=Object.fromEntries(['enable','disable','blendFunc','depthMask','attachShader','shaderSource','compileShader','deleteShader','linkProgram','clear','enableVertexAttribArray','viewport','vertexAttribPointer','deleteBuffer'].map(k=>[k,nop]));
 for(const [i,k] of ['ARRAY_BUFFER','STATIC_DRAW','DYNAMIC_DRAW','FLOAT','TRIANGLES','VERTEX_SHADER','FRAGMENT_SHADER','BLEND','DEPTH_TEST','SRC_ALPHA','ONE_MINUS_SRC_ALPHA','COLOR_BUFFER_BIT','DEPTH_BUFFER_BIT','COMPILE_STATUS','LINK_STATUS'].entries())gl[k]=i+1;
 Object.assign(gl,{createProgram:()=>({id:id++}),createShader:()=>({}),createBuffer:()=>({}),bindBuffer:(t,b)=>{bound=b;},getAttribLocation:(p,k)=>(at[k]??=Object.keys(at).length),getUniformLocation:(p,k)=>k,getShaderParameter:()=>true,getProgramParameter:()=>true,useProgram:p=>{shader=p;},bufferData(t,data){assert.ok(data.every(Number.isFinite));bound.data=data;all.push(data);},uniform1f:(k,v)=>{u[k]=v;},uniform2f(){},uniform3fv:(k,v)=>{u[k]=[...v];},uniformMatrix4fv:(k,q,v)=>{u[k]=[...v];},drawArrays(t,first,n){assert.ok(n&&bound.data.length>=n*2);draws.push({shader:shader.id,data:bound.data,...u});}});
 return {canvas:{clientWidth:aspect>1?1440:390,clientHeight:aspect>1?810:844,getContext:()=>gl},draws,all};
}
const apply=(m,v)=>[0,1,2,3].map(i=>v.reduce((a,x,j)=>a+m[i+4*j]*x,0));
function visibleRatio(draw){
 let visible=0,tot=0;
 for(let i=0;i<draw.data.length;i+=11){
  const p=apply(draw.vp,apply(draw.world,[...draw.data.subarray(i,i+3),1]));
  if(p[3]>0&&Math.abs(p[0])<p[3]&&Math.abs(p[1])<p[3]&&Math.abs(p[2])<p[3])visible++;
  tot++;
 }
 return visible/tot;
}

test('Garage camera keeps new cars in frame and the race draws cosmetics, lights and all three chassis',()=>{
 globalThis.window={devicePixelRatio:1};
 for(const aspect of [1.77,.46]){
  const {canvas,draws}=captureCanvas(aspect),r=new Renderer(canvas);
  for(let i=0;i<3;i++){
   const tune=cleanTune({...FILM_BUILDS[i].look,car:i});
   for(let view=0;view<6;view++){
    draws.length=0;r.frame({t:0,menu:'garage',tune,orbit:view*Math.PI/3});
    const d=draws.find(d=>d.data.length===r.cars[i].body.n*11&&d.coat===1.3);
    assert.ok(d&&visibleRatio(d)>.985,`chassis ${i} portrait=${aspect<1} orbit ${view}`);
   }
  }
  const t=TRACKS[11],cars=FILM_BUILDS.map((f,i)=>grid(t,'car'+i,'Driver',cleanTune({...f.look,car:i}),i));
  cars.forEach(c=>{c.braking=.5;});draws.length=0;r.frame({t:0,track:t,cars,driver:cars[0]});
  assert.equal(draws.filter(d=>d.coat===1.3).length,3);
  assert.ok(draws.some(d=>d.data.length===r.neon.n*11&&d.tint[2]>.9));
 }
});
