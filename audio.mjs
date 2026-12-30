import {clamp} from './sim.mjs';
export class EngineAudio{
 constructor(){this.ctx=null;this.on=false;}
 async toggle(){
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtx)throw new Error('Web Audio is unavailable in this browser.');
  if(!this.ctx){
   const c=this.ctx=new AudioCtx(), master=this.master=c.createGain(), motor=this.motor=c.createGain(), noise=this.noise=c.createGain(), motorLP=this.motorLP=c.createBiquadFilter(), noiseBP=this.noiseBP=c.createBiquadFilter();
   master.gain.value=0;motor.gain.value=0;noise.gain.value=0;motorLP.type='lowpass';noiseBP.type='bandpass';noiseBP.Q.value=.75;
   this.osc=[];
   for(const [type,level] of [['triangle',.53],['sawtooth',.19],['sine',.24]]){const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.value=32;g.gain.value=level;o.connect(g).connect(motorLP);o.start();this.osc.push(o);}
   const b=c.createBuffer(1,c.sampleRate*2,c.sampleRate),p=b.getChannelData(0);for(let i=0;i<p.length;i++)p[i]=Math.random()*2-1;
   const src=c.createBufferSource();src.buffer=b;src.loop=true;src.connect(noiseBP).connect(noise);src.start();motorLP.connect(motor).connect(master);noise.connect(master);master.connect(c.destination);
  }
  await this.ctx.resume();this.on=!this.on;this.master.gain.setTargetAtTime(this.on?.45:0,this.ctx.currentTime,.04);return this.on;
 }
 update(car,gas,playing){
  if(!this.ctx)return;const t=this.ctx.currentTime;
  if(!car||!playing){this.motor.gain.setTargetAtTime(0,t,.04);this.noise.gain.setTargetAtTime(0,t,.04);return;}
  const rpm=car.rpm/60;
  for(let i=0;i<3;i++)this.osc[i].frequency.setTargetAtTime(rpm*[1.36,2.02,.51][i],t,.035);
  this.motorLP.frequency.setTargetAtTime(190+rpm*(4+gas*2),t,.055);this.motor.gain.setTargetAtTime(.11+.18*gas,t,.055);
  const tire=car.slide*clamp(Math.hypot(car.vx,car.vz)/9,0,1);
  this.noiseBP.frequency.setTargetAtTime(540+tire*2100,t,.045);this.noiseBP.Q.setTargetAtTime(1.0+(car.driftActive?2.4:0),t,.06);
  this.noise.gain.setTargetAtTime(clamp(tire*.41+car.impact*.17+(car.driftActive?.062:0),0,.39),t,.045);
 }
}
