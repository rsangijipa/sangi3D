import fs from 'node:fs';
import {launchBrowser} from '../../../Ambientes 3D/Sistema/test/lib/playwright-resolver.mjs';
const {browser}=await launchBrowser({gpu:'swiftshader'});
const phase=process.argv[2]||'before';
const results=[];
for(const name of ['28-cosmos-sulphureus','29-cosmo-laranja','30-rosa-de-jardim']) {
 for(const mobile of [false,true]) {
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile});
 await context.route('http://127.0.0.1:5312/**',async route=>{const u=new URL(route.request().url());const f=decodeURIComponent(u.pathname).slice(1);try{await route.fulfill({path:f});}catch{await route.abort();}});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5312/'+encodeURI('Cenas 3D/Jogos/7 - Cenas 3D/'+name+'/index.html'),{waitUntil:'domcontentloaded'});
 await page.waitForTimeout(2200);
 await page.screenshot({path:new URL(`./${name}-${mobile?'mobile':'desktop'}-${phase}.png`,import.meta.url).pathname.replace(/^\/(\w:)/,'$1')});
 if(phase==='after') {
 const preset=page.locator('[data-cam]').last();await preset.click();await page.waitForTimeout(250);
 await page.mouse.move(190,380);await page.mouse.down();await page.mouse.move(250,420,{steps:8});await page.mouse.up();
 await page.evaluate(()=>document.querySelector('canvas').dispatchEvent(new PointerEvent('pointercancel',{pointerId:7,bubbles:true})));
}
 const info=await page.evaluate(()=>({canvas:!!document.querySelector('canvas'),overflow:document.documentElement.scrollWidth>innerWidth,buttons:[...document.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width>0).length}));
 results.push({name,mobile,...info,errors});await context.close();
 }
}
fs.writeFileSync(new URL(`./${phase}.json`,import.meta.url),JSON.stringify(results,null,2));await browser.close();console.log(results);
