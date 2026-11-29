// Artisan avatar movement and procedural body.
import { G } from '../core/state.js';
import { av, visibleJobs } from '../gameplay/garden.js';
import { finishGreenhouseJob } from '../gameplay/Greenhouse';
import { STATIONS } from '../data/catalog.js';
import { tone } from '../audio/feedback.js';
import { box, lathe, stick } from '../rendering/geometry.js';
import { findPath, resolve } from '../physics/Navigation';

export function avatarStep(dt){const queue=visibleJobs();let j=queue[0];let st=j?STATIONS[j.station]:STATIONS[G.tab==='Bancada'?['cabinet','mortar','table','mortar','table','rack','test'][G.S.step]:'door'];const gk=st[0]+','+st[1];if(av.goal!==gk||!av.path){av.goal=gk;av.path=findPath(av.x,av.z,st[0],st[1])}while(av.path.length>1&&Math.hypot(av.path[0][0]-av.x,av.path[0][1]-av.z)<.06)av.path.shift();const wp=av.path[0]||st;let dx=wp[0]-av.x,dz=wp[1]-av.z,d=Math.hypot(dx,dz),dGoal=Math.hypot(st[0]-av.x,st[1]-av.z);if(dGoal>.05){let sp=Math.min(d,dt*1.6),ox=av.x,oz=av.z;if(d>1e-6){av.x+=dx/d*sp;av.z+=dz/d*sp}resolve(av);let mx=av.x-ox,mz=av.z-oz;if(Math.hypot(mx,mz)>1e-4)av.th=Math.atan2(mx,mz);else av.path=null;av.walk+=dt*9;av.work=0}else{av.walk=0;if(j){av.work+=dt;j.t+=dt;if(j.t>=j.dur){queue.shift();if(j.kind)finishGreenhouseJob(j);else j.fn();tone(520)}}else av.work=G.S.burn||G.S.work>0&&G.tab==='Bancada'?av.work+dt*.5:0;let tgt={cabinet:Math.PI,mortar:Math.PI,table:Math.PI,rack:Math.PI/2,test:Math.PI,garden:Math.PI/2,counter:0,door:0}[j?j.station:'door'];if(j)av.th+=(tgt-av.th)*.2}}

/** Artisan look; customers and assistants pass their own palette. */
export const ARTISAN={skin:'#c99a74',shirt:'#6f8a5e',pants:'#3d3a46',shoes:'#4a3426',hair:'#3b2a20',apron:'#e2d2a8'};

export function drawAvatar(){drawPerson(av,ARTISAN)}

/** Procedural person: p={x,z,th,walk,work,hop?,scale?}, look={skin,shirt,pants,shoes,hair,apron?,hat?}. */
export function drawPerson(p,L){const k0=p.scale||1,y0=p.hop||0,c=Math.cos(p.th),s=Math.sin(p.th),P=(x,y,z)=>[p.x+(x*c+z*s)*k0,y0+y*k0,p.z+(-x*s+z*c)*k0];let sw=Math.sin(p.walk)*.35,wk=Math.sin((p.work||0)*10)*.12;for(let k of [-1,1]){let hip=P(k*.08,.52,0),ft=P(k*.09,.02,Math.sin(p.walk)*k*.17);stick(hip,ft,.05*k0,L.pants,true,6);box(ft[0],ft[1]-.02*k0,ft[2],.09*k0,.05*k0,.12*k0,L.shoes,true)}lathe(p.x,y0+.48*k0,p.z,[[0,0],[.15,0],[.17,.1],[.16,.38],[.19,.5],[.1,.58],[0,.6]].map(([r,y])=>[r*k0,y*k0]),L.shirt,true,12);if(L.apron){let ap=P(0,.55,.15);box(ap[0],y0+.42*k0,ap[2],.2*k0,.38*k0,.03,L.apron,true)}lathe(p.x,y0+1.06*k0,p.z,[[0,0],[.05*k0,0],[.05*k0,.04*k0],[0,.05*k0]],L.skin,true,8);lathe(p.x,y0+1.1*k0,p.z,[[0,0],[.08,.02],[.115,.1],[.105,.19],[.06,.24],[0,.25]].map(([r,y])=>[r*k0,y*k0]),L.skin,true,14);if(L.hat)lathe(p.x,y0+1.27*k0,p.z,[[0,0],[.2,0],[.2,.02],[.1,.03],[.1,.12],[0,.13]].map(([r,y])=>[r*k0,y*k0]),L.hat,true,16);else lathe(p.x,y0+1.22*k0,p.z,[[0,0],[.12,0],[.12,.05],[.07,.13],[0,.14]].map(([r,y])=>[r*k0,y*k0]),L.hair,true,14);for(let k of [-1,1]){let sh=P(k*.2,.98,0),hand=p.cheer?P(k*.22,1.35,0):p.work?P(k*.13,.78+wk*k,.32):P(k*.24,.6,-sw*k*.5);stick(sh,hand,.04*k0,L.shirt,true,6);lathe(hand[0],hand[1]-.03,hand[2],[[0,0],[.04*k0,.02],[0,.06*k0]],L.skin,true,8)}}
