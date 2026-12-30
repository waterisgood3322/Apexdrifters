import test from 'node:test';
import assert from 'node:assert/strict';
import {TRACKS,CHAPTERS,STOCK,DT,angle,at,locate,empty,grid,step,ai,collide,order,cleanInput,cleanTune,botTune} from '../public/sim.mjs';
const speed=c=>Math.hypot(c.vx,c.vz);
const input=(d)=>({...empty(),...d});
test('All circuits are closed, project onto the centerline, and hold eight grid slots',()=>{
 for(const t of TRACKS){
  assert.ok(t.len>600);assert.deepEqual(at(t,0),at(t,t.len));
  for(let s=0;s<t.len;s+=4.1){const p=at(t,s), l=locate(t,p.x,p.z,p.i);assert.ok(Math.abs(l.s-s)<.23);assert.ok(Math.abs(l.off)<.13);}
  const cars=Array.from({length:8},(_,k)=>grid(t,`${k}`,'Test',STOCK,k));
  for(const c of cars){assert.ok(c.progress<0&&c.idx>0);const p=locate(t,c.x,c.z,c.idx);assert.ok(Math.abs(p.off)<t.width);}
 }
});
test('Throttle, braking, tire choice, manual gearbox and recovery change simulated state',()=>{
 const t=TRACKS[0], car=(tune=STOCK)=>grid(t,'driver','Test',tune,0);
 const a=car(), b=car(cleanTune({...STOCK,turbo:2,tires:2})), c=car(cleanTune({...STOCK,manual:true}));
 for(let k=0;k<150;k++){step(a,input({gas:1}),t);step(b,input({gas:1}),t);}
 assert.ok(speed(a)>7);assert.ok(speed(b)>speed(a));
 const v=speed(a);for(let k=0;k<28;k++)step(a,input({brake:1}),t);assert.ok(speed(a)<v-2);
 step(c,input({up:1}),t);for(let k=0;k<10;k++)step(c,input({up:1}),t);assert.equal(c.gear,2);
 step(c,empty(),t);step(c,input({up:1}),t);assert.equal(c.gear,2);
 step(c,input({up:1,down:1}),t);assert.equal(c.gear,1);
 const s=c.progress;step(c,input({reset:1}),t);assert.equal(c.progress,s-5);step(c,empty(),t);step(c,input({reset:1}),t);assert.ok(Math.abs(c.progress-(s-5))<.1);
});
test('Reverse travel never grants forward lap progress and collision response separates cars',()=>{
 const t=TRACKS[0], a=grid(t,'a','Test',STOCK,0),b=grid(t,'b','Test',STOCK,0);b.x+=.4;
 const before=Math.hypot(b.x-a.x,b.z-a.z);collide([a,b],t);assert.ok(Math.hypot(b.x-a.x,b.z-a.z)>before);
 const s=a.progress;for(let k=0;k<240;k++)step(a,input({brake:1}),t);assert.ok(a.progress<s-3);
});
test('All six AI fields finish; a tuned, correctly driven reference car can meet every target',()=>{
 for(let ci=0;ci<CHAPTERS.length;ci++){
  const ch=CHAPTERS[ci],t=TRACKS[ch.map], cars=[grid(t,'ref','Reference',cleanTune({car:ci>=3?1:0,tires:2,turbo:2,gearing:0}),0,{level:5,lane:-2.6,pace:1.8})];
  for(let j=0;j<ch.bots;j++){const slot=j+1;cars.push(grid(t,`bot-${j}`,'AI',botTune(j,ch.level),slot,{level:ch.level,lane:slot%2?2.6:-2.6,pace:(j%4)*.47}));}
  for(let k=1;k<60*275&&cars.some(c=>c.finish===null);k++){
   for(const c of cars)if(c.finish===null){step(c,ai(c,t),t);if(c.progress>=t.len*ch.laps)c.finish=k*DT*1000;}
   collide(cars,t);
  }
  assert.ok(cars.every(c=>c.finish!==null),ch.name);
  assert.ok(order(cars).findIndex(c=>c.id==='ref')<ch.goal,ch.name);
 }
});
test('Faster AI levels increase pace on the same circuit; inputs and tunes are bounded',()=>{
 const t=TRACKS[0], times=[];
 for(let level=0;level<=5;level++){
  const c=grid(t,'a','AI',botTune(1,level),0,{level,lane:-2.6,pace:0});
  let k=0;for(;k<9000&&c.progress<t.len*2;k++)step(c,ai(c,t),t);times.push(k);
 }
 assert.ok(times[5]<times[2]&&times[2]<times[0]);assert.ok(times[5]<times[0]*.96);
 assert.deepEqual(cleanInput({gas:7,steer:-9,brake:'1',up:-1}),input({gas:1,steer:-1}));
 assert.equal(cleanTune({paint:'<x>',car:9,bias:110}).paint,STOCK.paint);assert.equal(cleanTune({car:9}).car,2);
});
