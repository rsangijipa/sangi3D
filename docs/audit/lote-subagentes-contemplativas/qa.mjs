import {spawn} from 'node:child_process';
const server=spawn(process.execPath,['Launcher/server.mjs','--port','5313','--no-prebuild'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,1500));
import {launchBrowser} from '../../../Ambientes 3D/Sistema/test/lib/playwright-resolver.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2]||'before'; const {browser,gpuMode}=await launchBrowser({gpu:'swiftshader'});const results=[];
for(const mobile of [false,true])for(const scene of (process.argv[3]==='lake'?['34-lago-das-vitorias-regias']:['32-string-art','34-lago-das-vitorias-regias','37-atelie-de-aquarela'])){
const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});const errors=[];await page.route('http://127.0.0.1:5313/**',async route=>{let file=decodeURIComponent(new URL(route.request().url()).pathname).slice(1);if(file.startsWith('Sistema/'))file='Cenas 3D/'+file;try{let body=await fs.readFile(path.resolve(file));if(phase==='before'&&file.includes('34-lago')&&file.endsWith('.html'))body=Buffer.from(body.toString().replace('1.0 - smoothstep(18.5, 22.0, distFromCenter)','smoothstep(22.0, 18.5, distFromCenter)').replace('mix(uSkyColor, uWaterShallow * 0.68, 0.18 + canopy * 0.3)','mix(uSkyColor, uWaterShallow * 1.35, 0.22)'));await route.fulfill({body,contentType:file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':undefined});}catch{await route.fulfill({status:404,body:''});}});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(m.text()))errors.push(m.text());});
await page.goto('http://127.0.0.1:5313/'+encodeURI('Cenas 3D/Jogos/7 - Cenas 3D/'+scene+'/index.html'));await page.waitForTimeout(2200);if(await page.locator('#loading-screen').count())await page.locator('#loading-screen').waitFor({state:'hidden',timeout:60000});
const checks=[];
if(phase==='interaction'){
 const ids=scene.startsWith('32')?['btn-uv-toggle','btn-toggle-sidebar']:scene.startsWith('34')?['btn-dive','btn-cam-orbit','btn-panel-toggle']:['btn-mode-orbit','btn-mode-paint','btn-dry-now'];
 for(const id of ids){await page.locator('#'+id).click({force:true});checks.push('clicked '+id);}
 const canvas=page.locator('#canvas-container canvas').first();
 await page.mouse.move(195,420);await page.mouse.down();
 await canvas.dispatchEvent('pointercancel',{pointerId:1,pointerType:mobile?'touch':'mouse'});
 await page.mouse.up();await page.evaluate(()=>window.dispatchEvent(new Event('blur')));checks.push('pointer cancellation and blur dispatched');
 await page.setViewportSize(mobile?{width:844,height:390}:{width:1280,height:800});await page.waitForTimeout(400);checks.push('orientation/resize');
}
const buttons=await page.locator('button:visible').evaluateAll(es=>es.map(e=>({id:e.id,text:e.textContent.trim().slice(0,65)})));
await page.screenshot({path:`docs/audit/lote-subagentes-contemplativas/${phase}-${scene}-${mobile?'mobile':'desktop'}.png`});
results.push({scene,mobile,errors,checks,buttons,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});await page.close();}
await fs.writeFile(`docs/audit/lote-subagentes-contemplativas/${phase}${process.argv[3]||''}.json`,JSON.stringify({gpuMode,results},null,2));await browser.close();server.kill();
