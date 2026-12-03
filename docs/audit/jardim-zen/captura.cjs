const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
(async()=>{
 const server = spawn(process.execPath,['Launcher/server.mjs','--port','5194','--no-prebuild'],{stdio:'ignore'});
 let browser;
 try {
  for(let i=0;i<50;i++){try{await fetch('http://127.0.0.1:5194/api/apps');break}catch{await new Promise(r=>setTimeout(r,200))}}
  browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const context=await browser.newContext({viewport:{width:1280,height:720}});
  await context.route('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', route=>route.fulfill({body:fs.readFileSync('Cenas 3D/Sistema/shared/vendor/three-r128.min.js'),contentType:'application/javascript'}));
  const page=await context.newPage(); page.on('pageerror',e=>console.log('PAGEERROR',e.message));
  const response=await page.goto('http://127.0.0.1:5194/Cenas%203D/Jogos/7%20-%20Cenas%203D/39-jardim-zen/index.html',{waitUntil:'domcontentloaded'});console.log('HTTP',response.status());
  await page.waitForTimeout(4500);
  console.log('buttons',await page.locator('button').count(),'canvas',await page.locator('canvas').count());
  await page.screenshot({path:`docs/audit/jardim-zen/${process.argv[2]||'antes'}-desktop.png`});
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(1000);await page.screenshot({path:`docs/audit/jardim-zen/${process.argv[2]||'antes'}-mobile.png`});
 }catch(e){console.log('ERROR',e)}finally{await browser?.close();server.kill()}
})();
