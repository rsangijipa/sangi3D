// Física do tecido (Verlet com restrições), sem dependência de Three/DOM: testável em Node.
// Unidades: metros e segundos. A fileira superior (índices < N) fica ancorada ao trilho.
export const N=17,M=23,W=1.65,H=2.5,TOP=3.35,SLIT0=3,SLIT1=N-4;
export const restX=(k:number)=>-1.8+k*1.8,restZ=(k:number)=>-1.2+k*.55;
export interface Cloth{pos:Float32Array;old:Float32Array;rest:Float32Array;links:[number,number,number][]}
export interface StepOptions{dt:number;t:number;wind:number;cuts?:number[];held?:number;phase?:number;normals?:Float32Array}
/** Malha em repouso do painel k, na mesma ordem de vértices de PlaneGeometry(W,H,N-1,M-1). */
export function createCloth(k:number):Cloth{
 const pos=new Float32Array(N*M*3);
 for(let y=0;y<M;y++)for(let x=0;x<N;x++){const i=(y*N+x)*3;pos[i]=-W/2+x*W/(N-1)+restX(k);pos[i+1]=TOP-y*H/(M-1);pos[i+2]=restZ(k)}
 const links:[number,number,number][]=[];
 for(let y=0;y<M;y++)for(let x=0;x<N;x++){const a=y*N+x;for(const [dx,dy]of[[1,0],[0,1],[1,1],[-1,1],[2,0],[0,2]]){const xx=x+dx,yy=y+dy;if(xx>=0&&xx<N&&yy<M){const b=yy*N+xx;links.push([a,b,Math.hypot(pos[a*3]-pos[b*3],pos[a*3+1]-pos[b*3+1],pos[a*3+2]-pos[b*3+2])])}}}
 return {pos,old:pos.slice(),rest:pos.slice(),links};
}
/** Maior deslocamento (m) de qualquer ponto em relação ao repouso. */
export function maxDisplacement(c:Cloth){let m=0;for(let i=0;i<c.pos.length;i+=3)m=Math.max(m,Math.hypot(c.pos[i]-c.rest[i],c.pos[i+1]-c.rest[i+1],c.pos[i+2]-c.rest[i+2]));return m}
export function stepCloth(c:Cloth,o:StepOptions){
 const {pos,old,links,rest}=c,{dt,t,wind:w}=o,cuts=o.cuts??[],held=o.held??-1,nrm=o.normals;
 const gust=.65+.35*Math.sin(t*.9)*Math.sin(t*.37+1),wx=.3*Math.sin(t*.23),wz=1;
 const fixed=(i:number)=>i<N||i===held;let bad=false;
 for(let i=N;i<N*M;i++){if(i===held)continue;const a=i*3,n0=nrm?nrm[a]:0,n1=nrm?nrm[a+1]:0,n2=nrm?nrm[a+2]:1,nd=n0*wx+n2*wz,f=nd*w*gust*1.5,flutter=Math.sin(t*2.3+i*.37+(o.phase??0))*w*.28,nn=[n0,n1,n2];
  for(let j=0;j<3;j++){const x=pos[a+j],vel=(x-old[a+j])*.982;old[a+j]=x;const acc=(j===1?-3:0)+nn[j]*f+(j===2?w*.45*gust+flutter:j===0?wx*w*.35:0);pos[a+j]+=vel+acc*dt*dt;if(!Number.isFinite(pos[a+j]))bad=true}}
 if(bad){pos.set(rest);old.set(rest)}
 for(let pass=0;pass<6;pass++)for(const [a,b,l]of links){const ra=Math.floor(a/N),rb=Math.floor(b/N);if(ra!==rb&&a%N>SLIT0&&a%N<SLIT1&&b%N>SLIT0&&b%N<SLIT1&&cuts.some(cut=>{const row=Math.round(cut*(M-1)/18);return ra<=row&&rb>row}))continue;
  const aa=a*3,bb=b*3,dx=pos[bb]-pos[aa],dy=pos[bb+1]-pos[aa+1],dz=pos[bb+2]-pos[aa+2],d=Math.hypot(dx,dy,dz)||1,cor=(d-l)/d*.5,fa=fixed(a),fb=fixed(b);if(fa&&fb)continue;const ka=fb?2:fa?0:1,kb=fa?2:fb?0:1;
  pos[aa]+=dx*cor*ka;pos[aa+1]+=dy*cor*ka;pos[aa+2]+=dz*cor*ka;pos[bb]-=dx*cor*kb;pos[bb+1]-=dy*cor*kb;pos[bb+2]-=dz*cor*kb}
 for(let i=N;i<N*M;i++)if(pos[i*3+1]<.04)pos[i*3+1]=.04;
}
