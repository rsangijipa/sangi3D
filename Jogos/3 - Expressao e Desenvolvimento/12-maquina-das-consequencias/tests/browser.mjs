import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';import {join,extname,resolve,dirname,basename} from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
const projectRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');const root=resolve(projectRoot,'..');const require=createRequire(projectRoot+'/package.json');const {chromium}=require('playwright');const projects=(await readdir(root)).filter(x=>/^\d\d-/.test(x)&&+x.slice(0,2)>=7&&+x.slice(0,2)<=18).sort();const selected=process.argv.length>2?process.argv.slice(2):[basename(projectRoot).slice(0,2)];const out=[];
const artifactRoot=process.env.SANGI_MACHINE_QA_DIR;
const server=createServer(async(req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(pathname.endsWith('favicon.ico')){res.writeHead(204).end();return}const path=resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));if(!path.startsWith(resolve(root)))throw Error();const b=await readFile(path);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'})[extname(path)]??'application/octet-stream');res.end(b)}catch{res.writeHead(404).end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-proxy-server','--disable-background-timer-throttling']});
const state=p=>p.evaluate(()=>window.__experience.state);const cmd=(p,c)=>p.evaluate(c=>window.__experience.command(c),c);const tool=(p,id)=>p.locator(`[data-tool="${id}"]`).click();const button=(p,text)=>p.getByRole('button',{name:text,exact:true}).click();const range=async(p,label,val)=>{const input=p.getByRole('slider',{name:label,exact:true});await input.fill(String(val));await input.dispatchEvent('input')};
for(const project of projects){if(selected.length&&!selected.includes(project.slice(0,2)))continue;const kind=+project.slice(0,2),url=`http://127.0.0.1:${server.address().port}/${project}/dist/`,errors=[],network=[],checks=[];const context=await browser.newContext({viewport:{width:1280,height:720},acceptDownloads:true});const page=await context.newPage();page.on('pageerror',x=>errors.push(x.message));page.on('response',r=>{if(r.status()>=400)network.push([r.status(),r.url()])});const record={project,checks,errors,network,hardware:'Chrome headless · ANGLE SwiftShader (software)',captures:[]};const captures=artifactRoot?join(artifactRoot,project):join(root,project,'capturas');await mkdir(captures,{recursive:true});
 try{
 await page.goto(url);await page.locator('#begin').click();await page.waitForFunction(()=>document.querySelector('#world')?.dataset.ready==='true',{timeout:60000});checks.push('WebGL2 inicializado');assert.equal(await page.evaluate(()=>window.__experience.state.version),1);await page.screenshot({path:join(captures,'desktop-inicial.png')});record.captures.push('desktop-inicial.png');
 switch(kind){
 case 7:await tool(page,'organize');await button(page,'Adicionar cadeira (até seis)');assert.equal((await state(page)).sceneState.entities.length,4);await page.evaluate(()=>window.__experience.undo());assert.equal((await state(page)).sceneState.entities.length,3);await page.evaluate(()=>window.__experience.redo());assert.equal((await state(page)).sceneState.entities.length,4);checks.push('adicionar cadeira, undo e redo');break;
 case 8:{const before=(await state(page)).sceneState.heights[12];await tool(page,'heat');await button(page,'Aquecer a peça');await tool(page,'blow');await button(page,'Soprar');assert.ok((await state(page)).sceneState.heights[12]>before);await tool(page,'shape');await button(page,'Apertar com pinça');await tool(page,'cool');await button(page,'Resfriar e expor');assert.equal((await state(page)).sceneState.values.finished,1);const dl=page.waitForEvent('download');await button(page,'Exportar perfil 3D (.obj)');assert.ok((await dl).suggestedFilename().endsWith('.obj'));checks.push('calor, expansão, ferramenta local, resfriamento e exportação OBJ');break;}
 case 9:await tool(page,'wind');await range(page,'Vento suave',.8);assert.equal((await state(page)).sceneState.values.wind,.8);await tool(page,'cut');await range(page,'Altura do corte',9);await button(page,'Criar abertura');assert.ok((await state(page)).sceneState.strings.cut.includes('0:9'));checks.push('vento e corte restrito ao painel');break;
 case 10:await tool(page,'facts');await button(page,'Classificar como Fato');assert.equal((await state(page)).sceneState.entities[0].type,'Fato');await tool(page,'links');await page.getByRole('combobox',{name:'Conectar com',exact:true}).selectOption('1');assert.equal((await state(page)).sceneState.links.length,1);checks.push('classificação e grafo de conexões');break;
 case 11:await tool(page,'tune');await range(page,'Sintonia',52);assert.equal((await state(page)).sceneState.values.frequency,52);await tool(page,'activity');for(let j=0;j<9;j++)await button(page,'Organizar próxima peça');assert.equal((await state(page)).sceneState.values.activity,9);checks.push('sintonia e atividade com pensamento presente');break;
 case 12:{
   const circuit=page.getByRole('status',{name:'Estado do circuito'});
   await circuit.getByText('Desvio A · Círculo',{exact:true}).waitFor({timeout:3000});
   await tool(page,'predict');await button(page,'Registrar previsão A');
   await tool(page,'test');await button(page,'Liberar esfera');
   await button(page,'Pausar');
   const frozen=await state(page);
   await page.waitForTimeout(300);
   assert.deepEqual((await state(page)).sceneState,frozen.sceneState);
   await button(page,'Continuar');
   await circuit.getByText('Chegou em A · Círculo',{exact:true}).waitFor({timeout:90000});
   assert.equal((await state(page)).sceneState.values.result,0);
   await tool(page,'review');
   await page.getByRole('region',{name:'Comparação por desvio'}).getByText('Previsão A · Chegada A',{exact:true}).waitFor();
   await button(page,'Editar novamente');
   await tool(page,'build');await button(page,'Alternar desvio A / B');
   await circuit.getByText('Desvio B · Losango',{exact:true}).waitFor();
   await circuit.getByText('Previsão A',{exact:true}).waitFor();
   await tool(page,'test');await button(page,'Liberar esfera');
   await circuit.getByText('Chegou em B · Losango',{exact:true}).waitFor({timeout:90000});
   assert.equal((await state(page)).sceneState.values.result,1);
   record.physicsResult=(await state(page)).sceneState.values.result;
   await tool(page,'review');
   const comparison=page.getByRole('region',{name:'Comparação por desvio'});
   await comparison.getByText('Previsão A · Chegada A',{exact:true}).waitFor();
   await comparison.getByText('Previsão A · Chegada B',{exact:true}).waitFor();
   const fallbackContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   try {
     await fallbackContext.addInitScript(()=>{
       const getContext=HTMLCanvasElement.prototype.getContext;
       HTMLCanvasElement.prototype.getContext=function(type,...options){
         return type.startsWith('webgl')?null:getContext.call(this,type,...options);
       };
     });
     const fallbackPage=await fallbackContext.newPage();
     await fallbackPage.goto(url);
     await fallbackPage.locator('#begin').tap();
     await fallbackPage.getByRole('heading',{name:'Modo de interação sem 3D'}).waitFor();
     await fallbackPage.locator('[data-tool="essential"]').tap();
     const action=(name)=>fallbackPage.getByRole('button',{name,exact:true});
     await action('Registrar previsão A').press('Space');
     await action('Testar percurso').tap();
     await action('Restaurar esfera').tap();
     await action('Mudar desvio').tap();
     await action('Testar percurso').tap();
     const fallbackComparison=fallbackPage.getByRole('region',{name:'Comparação por desvio'});
     await fallbackComparison.getByText('Previsão A · Chegada A',{exact:true}).waitFor();
     await fallbackComparison.getByText('Previsão A · Chegada B',{exact:true}).waitFor();
     checks.push('Modo sem 3D em retrato: entrada por toque, previsão por teclado e duas chegadas pelo grafo');
   } finally {
     await fallbackContext.close();
   }
   checks.push('Rapier: pausa durante o teste, chegada A e B, comparação com previsão preservada');break;
 }
 case 13:await tool(page,'alternative');await button(page,'Anunciar bloqueio do trecho');assert.equal(await cmd(page,{type:'start'}),false);await button(page,'Mudar caminho / agulha');await tool(page,'start');await button(page,'Iniciar viagem');await page.waitForFunction(()=>window.__experience.state.sceneState.values.progress>.04,{timeout:45000});assert.equal((await state(page)).sceneState.values.route,1);checks.push('bloqueio preventivo e viagem na rota alternativa');break;
 case 14:await tool(page,'duration');await range(page,'Duração em horas',3);assert.equal((await state(page)).sceneState.entities[0].value,3);await tool(page,'test');await button(page,'Iniciar / parar mecanismo');await page.waitForFunction(()=>window.__experience.state.sceneState.values.hour>8.05,{timeout:20000});checks.push('duração e relógio virtual');break;
 case 15:await tool(page,'beam');await button(page,'Girar para o próximo barco');await tool(page,'find');await button(page,'Marcar 1 · listras');assert.equal((await state(page)).sceneState.values.marked,0);checks.push('feixe angular e marcação coerente');break;
 case 16:await tool(page,'name');await button(page,'Usar pensamento fictício');await tool(page,'walk');await button(page,'Dar o próximo passo');assert.equal((await state(page)).sceneState.values.walk,1);assert.equal((await state(page)).sceneState.entities.length,4);checks.push('texto opcional e caminhada mantendo balões');break;
 case 17:await tool(page,'sail');await range(page,'Abertura da vela',.8);await range(page,'Leme: bombordo / boreste',.7);await tool(page,'anchor');await button(page,'Ancorar / levantar âncora');await page.waitForFunction(()=>window.__experience.state.sceneState.values.travel>.05,{timeout:25000});await button(page,'Ancorar / levantar âncora');assert.equal((await state(page)).sceneState.values.speed,0);checks.push('propulsão, leme e ancoragem');break;
 case 18:await tool(page,'rake');await button(page,'Aplicar no centro (teclado)');assert.ok((await state(page)).sceneState.heights.some(x=>x!==0));await tool(page,'water');await button(page,'Aplicar no centro (teclado)');assert.ok((await state(page)).sceneState.wet.some(x=>x>0));assert.equal((await state(page)).sceneState.values.erosion,0);checks.push('sulcos, umidade localizada, erosão opt-in');break;
 }
 console.log('AÇÕES',project,checks.at(-1));await page.waitForTimeout(400);await page.screenshot({path:join(captures,'desktop-interacao.png')});record.captures.push('desktop-interacao.png');await button(page,'Pausar');const frozen=await state(page);await page.waitForTimeout(300);assert.deepEqual((await state(page)).sceneState,frozen.sceneState);await button(page,'Continuar');checks.push('pausa congela simulação');
 await button(page,'Opções');const download=page.waitForEvent('download');await button(page,'Salvar sessão em arquivo JSON');const save=await download;const json=JSON.parse(await readFile(await save.path(),'utf8'));assert.equal(json.project,project);checks.push('exportação JSON voluntária');
 await button(page,'Recomeçar');await page.getByRole('button',{name:'Cancelar',exact:true}).click();checks.push('reinício exige confirmação');await page.locator('#closePanel').click();
 record.viewports=[];for(const [w,h]of[[1920,1080],[390,844],[360,640],[844,390],[768,1024]]){await page.setViewportSize({width:w,height:h});await page.waitForFunction(w=>innerWidth===w&&Math.round(document.querySelector('canvas').getBoundingClientRect().width)===w,w,{timeout:20000});const sizing=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth>innerWidth,canvas:document.querySelector('canvas').getBoundingClientRect().width,header:document.querySelector('header').getBoundingClientRect().bottom}));record.lastViewport={width:w,height:h,...sizing};assert.equal(sizing.scroll,false);assert.equal(Math.round(sizing.canvas),w);record.viewports.push({width:w,height:h,...sizing});if(w===390||w===360){await tool(page,kind===7?'organize':kind===8?'heat':kind===9?'wind':kind===10?'facts':kind===11?'tune':kind===12?'test':kind===13?'start':kind===14?'test':kind===15?'beam':kind===16?'wind':kind===17?'sail':'rake');await page.screenshot({path:join(captures,`mobile-${w}x${h}.png`)});record.captures.push(`mobile-${w}x${h}.png`);await page.locator('#closePanel').click()}}
 checks.push('1920×1080, 1280×720, 390×844, 360×640, tablet e paisagem');console.log('LAYOUT',project,'OK');record.diagnostics=await page.evaluate(()=>window.__experience.diagnostics);await page.setViewportSize({width:1280,height:720});await page.locator('#settings').click();await page.getByRole('combobox',{name:'Qualidade',exact:true}).selectOption('0');await page.waitForTimeout(200);record.lightDiagnostics=await page.evaluate(()=>window.__experience.diagnostics);
 console.log('OFFLINE',project,'iniciando');await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,{timeout:15000});await context.setOffline(true);await page.reload();await page.locator('#begin').click();await page.waitForFunction(()=>document.querySelector('#world')?.dataset.ready==='true',{timeout:60000});checks.push('reload offline com cache local');await context.setOffline(false);
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);record.pass=true;
 }catch(error){record.pass=false;record.failure=String(error.stack??error);await page.screenshot({path:join(captures,'falha.png')}).catch(()=>{});}
 await writeFile(join(captures,'qa-browser.json'),JSON.stringify(record,null,2));out.push(record);console.log(JSON.stringify({project,pass:record.pass,checks:checks.length,failure:record.failure,errors,diagnostics:record.diagnostics}),{flush:true});await context.close();await writeFile(artifactRoot?join(artifactRoot,'browser-batch.json'):join(projectRoot,'capturas','browser-batch.json'),JSON.stringify(out,null,2));
}
await browser.close();server.close();process.exit(out.some(r=>!r.pass)?1:0);
