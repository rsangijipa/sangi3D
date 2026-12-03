from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1366,'height':768});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(Path(__file__).with_name('index.html').read_text());page.locator('#enter').click();page.wait_for_timeout(500);page.screenshot(path=str(Path(__file__).with_name('preview.png')));print('backend',page.evaluate('Sangi139.backend()'),'error',page.locator('#error').is_visible());page.locator('#pause').click();page.locator('#rain').fill('100');page.locator('#apply').click();page.locator('#pause').click();page.evaluate('Sangi139.step(200)');assert page.evaluate('Sangi139.getState().water')==1;assert page.evaluate('Sangi139.getState().overflow')>0;page.locator('[data-view=macro]').click();page.wait_for_timeout(300);page.screenshot(path=str(Path(__file__).with_name('macro.png')));page.locator('#compare').click();assert 'Referência 100%' in page.locator('#comparison').inner_text();page.locator('#rain').fill('0');page.locator('#cancel').click();assert page.locator('#rain').input_value()=='100';page.on('dialog',lambda d:d.accept());page.locator('#reset').click();assert page.evaluate('Sangi139.getState().water')<.4
 for w,h in [(360,800),(390,844),(844,390),(768,1024),(1366,768)]:
  page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(130);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');
  if w<=760:
   page.locator('#dataTab').click();assert page.locator('#rain').is_visible();page.locator('#sceneTab').click();assert page.locator('#gl').is_visible()
  print('viewport',w,h,'OK')
 page.locator('#exit').click();assert page.locator('#cover').is_visible();page.locator('#enter').click();assert not page.locator('#cover').is_visible();print('pageerrors',errors);assert not errors;b.close()
