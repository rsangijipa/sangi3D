const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const assert = require('node:assert/strict');
(async()=>{
 const server=spawn(process.execPath,['Launcher/server.mjs','--port','5195','--no-prebuild'],{stdio:'ignore'}); let browser;
 try {
  let ready=false;for(let i=0;i<60;i++){try{await fetch('http://127.0.0.1:5195/api/apps');ready=true;break}catch{await new Promise(r=>setTimeout(r,200))}}assert(ready,'launcher');
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  for(const [width,height] of [[1280,720],[390,844]]){
   const context=await browser.newContext({viewport:{width,height}});await context.route('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',route=>route.fulfill({body:fs.readFileSync('Cenas 3D/Sistema/shared/vendor/three-r128.min.js'),contentType:'application/javascript'}));
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   const response=await page.goto('http://127.0.0.1:5195/Cenas%203D/Jogos/7%20-%20Cenas%203D/39-jardim-zen/index.html',{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);await page.waitForTimeout(3000);
   await page.screenshot({path:`docs/audit/jardim-zen/depois-${width}.png`});
   await page.locator('[data-light="sunset"]').click(); assert(await page.locator('[data-light="sunset"]').evaluate(e=>e.classList.contains('active')));
   await page.locator('[data-light="noon"]').click();assert(await page.locator('[data-light="noon"]').evaluate(e=>e.classList.contains('active')));
   await page.locator('#mode-stone').click();assert(await page.locator('#mode-stone').evaluate(e=>e.classList.contains('active')));
   await page.locator('[data-spawn="river"]').click();
   await page.locator('#btn-reset-stones').click();
   await page.locator('#mode-rake').click();await page.locator('#btn-reset-sand').click();
   await page.mouse.move(width*.45,height*.4);await page.mouse.down();await page.mouse.move(width*.58,height*.5,{steps:5});await page.mouse.up();
   await page.locator('#mode-camera').click();await page.locator('[data-preset="top"]').click();assert(await page.locator('[data-preset="top"]').evaluate(e=>e.classList.contains('active')));
   assert.deepEqual(errors,[]);console.log(`${width}x${height}: HTTP 200, luz, pedras, areia e câmera: OK`);await context.close();
  }
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
