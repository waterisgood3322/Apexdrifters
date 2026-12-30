import test from 'node:test';
import assert from 'node:assert/strict';
import {TRACKS,CHAPTERS,STOCK,DT,DRIFT_LINK,generatedCircuitClear,buildTrack,cleanTune,at,angle,clamp,locate,grid,step,ai,empty,collide,botTune,order} from '../public/sim.mjs';

function runBots(cars,t,laps,max){
 for(let i=1;i<=max&&cars.some(c=>c.finish===null);i++){
  for(const c of cars)if(c.finish===null){step(c,ai(c,t),t);if(c.progress>=laps*t.len)c.finish=i*DT*1000;}
  collide(cars,t);
 }
}
const slotBot=(i,level)=>({level,lane:i%2?2.6:-2.6,pace:(i%4)*.47});
const init=(s,t,tune)=>{
 const a=at(t,s), c=grid(t,'test','Test driver',tune,0);
 return Object.assign(c,{a:a.head,idx:a.i,x:a.x-a.nx*1.1,z:a.z-a.nz*1.1,progress:s,vx:Math.sin(a.head)*24,vz:Math.cos(a.head)*24,gear:2});
};

test('Nine deterministic layouts are appended while the original map IDs stay stable',()=>{
 assert.deepEqual(TRACKS.slice(0,3).map(t=>t.name),['Harbor Loop','Metro Grid','Ember Pass']);
 assert.equal(TRACKS.length,12);
 const newTracks=TRACKS.slice(3);
 assert.equal(new Set(newTracks.map(t=>t.name)).size,9);assert.equal(new Set(newTracks.map(t=>t.seed)).size,9);
 assert.equal(new Set(newTracks.map(t=>JSON.stringify(t.points))).size,9);
 for(const [i,t] of newTracks.entries()){
  assert.equal(t.map,i+3);assert.ok(t.generated);assert.ok([0,1,2].includes(t.theme));
  assert.ok(generatedCircuitClear(t),t.name);
  assert.deepEqual(buildTrack(t.map),t);
  assert.deepEqual(at(t,0),at(t,t.len));
  for(let slot=0;slot<8;slot++){
   const c=grid(t,`slot-${slot}`,'Test driver',STOCK,slot), g=locate(t,c.x,c.z,c.idx);
   assert.ok(Math.abs(g.off)<t.width && c.progress<0,t.name);
  }
 }
});

test('Eight AI starters complete two laps on every new circuit',()=>{
 for(const t of TRACKS.slice(3)){
  const cars=Array.from({length:8},(_,i)=>grid(t,`ai-${i}`,'Rival',botTune(i,2),i,slotBot(i,2)));
  runBots(cars,t,2,60*160);
  assert.equal(cars.filter(c=>c.finish!==null).length,8,t.name);
 }
});

test('Original story chapters still run through finish and progress targets',()=>{
 for(const [i,ch] of CHAPTERS.entries()){
  const t=TRACKS[ch.map], leader=grid(t,'reference','Reference',cleanTune({car:i>=3?1:0,tires:2,turbo:2,gearing:0}),0,{level:5,lane:-2.6,pace:1.8});
  const cars=[leader,...Array.from({length:ch.bots},(_,j)=>grid(t,`bot-${j}`,'Rival',botTune(j,ch.level),j+1,{...slotBot(j+1,ch.level),pace:(j%4)*.47}))];
  runBots(cars,t,ch.laps,60*275);
  assert.ok(cars.every(c=>c.finish!==null),ch.name);
  assert.ok(order(cars).indexOf(leader)<ch.goal,ch.name);
 }
});

test('Throttle prolongs a physical slide and both differential tunes can bank long drifts',()=>{
 const t=TRACKS[0];
 function replay(diff,hold){
  const c=init(112,t,cleanTune({driftDiff:diff}));let current=0,longest=0;
  for(let i=0;i<390;i++){
   let steer=i<30?1:i<72?-1:0,gas=+(i>=30&&i<hold);
   if(i>=hold){const look=at(t,c.progress+12),err=angle(Math.atan2(look.x-c.x,look.z-c.z)-c.a);steer=clamp(err*1.9-c.yaw*.4,-1,1);}
   step(c,{...empty(),gas,steer,handTap:+(i>=15)},t);
   current=c.driftActive?current+DT:0;longest=Math.max(longest,current);
  }
  return {duration:longest,c};
 }
 const early=replay(0,135), street=replay(0,218), diff=replay(1,218);
 assert.ok(street.duration>early.duration+.9);
 assert.ok(street.duration>3.5&&diff.duration>4);
 assert.ok(street.c.driftBank>=500&&diff.c.driftBank>=500);
 assert.ok(street.c.driftLoad<.1,'throttle lift eventually restores grip');
 assert.ok(DRIFT_LINK>1);
});
