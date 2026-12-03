import {launchBrowser} from '../../../Ambientes 3D/Sistema/test/lib/playwright-resolver.mjs';
import fs from 'node:fs/promises';
const slugs=['38-deserto-que-floresce','39-jardim-zen'].filter(s=>!process.argv[3]||s.startsWith(process.argv[3]));
const phase=process.argv[2]||'before';const {browser}=await launchBrowser({gpu:'swiftshader'});const results=[];
for(const slug of slugs)for(const mobile of [false,true]){
 const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile}); const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
 const u=new URL(route.request().url());if(u.hostname!=='127.0.0.1')return route.abort();
 let rel=decodeURIComponent(u.pathname).slice(1);if(rel.startsWith('Sistema/'))rel='Cenas 3D/'+rel;
 try{let body=await fs.readFile(new URL('../../../'+rel,import.meta.url));if(phase==='before'&&rel.endsWith(slug+'/index.html'))body=await fs.readFile(new URL(slug+'-before.html',import.meta.url));
 await route.fulfill({body,contentType:rel.endsWith('.html')?'text/html':rel.endsWith('.js')?'application/javascript':rel.endsWith('.css')?'text/css':'application/octet-stream'});}catch{await route.fulfill({status:404,body:'missing'});}
 });
 const url='http://127.0.0.1:5312/'+encodeURI('Cenas 3D/Jogos/7 - Cenas 3D/'+slug+'/index.html');

 await page.goto(url); await page.waitForFunction(()=>{const e=document.querySelector('#loader,#loading-screen,#loading');return !e||getComputedStyle(e).visibility==='hidden'||getComputedStyle(e).display==='none'||Number(getComputedStyle(e).opacity)===0;},null,{timeout:90000});await page.waitForTimeout(700);
 if(phase==='after') {
 if(slug.startsWith('38')){if(await page.locator('#btn-panel-toggle').getAttribute('aria-expanded')!=='true')await page.locator('#btn-panel-toggle').click();await page.locator('[data-tab="ciclo"]').click();await page.locator('#btn-fast-bloom').click();}
 else {await page.locator('#mode-stone').click();await page.locator('[data-spawn="flat"]').click();await page.locator('[data-light="sunset"]').click();}
 await page.waitForTimeout(500);
 }
await page.screenshot({path:new URL(`${slug}-${phase}-${mobile?'mobile':'desktop'}.png`,import.meta.url).pathname.slice(1)});
 results.push({slug,mobile,errors,canvas:await page.locator('canvas').count(),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});await page.close();
}
await fs.writeFile(new URL(phase+(process.argv[3]?'-'+process.argv[3]:'')+'-results.json',import.meta.url),JSON.stringify(results,null,2));await browser.close();console.log(results);process.exit(0);
