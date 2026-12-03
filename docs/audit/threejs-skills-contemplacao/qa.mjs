import {spawn} from 'node:child_process';
const server=spawn(process.execPath,['Launcher/server.mjs','--port','5313','--no-prebuild'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,1500));
import {launchBrowser} from '../../../Ambientes 3D/Sistema/test/lib/playwright-resolver.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2]||'before'; const {browser,gpuMode}=await launchBrowser({gpu:'swiftshader'});const results=[];
for(const mobile of [false,true])for(const scene of (process.argv[3]==='bench'?['40-banco-na-praca']:process.argv[3]==='tree'?['33-arvore-fractal-viva']:['40-banco-na-praca','33-arvore-fractal-viva'])){
const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});const errors=[];await page.route('http://127.0.0.1:5313/**',async route=>{let file=decodeURIComponent(new URL(route.request().url()).pathname).slice(1);if(file.startsWith('Sistema/'))file='Cenas 3D/'+file;try{let body=await fs.readFile(path.resolve(file));if(phase==='before'&&file.includes('40-banco')){let t=body.toString();t=t.replace("sunPos: [-9.2, 5.2, -6.2], sunColor: '#ffdab0', sunIntensity: 2.75,","sunPos: [-5.2, 10.8, -6.2], sunColor: '#ffe9be', sunIntensity: 3.35,").replace("hemiSky: '#c9ddf6', hemiGround: '#3f281a', hemiIntensity: 0.80,","hemiSky: '#d8e6f8', hemiGround: '#3f281a', hemiIntensity: 0.84,").replace('normalScale: new THREE.Vector2(0.52, 0.52)','normalScale: new THREE.Vector2(0.85, 0.85)').replace('clearcoat: 0.12,','clearcoat: 0.24,').replace('clearcoatRoughness: 0.58,','clearcoatRoughness: 0.44,');body=Buffer.from(t);}if(phase==='before'&&file.includes('34-lago')&&file.endsWith('.html'))body=Buffer.from(body.toString().replace('1.0 - smoothstep(18.5, 22.0, distFromCenter)','smoothstep(22.0, 18.5, distFromCenter)').replace('mix(uSkyColor, uWaterShallow * 0.68, 0.18 + canopy * 0.3)','mix(uSkyColor, uWaterShallow * 1.35, 0.22)'));await route.fulfill({body,contentType:file.endsWith('.html')?'text/html':(file.endsWith('.js')||file.endsWith('.mjs'))?'text/javascript':file.endsWith('.css')?'text/css':undefined});}catch{await route.fulfill({status:404,body:''});}});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(m.text()))errors.push(m.text());});
await page.route('https://**',route=>route.abort());await page.goto('http://127.0.0.1:5313/'+encodeURI('Cenas 3D/Jogos/7 - Cenas 3D/'+scene+'/index.html'));await page.waitForTimeout(2200);for(const id of ['#status-overlay',...(phase!=='before'?['#loading-screen','#loading-overlay','#loading']:[])])if(await page.locator(id).count())await page.locator(id).waitFor({state:'hidden',timeout:60000});
const checks=[];
if(phase==='interaction'){
 const ids=scene.startsWith('40')?['btn-drawer','cam-macro','btn-reset']:['btn-toggle-drawer','btn-toggle-drawer','btn-play-growth'];
 for(const id of ids){await page.locator('#'+id).click({force:true});checks.push('clicked '+id);}
 const canvas=page.locator('canvas').first();
 await page.mouse.move(195,420);await page.mouse.down();
 await canvas.dispatchEvent('pointercancel',{pointerId:1,pointerType:mobile?'touch':'mouse'});
 await page.mouse.up();await page.evaluate(()=>window.dispatchEvent(new Event('blur')));checks.push('pointer cancellation and blur dispatched');
 await page.screenshot({path:`docs/audit/threejs-skills-contemplacao/final-${scene}-${mobile?'portrait':'desktop'}.png`});await page.setViewportSize(mobile?{width:844,height:390}:{width:1280,height:800});await page.waitForTimeout(400);checks.push('orientation/resize');
}
if(scene.startsWith('33')&&phase!=='before'){await page.locator('#ctrl-growth').evaluate(el=>{el.value='100';el.dispatchEvent(new Event('input',{bubbles:true}));});await page.waitForTimeout(500);}
const buttons=await page.locator('button:visible').evaluateAll(es=>es.map(e=>({id:e.id,text:e.textContent.trim().slice(0,65)})));
await page.screenshot({path:`docs/audit/threejs-skills-contemplacao/${phase}-${scene}-${mobile?'mobile':'desktop'}.png`});
results.push({scene,mobile,errors,checks,buttons,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});await page.close();}
await fs.writeFile(`docs/audit/threejs-skills-contemplacao/${phase}${process.argv[3]||''}.json`,JSON.stringify({gpuMode,results},null,2));await browser.close();server.kill();
