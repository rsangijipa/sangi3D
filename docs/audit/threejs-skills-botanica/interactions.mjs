import fs from 'node:fs';
import {launchBrowser} from '../../../Ambientes 3D/Sistema/test/lib/playwright-resolver.mjs';
const {browser}=await launchBrowser({gpu:'swiftshader'});
const phase=process.argv[2]||'before';
const results=[];
for(const name of ['35-universo-dentro-de-uma-flor','36-jardim-de-orquideas']) {
 for(const mobile of [true]) {
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile});
 await context.route('http://127.0.0.1:5312/**',async route=>{const u=new URL(route.request().url());const f=decodeURIComponent(u.pathname).slice(1);try{await route.fulfill({path:f});}catch{await route.abort();}});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5312/'+encodeURI('Cenas 3D/Jogos/7 - Cenas 3D/'+name+'/index.html'),{waitUntil:'domcontentloaded'});
 await page.locator('#loader').waitFor({state:'hidden',timeout:60000});await page.waitForTimeout(1400);
 const cdp=await context.newCDPSession(page);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:130,y:420,id:1},{x:250,y:420,id:2}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:110,y:420,id:1},{x:270,y:420,id:2}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[{x:110,y:420,id:1}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:115,y:420,id:1}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 await page.mouse.move(180,450);await page.mouse.down();await page.mouse.move(230,460,{steps:4});await page.mouse.up();
 if(name.startsWith('35')) {await page.locator('[data-species="orchid"]').click();await page.waitForTimeout(250);await page.locator('#btn-toggle-panel').click();await page.locator('[data-scale="0"]').click();}
 else {await page.locator('[data-cam="bench"]').click();}
 await page.waitForTimeout(300);
 const info=await page.evaluate(()=>({canvas:!!document.querySelector('canvas'),overflow:document.documentElement.scrollWidth>innerWidth,buttons:[...document.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width>0).length}));
 results.push({name,mobile,...info,errors});await context.close();
 }
}
fs.writeFileSync(new URL(`./interactions.json`,import.meta.url),JSON.stringify(results,null,2));await browser.close();console.log(results);
