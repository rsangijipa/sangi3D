// Procedural mesh primitives shared by both renderers.
import { G } from '../core/state.js';

export function rnd(){G.seed=(G.seed*1664525+1013904223)>>>0;return G.seed/4294967296}

export const meshes=[];

export const dynamic=[];

export const roomMeshes = { bench: meshes, workshop: [], garden: [], market: [] };
let buildingRoom = 'bench';

export function buildRoom(room, build) {
  const previous = buildingRoom;
  buildingRoom = room;
  try { build(); } finally { buildingRoom = previous; }
}

/** Parts of the room under construction. */
export const roomParts = () => roomMeshes[buildingRoom];

export function clearRoom(room) {
  roomMeshes[room].length = 0;
  for (let i = jarSlots.length - 1; i >= 0; i--) if (jarSlots[i].room === room) jarSlots.splice(i, 1);
}

export function mesh(v,f,c,dyn=false){let m={v,f,c,k:G.MAT};if(G.HERO&&!dyn)m.h=G.HERO;(dyn?dynamic:roomMeshes[buildingRoom]).push(m);return m}

export function box(x,y,z,w,h,d,c,dyn=false){let a=w/2,b=d/2;return mesh([[x-a,y,z-b],[x+a,y,z-b],[x+a,y,z+b],[x-a,y,z+b],[x-a,y+h,z-b],[x+a,y+h,z-b],[x+a,y+h,z+b],[x-a,y+h,z+b]],[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],c,dyn)}

export function lathe(x,y,z,profile,c,dyn=false,n=16){let v=[],f=[];profile.forEach(([r,h])=>{for(let i=0;i<n;i++){let a=i*2*Math.PI/n;v.push([x+r*Math.cos(a),y+h,z+r*Math.sin(a)])}});for(let j=0;j<profile.length-1;j++)for(let i=0;i<n;i++){let a=j*n+i,b=j*n+(i+1)%n;f.push([a,b,b+n,a+n])}let m=mesh(v,f,c,dyn);m.s=1;return m}

export function cyl(x,y,z,r,h,c,dyn=false,n=14){return lathe(x,y,z,[[0,0],[r,0],[r,h],[0,h]],c,dyn,n)}

export function leaf(b,a,tilt,len,w,c,dyn=false){let d=[Math.cos(a)*Math.cos(tilt),Math.sin(tilt),Math.sin(a)*Math.cos(tilt)],sd=[-Math.sin(a)*w,0,Math.cos(a)*w],m=p=>b.map((v,i)=>v+d[i]*len*p);let p1=m(.35),p2=m(1);p2[1]-=len*.18;return mesh([b,p1.map((v,i)=>v+sd[i]),[p1[0],p1[1]+len*.04,p1[2]],p2,p1.map((v,i)=>v-sd[i])],[[0,1,2],[0,2,4],[1,3,2],[2,3,4]],c,dyn)}

/** Jar slots on shelves; their contents are drawn each frame from the stock (rendering/animated.js). */
export const jarSlots=[];

export function jar(x,y,z,c,fill,h=.32,r=.14){jarSlots.push({x,y,z,h,r,c,fill,room:buildingRoom});G.MAT='glass';lathe(x,y,z,[[0,0],[r*.9,0],[r,.03],[r,h*.72],[r*.85,h*.82],[r*.8,h*.86],[r*.8,h*.95],[0,h*.95]],'#cfe3d6',false,22);G.MAT='';lathe(x,y+h*.86,z,[[0,0],[r*.7,0],[r*.78,h*.1],[r*.72,h*.17],[0,h*.17]],'#b08a5a',false,14);box(x,y+h*.28,z+r-.003,r*1.15,h*.26,.008,'#eadcb2')}

export function mortar(x,y,z,r){G.MAT='';lathe(x,y,z,[[0,0],[r*.7,0],[r*.72,.02],[r*.95,.18],[r,.34],[r*.96,.38],[r*.78,.36],[r*.6,.18],[r*.35,.1],[0,.09]],'#8e8a80',false,28);lathe(x,y-.03,z,[[0,0],[r*.75,0],[r*.75,.03],[0,.03]],'#6e6a62',false,28)}

