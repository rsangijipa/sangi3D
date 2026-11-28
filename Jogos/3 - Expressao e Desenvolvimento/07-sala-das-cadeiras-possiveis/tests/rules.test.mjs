import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const result=await build({entryPoints:['src/game/rules.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {initial,reduce,canPlace,overlap,distance,distances}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const sr=await build({entryPoints:['src/game/state.ts'],bundle:true,platform:'node',format:'esm',write:false});const {Store}=await import('data:text/javascript;base64,'+Buffer.from(sr.outputFiles[0].text).toString('base64'));
const cr=await build({entryPoints:['src/game/content.ts'],bundle:true,platform:'node',format:'esm',write:false});const {config}=await import('data:text/javascript;base64,'+Buffer.from(cr.outputFiles[0].text).toString('base64'));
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

test('distância entre lugares é métrica, simétrica e coerente com o movimento',()=>{
 const s=initial(),[a,b]=s.sceneState.entities;
 assert.equal(distance(a,a),0);assert.equal(distance(a,b),distance(b,a));
 assert.ok(Math.abs(distance(a,b)-Math.hypot(a.x-b.x,a.z-b.z))<1e-9);
 const ds=distances(s.sceneState);assert.equal(ds.length,3);
 for(const d of ds){assert.deepEqual(Object.keys(d).sort(),['a','b','centro','vao']);assert.ok(d.vao>=0);assert.ok(Math.abs(d.vao-Math.max(0,d.centro-1.4))<1e-9)}
 const before=distance(a,b);assert.equal(reduce(s,{type:'move',id:a.id,x:a.x+.1,z:a.z}),true);
 assert.ok(Math.abs(distance(a,b)-Math.hypot(a.x-b.x,a.z-b.z))<1e-9);assert.notEqual(distance(a,b),before);
 assert.equal(distances(initial(1).sceneState).length,1);
 assert.equal(distances({entities:[],values:{},strings:{},heights:[],wet:[],links:[]}).length,0);
});
test('mover, girar e trocar lugar nunca gera interpretação automática',()=>{
 const s=initial(),snap=()=>JSON.stringify({str:s.sceneState.strings,obs:s.observations,labels:s.sceneState.entities.map(e=>e.label),links:s.sceneState.links});const base=snap();
 reduce(s,{type:'move',id:'chair0',x:-2.2,z:.1});reduce(s,{type:'rotate',id:'chair0',value:.5});reduce(s,{type:'select',value:1});reduce(s,{type:'value',id:'selected',value:2});
 assert.equal(snap(),base);
 for(const d of distances(s.sceneState))for(const k of Object.values(d))assert.equal(typeof k,typeof k==='string'?'string':'number');
});
test('aproximar respeita colisão: nunca sobrepõe e informa recusa',()=>{
 const s=initial(),[a,b]=s.sceneState.entities;let moved=0;
 for(let i=0;i<30;i++){if(reduce(s,{type:'approach',id:a.id,value:b===undefined?0:.85}))moved++;}
 assert.ok(moved>0);for(const d of distances(s.sceneState))assert.ok(d.centro>=1.4-1e-9);
 const before=a.x;assert.equal(reduce(s,{type:'approach',id:a.id,value:.85}),false);assert.equal(a.x,before);
});
