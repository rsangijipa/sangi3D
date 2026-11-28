import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const projectDirectory = fileURLToPath(new URL('../', import.meta.url));
const result=await build({absWorkingDir:projectDirectory,entryPoints:['src/game/rules.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {initial,reduce,canPlace,overlap}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const sr=await build({absWorkingDir:projectDirectory,entryPoints:['src/game/state.ts'],bundle:true,platform:'node',format:'esm',write:false});const {Store}=await import('data:text/javascript;base64,'+Buffer.from(sr.outputFiles[0].text).toString('base64'));
const cr=await build({absWorkingDir:projectDirectory,entryPoints:['src/game/content.ts'],bundle:true,platform:'node',format:'esm',write:false});const {config}=await import('data:text/javascript;base64,'+Buffer.from(cr.outputFiles[0].text).toString('base64'));
test('três configurações iniciais distintas e serializáveis',()=>{const states=[0,1,2].map(initial);assert.equal(new Set(states.map(s=>JSON.stringify(s.sceneState))).size,3);for(const s of states)assert.deepEqual(JSON.parse(JSON.stringify(s)),s)});
test('comando inválido preserva estado',()=>{const s=initial(),before=JSON.stringify(s);assert.equal(reduce(s,{type:'not-a-command'}),false);assert.equal(JSON.stringify(s),before)});
test('undo/redo restaura toda a simulação serializável',()=>{const st=new Store(),before=structuredClone(st.state);assert.equal(st.dispatch({type:'value',id:'wind',value:.8}),true);const after=structuredClone(st.state);st.undo();assert.deepEqual(st.state,before);st.redo();assert.deepEqual(st.state,after)});
test('reset restaura posições, perfis e parâmetros iniciais',()=>{const st=new Store();st.dispatch({type:'value',id:'wind',value:999});st.reset(1);assert.deepEqual(st.state.sceneState,initial(1).sceneState)});
test('domínio específico do recurso '+config.kind,()=>{const s=initial(),v=s.sceneState.values;
switch(config.kind){
 case 7:{const [a,b]=s.sceneState.entities;assert.equal(canPlace(s.sceneState,a.id,b.x,b.z),false);assert.equal(reduce(s,{type:'move',id:a.id,x:b.x,z:b.z}),false);assert.equal(reduce(s,{type:'move',id:a.id,x:100,z:100}),false);assert.equal(reduce(s,{type:'rotate',id:a.id,value:.4}),true);for(let i=0;i<12;i++)reduce(s,{type:'add'});assert.ok(s.sceneState.entities.length<=6);break;}
 case 8:{v.heat=0;assert.equal(reduce(s,{type:'expand',value:.1}),false);reduce(s,{type:'heat',value:1});const old=s.sceneState.heights.slice();assert.equal(reduce(s,{type:'expand',value:.1}),true);assert.ok(s.sceneState.heights[12]>old[12]);const shape=s.sceneState.heights.slice();reduce(s,{type:'shape',value:-.05,extra:12});assert.ok(s.sceneState.heights[12]<shape[12]);assert.equal(s.sceneState.heights[0],shape[0]);reduce(s,{type:'cool'});assert.equal(reduce(s,{type:'expand',value:.1}),false);break;}
 case 9:assert.equal(reduce(s,{type:'cut',value:8}),true);assert.equal(reduce(s,{type:'cut',value:8}),false);assert.equal(s.sceneState.strings.cut,'0:8');v.selected=1;assert.equal(reduce(s,{type:'cut',value:8}),true);assert.equal(s.sceneState.strings.cut,'0:8,1:8');break;
 case 10:{const [a,b]=s.sceneState.entities;assert.equal(reduce(s,{type:'classify',id:a.id,text:'Diagnóstico'}),false);assert.equal(reduce(s,{type:'classify',id:a.id,text:'Fato'}),true);assert.equal(reduce(s,{type:'link',id:a.id,value:1}),true);assert.equal(reduce(s,{type:'link',id:a.id,value:1}),false);assert.equal(s.sceneState.links[0].b,b.id);break;}
 case 11:reduce(s,{type:'tune',value:999});assert.equal(v.frequency,100);reduce(s,{type:'tune',value:-99});assert.equal(v.frequency,0);for(let i=0;i<20;i++)reduce(s,{type:'activity'});assert.equal(v.activity,9);break;
 case 12:assert.equal(reduce(s,{type:'switch'}),true);assert.equal(reduce(s,{type:'release'}),true);assert.equal(reduce(s,{type:'switch'}),false);assert.equal(reduce(s,{type:'release'}),false);reduce(s,{type:'resetBall'});assert.equal(v.result,-1);assert.equal(reduce(s,{type:'switch'}),true);break;
 case 13:v.blocked=1;assert.equal(reduce(s,{type:'start'}),false);reduce(s,{type:'switch'});assert.equal(reduce(s,{type:'start'}),true);v.progress=.5;assert.equal(reduce(s,{type:'switch'}),false);v.running=0;v.signal=0;assert.equal(reduce(s,{type:'start'}),false);break;
 case 14:{const a=s.sceneState.entities[0];assert.equal(overlap({x:8,value:2},{x:9,value:1}),true);assert.equal(overlap({x:8,value:1},{x:9,value:1}),false);reduce(s,{type:'duration',id:a.id,value:100});assert.equal(a.value,12);reduce(s,{type:'startTime',id:a.id,value:24});assert.equal(a.x,12);break;}
 case 15:assert.equal(reduce(s,{type:'mark',value:99}),false);assert.equal(reduce(s,{type:'mark',value:0}),true);const t=v.target;reduce(s,{type:'criterion'});assert.equal(v.target,(t+1)%3);assert.equal(v.marked,-1);break;
 case 16:{const c=s.sceneState.entities[0];reduce(s,{type:'label',id:c.id,text:'a'.repeat(400)});assert.equal(c.label.length,160);for(let i=0;i<10;i++)reduce(s,{type:'walk'});assert.equal(v.walk,6);assert.equal(s.sceneState.entities.length,4);break;}
 case 17:v.speed=2;v.anchored=0;assert.equal(reduce(s,{type:'anchor'}),true);assert.equal(v.anchored,1);assert.equal(v.speed,0);break;
 case 18:{assert.equal(v.erosion,0);reduce(s,{type:'brush',x:0,z:0});assert.ok(s.sceneState.heights.some(x=>x!==0));const center=32*65+32;v.tool=1;reduce(s,{type:'brush',x:0,z:0});assert.ok(s.sceneState.wet[center]>0);assert.equal(s.sceneState.wet[0],0);assert.equal(v.erosion,0);break;}
}});
const sim=await build({absWorkingDir:projectDirectory,entryPoints:['src/game/circuitSim.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {simulate,initPhysics,CircuitSim}=await import('data:text/javascript;base64,'+Buffer.from(sim.outputFiles[0].text).toString('base64'));
await initPhysics();
const TOL=1e-6;
const maxDistance=(a,b)=>Math.max(...a.map((p,i)=>Math.hypot(p[0]-b[i][0],p[1]-b[i][1],p[2]-b[i][2])));
test('critério 12: mesma configuração reproduz o trajeto dentro de tolerância',()=>{
 for(const route of [0,1])for(const obstacles of [0,1,2]){
  const a=simulate(route,obstacles),b=simulate(route,obstacles);
  assert.equal(a.result,route,`rota ${route}/obstáculos ${obstacles} deve chegar ao receptor ${route}`);
  assert.equal(a.steps,b.steps);assert.ok(maxDistance(a.path,b.path)<=TOL);
 }
});
test('critério 12: reiniciar a esfera e repetir gera o mesmo trajeto',()=>{
 const first=simulate(0,1),s=new CircuitSim(0,1,true);
 for(let i=0;i<30;i++)s.step();s.free();
 const again=simulate(0,1);assert.equal(again.result,first.result);assert.ok(maxDistance(first.path,again.path)<=TOL);
});
test('critério 12: desvios diferentes geram chegadas diferentes',()=>{
 assert.notEqual(simulate(0,0).result,simulate(1,0).result);
});
test('critério 12: reduce de release/resetBall é repetível no estado serializável',()=>{
 if(config.kind!==12)return;
 const s=initial(),run=()=>{reduce(s,{type:'release'});const out=JSON.stringify(s.sceneState);reduce(s,{type:'resetBall'});return out};
 const a=run(),b=run();assert.equal(a,b);
 const clean=initial().sceneState.values;assert.equal(s.sceneState.values.released,clean.released);assert.equal(s.sceneState.entities[0].y,2.85);
});
