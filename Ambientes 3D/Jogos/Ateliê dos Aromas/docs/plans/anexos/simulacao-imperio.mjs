import fs from 'node:fs';
const root='C:/Users/aless/Downloads/sangi3D-main/sangi3D/Ambientes 3D/Jogos/Ateliê dos Aromas/data/';
const J=f=>JSON.parse(fs.readFileSync(root+f,'utf8'));
const rr=J('recipes.json'),R=Array.isArray(rr)?rr:rr.recipes,I=J('ingredients.json');
const N=new Set(I.notPlantable);
export const D=JSON.parse(fs.readFileSync(new URL('./tycoon.json',import.meta.url)));
const id=x=>R.findIndex(r=>r.id===x);
const rar=(i,oil)=>Math.min(3,1+D.rarityStep*(Object.keys(R[i].items).filter(a=>N.has(a)).length+(oil?1:0)));
const cost=i=>Object.entries(R[i].items).reduce((s,[k,v])=>s+v*(I.bases.includes(k)?.5:N.has(k)?1.5:.5),0);
const YI=D.yield,REF=D.refPrice,SH=Object.keys(YI);
function rng(s){return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
const stars=q=>q>=90?5:q>=75?4:q>=60?3:q>=40?2:1;
const styles={equilibrado:{price:1,serve:.9},'preço alto':{price:1.5,serve:.9},'preço baixo':{price:.8,serve:.9},'preço dobro':{price:2,serve:.9},'preço triplo':{price:3,serve:.9},'pouco atendimento':{price:1,serve:.45}};
export function run(style,seed,log){
 const st=styles[style],r=rng(seed);let S={money:100,rep:50,phase:0,day:0,shelf:new Map(),mast:{},orders:[],lvl:{shop:0,prep:0},branches:0,contracts:0,phaseProfit:0,sold:0,neg:0,loan:0,loans:0,restarts:0};
 const out=[];let dayIn=0;let next=0,fair=0;
 const add=(i,s,q,c)=>{const k=i+s,p=S.shelf.get(k)||{i,s,u:0,q:0,c:0};const n=YI[s];p.q=(p.q*p.u+q*n)/(p.u+n);p.c=(p.c*p.u+c)/(p.u+n);p.u+=n;S.shelf.set(k,p)};
 for(let day=1;day<=200;day++){dayIn++;S.day=day;const P=D.phases[S.phase];const rec=P.recipes==='all'?R.map((_,i)=>i):P.recipes.map(id);
  const prest=D.prestige[S.lvl.shop];const ref=(p)=>REF[p.s]*rar(p.i,false)*prest;
  let rev=0,cogs=0,fixed=P.rent,tips=0,soldQ=0,soldU=0,unserved=0;
  // production
  const stock=[...S.shelf.values()].reduce((a,p)=>a+p.u,0);
  const cap=P.unitsTarget*2.2;
  const manual=P.manualLots,art=P.artisans*D.artisanLots[S.lvl.prep];fixed+=P.wages;
  let lots=manual+art;
  for(let l=0;l<lots;l++){ if([...S.shelf.values()].reduce((a,p)=>a+p.u,0)>cap)break;
   const man=l<manual;let i;
   if(man){ // prioriza dominar
     const und=rec.filter(x=>(S.mast[x]||0)<4);i=und.length?und[0]:rec[next++%rec.length];}
   else{const dom=rec.filter(x=>(S.mast[x]||0)>=4);if(!dom.length)continue;dom.sort((a,b)=>rar(b)-rar(a));i=dom[(next++)%Math.min(dom.length,10)];}
   let q=man?Math.max(30,Math.min(100,82+(r()+r()+r()-1.5)*14)):Math.min(89,65+5*Math.min(5,1+Math.floor((S.mast[i]||0)/2)));
   if(man)S.mast[i]=(S.mast[i]||0)+(q>=90?2:q>=75?1:0);
   add(i,SH[next%3===0?0:next%3===1?1:2],q,cost(i));}
  // customers
  let t=0;const queue=P.queue;
  while(true){t+=P.arrival/(.5+S.rep/100)*(.6+.8*r());if(t>300)break;
   const vend=P.vendor;const served=vend||r()<st.serve;
   const wantR=r()<.5?rec[Math.floor(r()*rec.length)]:null;
   let best=null,bv=0;for(const p of S.shelf.values())if(p.u>0){const pr=st.price*ref(p);const it=Math.pow(1/st.price,D.priceExponent)*(.5+p.q/100)*(.5+S.rep/100)*(P.pack?D.packaging.box.demand:1);const v=it*(.7+.6*r())*(wantR===p.i?1.4:1);if(v>bv){bv=v;best=[p,it,pr]}}
   if(!best)continue;
   let ch=Math.min(.95,D.buyBase*best[1]*(wantR!=null&&wantR!==best[0].i?.7:1));
   if(!served){unserved++;continue}
   if(r()<ch){const p=best[0];const n=Math.min(p.u,1+Math.floor(r()*4));p.u-=n;const price=Math.max(1,Math.round(best[2]*(P.pack?D.packaging.box.price:1)));rev+=n*price;cogs+=n*(p.c+(P.pack?1:0));soldQ+=stars(p.q)*n;soldU+=n;S.sold+=n;if(!vend&&r()<.5)tips+=n*price*.1;}
  }
  // orders
  let done=0;for(let o=0;o<P.ordersPerDay;o++){const need=Math.round(P.orderUnits[0]+r()*(P.orderUnits[1]-P.orderUnits[0]));let left=need;const av=[...S.shelf.values()].sort((a,b)=>b.u-a.u);
    const tot=av.reduce((a,p)=>a+p.u,0);if(tot<need)continue;for(const p of av){const n=Math.min(left,p.u);if(!n)break;p.u-=n;left-=n;rev+=n*ref(p)*P.orderPay;cogs+=n*p.c;soldU+=n;soldQ+=stars(p.q)*n;S.sold+=n;if(!left)break}done++;if(need>=60)S.contracts++}
  if(P.branch){rev+=S.branches*D.branch.profitPerDay;}
  rev+=tips;const profit=rev-cogs-fixed;S.phaseProfit+=profit;S.money+=profit;
  let dr=0;if(soldU){const a=soldQ/soldU;dr+=a>=4?2:a<=2?-2:0}dr+=Math.min(P.orderRep*done,4);dr-=Math.min(2,Math.max(0,unserved-1));if(st.price>2)dr-=2;else if(st.price>1.3)dr-=1;S.rep=Math.max(0,Math.min(100,S.rep+dr));
  if(S.money<0){S.neg++;if(S.neg>=3){S.neg=0;if(S.loan){S.restarts++;S.loan=0;S.money=P.start||100;S.phaseProfit=0}else{S.loans++;S.loan=-S.money+2*fixed;S.money+=S.loan}}}else S.neg=0;
  // upgrades
  const tier=Math.min(3,Math.max(0,S.phase-1));
  if(S.phase>=2){S.up??={};S.up[tier]??=0;for(let g=0;g<2;g++)if(S.up[tier]<6&&S.money>D.upgradeCost[tier]*1.3){S.money-=D.upgradeCost[tier];S.up[tier]++;if(S.up[tier]===1)S.lvl.prep=tier;if(S.up[tier]===2)S.lvl.shop=tier}}
  if(P.branch&&S.branches<3&&S.money>D.branch.cost){S.money-=D.branch.cost;S.branches++}
  const mastered=Object.values(S.mast).filter(x=>x>=4).length;
  log?.push([day,S.phase+1,Math.round(rev),Math.round(profit),Math.round(S.phaseProfit),Math.round(S.money),S.rep,Math.round(stock),soldU,mastered]);
  const g=P.goal;let ok=S.phaseProfit>=(g.profit||-1e9)&&S.sold>=(g.sold||0)&&S.rep>=(g.rep||0)&&mastered>=(g.mastered||0)&&S.contracts>=(g.contracts||0);
  if(g.fair){ok=false;if(S.branches>=3){fair++;if(fair>=3)ok=true}}
  if(ok){out.push(dayIn);dayIn=0;S.phase++;S.phaseProfit=0;S.sold=0;S.contracts=0;if(S.phase>=6)return{out,S}}
 }
 return{out,S,stuck:true};
}
if(process.argv[2]==='log'){const l=[];const x=run(process.argv[3]||'equilibrado',7,l);console.log('dia fase rec lucro acum caixa rep estq vend dom');l.forEach(a=>console.log(a.join('\t')));console.log(x.out)}
else for(const s of Object.keys(styles)){const rs=[];let stuck=0,loans=0,rest=0;for(let k=1;k<=100;k++){const x=run(s,k*7919);if(x.stuck)stuck++;loans+=x.S.loans;rest+=x.S.restarts;rs.push(x.out)}
 const q=(a,p)=>a.sort((x,y)=>x-y)[Math.floor(p*(a.length-1))];
 console.log(s,'travou',stuck,'empr',loans,'rein',rest,[0,1,2,3,4,5].map(i=>{const a=rs.map(x=>x[i]).filter(x=>x!=null);return a.length?`F${i+1} ${q(a,.1)}-${q(a,.5)}-${q(a,.9)}`:`F${i+1} -`}).join(' | '),'total',q(rs.map(x=>x.reduce((a,b)=>a+b,0)),.5))}
