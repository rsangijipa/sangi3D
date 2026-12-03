import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { resolvePlaywright } from '../../../Ambientes 3D/Sistema/test/lib/playwright-resolver.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const phase=process.argv[2]||'after';
const {chromium}=await resolvePlaywright();
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const results=[];
try {
 for(const mobile of [false,true]) {
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile});
  const errors=[];const requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,600));});
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname!=='127.0.0.1') {requests.push(u.href);return route.abort();}
   let rel=decodeURIComponent(u.pathname).slice(1);
   if(rel.startsWith('Sistema/'))rel='Cenas 3D/'+rel;
   let file=path.resolve(root,rel);
   if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
   try {
    let body=await fs.readFile(file);
    if(phase==='before'&&rel.endsWith('poca-de-mare-e-o-relogio-da-lua/index.html')) {
     body=await fs.readFile(new URL('./before.html',import.meta.url));
     body=Buffer.from(body.toString().replaceAll('https://cdn.jsdelivr.net/npm/three@0.187.0/','../../../Sistema/shared/vendor/three-0.187.0/'));
    }
    if(rel.endsWith('poca-de-mare-e-o-relogio-da-lua/index.html'))body=Buffer.from(body.toString().replace('const isWebGPU = renderer.backend?.isWebGPUBackend === true;', 'const isWebGPU = renderer.backend?.isWebGPUBackend === true; window.__qaWebGPU = isWebGPU;'));
    await route.fulfill({body,contentType:rel.endsWith('.html')?'text/html':/\.(mjs|js)$/.test(rel)?'application/javascript':'application/octet-stream'});
   }catch {await route.fulfill({status:404,body:'missing'});}
  });
  await page.goto('http://127.0.0.1:5320/'+encodeURI('Cenas 3D/Jogos/7 - Cenas 3D/poca-de-mare-e-o-relogio-da-lua/index.html'));
  await page.waitForFunction(()=>document.querySelector('#loadScreen').hidden,{timeout:120000});
  const gate=await page.locator('#gate').isVisible();
  if(!gate) await page.waitForTimeout(1200);
  await page.screenshot({path:new URL(`${phase}-${mobile?'mobile':'desktop'}.png`,import.meta.url).pathname.slice(1)});
  if(phase==='after'&&!gate) {
   const overlap=await page.evaluate(()=>{const a=document.querySelector('#masthead').getBoundingClientRect(),b=document.querySelector('#topright').getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;});
   assert.equal(overlap,false,'Título e ações superiores devem ficar separados');
   if(await page.locator('#tutorial').isVisible())await page.locator('#tutSkip').click();
   await page.locator('#settingsBtn').click();
   assert.equal(await page.locator('#settingsPop').isVisible(),true);
   await page.locator('[data-q="baixa"]').click();
   await page.locator('[data-close="settingsPop"]').click();
   await page.locator('#lunaBtn').click();
   await page.locator('[data-phase="0.25"]').click();
   assert.equal(await page.locator('[data-phase="0.25"]').getAttribute('aria-pressed'),'true');
   await page.locator('[data-close="lunaPop"]').click();
   await page.locator('#stage canvas').dispatchEvent('pointercancel',{pointerId:1,pointerType:'touch'});
   await page.waitForTimeout(500);
  }
  results.push({mobile,gate,webgpu:await page.evaluate(()=>window.__qaWebGPU??null),errors,externalRequests:requests,canvas:await page.locator('#stage canvas').count(),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});
  await page.close();
 }
}finally {await browser.close();}
await fs.writeFile(new URL(phase+'.json',import.meta.url),JSON.stringify(results,null,2));
console.log(JSON.stringify(results));
if(results.some(r=>r.gate||r.errors.length||r.overflow||!r.canvas))process.exitCode=1;
