import test from 'node:test';
import assert from 'node:assert/strict';
import {DT, DRIFT_LINK, TRACKS, at, grid, empty, step, pack, cleanInput, cleanTune, updateDrift, collide, order} from '../public/sim.mjs';
const track=TRACKS[0], car=(tune={})=>grid(track,'you','Test driver',cleanTune(tune),0);
const angle=Math.PI/180;

test('A single handbrake tap opens the rear grip, then countersteer banks an on-track slide',()=>{
 const c=car(), a=at(track,112);
 Object.assign(c,{a:a.head,idx:a.i,x:a.x-a.nx*1.1,z:a.z-a.nz*1.1,progress:112,vx:Math.sin(a.head)*24,vz:Math.cos(a.head)*24,gear:2});
 const grip={...c};let max=0;
 for(let k=0;k<265;k++){
  const i={...empty(),gas:+(k>=30&&k<66),steer:k<30?1:k<66?-1:0,handTap:+(k>=15)};
  step(c,i,track);step(grip,{...i,handTap:0},track);
  max=Math.max(max,Math.abs(c.slip));
 }
 assert.ok(max>20*angle);
 assert.ok(c.driftBank>95);
 assert.ok(c.driftBank>grip.driftBank);
 assert.equal(c.driftBest,c.driftBank);
 assert.equal(c.driftOutcome,1);
 assert.equal(c.handPulse,0,'monotonic tap is not replayed on each input frame');
 assert.equal(pack(c).driftBank,c.driftBank);
});

test('Linked drifts raise the multiplier, then bank; off-track and spins do not award points',()=>{
 const c=car();c.vx=12;c.vz=14;
 const update=(deg,n,dist=.25,off=false)=>{c.slip=deg*angle;for(let k=0;k<n;k++)updateDrift(c,DT,dist,off,false);};
 update(25,32);assert.equal(c.driftMulti,1);assert.equal(c.driftActive,true);
 const first=c.driftCombo;
 update(1,12);assert.equal(c.driftActive,false);assert.equal(c.driftBank,0);
 update(-33,38);assert.ok(c.driftCombo>first);assert.equal(c.driftMulti,2);
 update(0,Math.ceil(DRIFT_LINK/DT)+1);assert.equal(c.driftAge,0);assert.equal(c.driftOutcome,1);assert.ok(c.driftBank>=150);
 const saved=c.driftBank;
 update(23,35);update(23,1,.25,true);assert.equal(c.driftOutcome,-1);assert.equal(c.driftBank,saved);
 update(26,36);update(74,1);assert.equal(c.driftCombo,0);assert.equal(c.driftBank,saved);
 update(28,80,0);assert.equal(c.driftBank,saved,'no donuts or stationary points');
});

test('Contact wipes the pending chain without reordering the race by points',()=>{
 const c=car(), d=grid(track,'other','Rival',cleanTune({}),1);
 c.vx=17;c.vz=14;c.slip=.45;
 for(let n=0;n<31;n++)updateDrift(c,DT,.3,false,false);
 c.driftBank=300;
 d.x=c.x+1;d.z=c.z;d.progress=c.progress+10;
 collide([c,d],track);
 assert.equal(c.driftBank,300);assert.equal(c.driftCombo,0);assert.equal(c.driftOutcome,-1);assert.equal(order([c,d])[0],d);
});

test('Drift LSD sustains more rear unload after the same entry; remote input is bounded',()=>{
 const c=car(), diff=car({driftDiff:1}), p=at(track,112);
 for(const q of [c,diff])Object.assign(q,{a:p.head,idx:p.i,x:p.x,z:p.z,progress:112,vx:Math.sin(p.head)*22,vz:Math.cos(p.head)*22,gear:2});
 for(let k=0;k<45;k++)for(const q of [c,diff])step(q,{...empty(),steer:k<27?1:-.5,handTap:+(k>=14),gas:k<26?0:1},track);
 assert.ok(diff.driftLoad>c.driftLoad+.04);
 assert.equal(cleanInput({handTap:999999999,driftBank:5000}).handTap,1000000);
 assert.equal(Object.hasOwn(cleanInput({driftBank:5000}),'driftBank'),false);
 assert.equal(cleanTune({driftDiff:14}).driftDiff,1);
});