export function bowl(x,y,z,r,c,dyn=false){return lathe(x,y,z,[[0,0],[r*.55,0],[r*.86,.12],[r,.27],[r*.98,.29],[r*.83,.27],[r*.65,.12],[0,.08]],c,dyn,24)}

export function stick(a,b,r,c,dyn=false,n=7){let v=[],f=[],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz)||1,u=[dx/len,dy/len,dz/len],q=Math.abs(u[1])>.8?[1,0,0]:[0,1,0],s=[u[1]*q[2]-u[2]*q[1],u[2]*q[0]-u[0]*q[2],u[0]*q[1]-u[1]*q[0]],sl=Math.hypot(...s);s=s.map(t=>t/sl);let t=[u[1]*s[2]-u[2]*s[1],u[2]*s[0]-u[0]*s[2],u[0]*s[1]-u[1]*s[0]];for(let p of [a,b])for(let i=0;i<n;i++){let q=i*2*Math.PI/n;v.push(p.map((k,j)=>k+r*(s[j]*Math.cos(q)+t[j]*Math.sin(q))))}for(let i=0;i<n;i++)f.push([i,(i+1)%n,(i+1)%n+n,i+n]);f.push([...Array(n).keys()].reverse(),[...Array(n).keys()].map(i=>i+n));return mesh(v,f,c,dyn)}

export function plant(x,y,z,k=1){lathe(x,y,z,[[0,0],[.17*k,0],[.24*k,.30*k],[.27*k,.31*k],[.27*k,.36*k],[.23*k,.36*k],[0,.33*k]],'#a8603e',false,18);lathe(x,y+.30*k,z,[[0,0],[.22*k,0],[.22*k,.02],[0,.02]],'#3e2e22',false,14);let pal=['#5f8a4a','#4c7a45','#7d9b55','#3f6b47'];for(let i=0;i<14;i++){let a=i*2.399+rnd()*.4,h=(.15+rnd()*.35)*k,b=[x+Math.cos(a)*.05*k,y+.32*k,z+Math.sin(a)*.05*k];let top=[b[0]+Math.cos(a)*.12*k,b[1]+h,b[2]+Math.sin(a)*.12*k];stick(b,top,.012*k,'#4a6a3c',false,5);for(let j=0;j<3;j++){let t=.4+j*.3,q=b.map((v,ii)=>v+(top[ii]-v)*t);leaf(q,a+(j-1)*.9,.25+rnd()*.5,(.16+rnd()*.1)*k,.05*k,pal[(i+j)%4])}leaf(top,a,.5,.2*k,.06*k,pal[i%4])}}

export function table(x,z,w,d,h=1.05){box(x,h,z,w,.10,d,'#9c7048');box(x,h+.10,z,w-.04,.03,d-.04,'#a77a50');for(let i=1;i<Math.round(w/.42);i++)box(x-w/2+i*w/Math.round(w/.42),h+.131,z,.012,.002,d-.05,'#5e4029');for(let a of [-1,1])for(let b of [-1,1])box(x+a*(w/2-.14),.02,z+b*(d/2-.14),.13,h,.13,'#69482d');box(x,h-.16,z,w-.13,.13,d-.08,'#805333')}

/** Lathe profile placed at `base` and rotated by quaternion `q` (rigid-body pieces). */
export function olathe(base,q,profile,c,dyn=false,n=14){const m=lathe(0,0,0,profile,c,dyn,n);const {x:qx,y:qy,z:qz,w:qw}=q;m.v=m.v.map(([x,y,z])=>{const tx=2*(qy*z-qz*y),ty=2*(qz*x-qx*z),tz=2*(qx*y-qy*x);return [base[0]+x+qw*tx+(qy*tz-qz*ty),base[1]+y+qw*ty+(qz*tx-qx*tz),base[2]+z+qw*tz+(qx*ty-qy*tx)]});return m}
