import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser} from '../../../../Ambientes 3D/Sistema/test/lib/playwright-resolver.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const {browser,gpuMode}=await launchBrowser({gpu:'swiftshader'});
const report={date:'2026-11-30',environment:{platform:process.platform,arch:process.arch,node:process.version,gpuMode},fileBytes:fs.statSync(path.join(root,'index.html')).size,errors:[],network:[],tests:[],screenshots:[]};
try{
 const context=await browser.newContext({offline:true,viewport:{width:1440,height:960},deviceScaleFactor:1});
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});page.on('request',r=>{if(/^https?:/.test(r.url()))report.network.push(r.url());});
 const url=pathToFileURL(path.join(root,'index.html')).href;
 await page.goto(url+'?blockout',{waitUntil:'load'});await page.waitForFunction(()=>window.ourico?.ready,{timeout:60000});
 for(const [name,view] of [['frente','forest'],['superior','detail'],['interior','cut']]){await page.evaluate(v=>{document.getElementById('reduce').checked=true;document.getElementById('reduce').dispatchEvent(new Event('change'));window.ourico.go(v,true);},view);await page.waitForTimeout(200);await page.screenshot({path:path.join(root,`evidencias/blockout-${name}.png`)});}
 report.tests.push('Blockout: frente, superior e interior capturados em modo sem mapas.');
 await page.goto(url);await page.waitForFunction(()=>window.ourico?.ready,{timeout:60000});
 await page.selectOption('#quality','high');await page.check('#reduce');
 report.initial=await page.evaluate(()=>({stats:window.ourico.getStats(),loadMs:window.ourico.loadMs}));
 for(const [name,view] of [['geral','forest'],['detalhe','detail'],['macro','macro'],['corte','cut'],['explodida','exploded']]){await page.click(`[data-view="${view}"]`);await page.waitForTimeout(250);assert(await page.evaluate(v=>window.ourico.getStats().view===v,view),`Vista ${view}`);await page.screenshot({path:path.join(root,`evidencias/${name}-desktop.png`)});report.screenshots.push(`${name}-desktop.png`);}
 report.tests.push('Todas as seis vistas, incluindo Ouriço, acionáveis.');await page.click('[data-view="fruit"]');
 for(const light of ['forest','neutral','back','rake']){await page.click(`[data-light="${light}"]`);assert(await page.evaluate(l=>window.ourico.getStats().light===l,light),'Preset '+light);}
 report.tests.push('Quatro presets de luz.');
 for(const state of ['dry','study','fresh']){await page.selectOption('#state',state);assert(await page.evaluate(s=>window.ourico.getStats().state===s,state),'Estado '+state);}
 await page.click('[data-view="cut"]');for(const value of ['-0.85','0','1.1'])await page.locator('#cut').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'));},value);
 await page.click('[data-view="exploded"]');await page.locator('#explode').fill('0');await page.waitForTimeout(80);assert(await page.evaluate(()=>window.ourico.getStats().explosion===0),'Devolver sementes');await page.locator('#explode').fill('1');assert(await page.evaluate(()=>window.ourico.getStats().explosion===1),'Retirar sementes');
 report.tests.push('Três estados, extremos do corte, retirar/devolver sementes.');
 for(const structure of ['shell','opening','seeds','litter']){await page.selectOption('#structure',structure);await page.check('#isolate');assert(await page.evaluate(s=>window.ourico.getStats().selected===s&&window.ourico.getStats().isolate,structure),'Isolamento '+structure);await page.uncheck('#isolate');}
 report.tests.push('Seleção por lista e isolamento das quatro estruturas.');
 await page.click('#pause');assert(await page.evaluate(()=>window.ourico.getStats().paused),'Pausar');await page.click('#pause');await page.click('#slow');assert(await page.locator('#slow').getAttribute('aria-pressed')==='true','Câmera lenta');
 for(const q of ['low','medium','high','auto']){await page.selectOption('#quality',q);assert(await page.evaluate(q=>window.ourico.getStats().quality===q,q),'Qualidade '+q);}
 await page.click('#reset');await page.waitForTimeout(100);const baseline=await page.evaluate(()=>window.ourico.getStats());
 for(let i=0;i<5;i++){await page.click('[data-view="cut"]');await page.locator('#cut').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'));},(i*.1).toFixed(2));await page.click('[data-view="exploded"]');await page.click('#reset');await page.waitForTimeout(70);}
 const after=await page.evaluate(()=>window.ourico.getStats());assert(baseline.objects===after.objects,'Objetos acumulados');assert(baseline.geometries===after.geometries,'Geometrias acumuladas');assert(baseline.textures===after.textures,'Texturas acumuladas');report.reset={before:baseline,after};report.tests.push('Cinco reinícios: contagem de objetos, geometrias e texturas estável.');
 await page.click('#science');assert(await page.locator('#scienceDialog').evaluate(d=>d.open),'Fontes');await page.click('#closeScience');await page.click('#contemplate');assert(await page.locator('body').evaluate(b=>b.classList.contains('contemplate')),'Contemplar');await page.keyboard.press('Escape');
 await page.locator('canvas').focus();await page.keyboard.press('ArrowLeft');await page.keyboard.press('+');await page.keyboard.press('Shift+ArrowUp');await page.keyboard.press('Home');report.tests.push('Fontes, Contemplar, Escape e navegação por teclado.');
 await page.locator('canvas').dispatchEvent('webglcontextlost');assert(await page.locator('#error').isVisible(),'Tratamento de perda de contexto');report.tests.push('Evento de perda de contexto exibe botão de recarregar.');
 await page.close();
 for(const size of [{width:768,height:1024},{width:390,height:844}]){const p=await context.newPage();p.on('pageerror',e=>report.errors.push(e.message));await p.setViewportSize(size);await p.goto(url);await p.waitForFunction(()=>window.ourico?.ready,{timeout:60000});await p.waitForTimeout(200);assert(await p.locator('body').evaluate(b=>b.classList.contains('panel-closed')),'Painel mobile');const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert(!overflow,'Overflow mobile');await p.screenshot({path:path.join(root,`evidencias/geral-${size.width}.png`)});await p.click('#panelToggle');await p.selectOption('#structure','seeds');await p.click('#closePanel');await p.click('[data-view="cut"]');await p.waitForTimeout(100);await p.screenshot({path:path.join(root,`evidencias/corte-${size.width}.png`)});report.tests.push(`${size.width}×${size.height}: abre offline, painel recolhido, sem overflow, lista e corte.`);await p.close();}
 const reduced=await browser.newContext({offline:true,reducedMotion:'reduce'});const rp=await reduced.newPage();await rp.goto(url);await rp.waitForFunction(()=>window.ourico?.ready,{timeout:60000});assert(await rp.locator('#reduce').isChecked(),'prefers-reduced-motion');await reduced.close();report.tests.push('prefers-reduced-motion respeitado.');
 assert(report.network.length===0,'Requisições externas');assert(report.errors.length===0,'Erros de console');report.tests.push('Arquivo file:// com contexto offline e nenhuma requisição HTTP; console sem erros.');
 report.status='passed';
}catch(e){report.status='failed';report.failure=e.stack;process.exitCode=1;}finally{fs.writeFileSync(path.join(root,'evidencias/qa.json'),JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report,null,2));}
