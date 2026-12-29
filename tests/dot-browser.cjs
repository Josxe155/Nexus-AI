const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 try {
  const page=await browser.newPage();
  page.setDefaultTimeout(18000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.hostname!=='local.invalid')return route.abort();
    const name=u.pathname==='/'?'/index.html':u.pathname;
    const type=name.endsWith('.mjs')?'application/javascript':undefined;
    return route.fulfill({path:'dist-firebase'+name,contentType:type});
  });
  await page.goto('https://local.invalid/');
  await page.waitForSelector('#status:text("Listo")');
  for(const width of [1280,320,390]){
    await page.setViewportSize({width,height:width===320?640:800});
    await page.waitForTimeout(420);
    if(process.env.NEXUS_SCREENSHOTS)await page.screenshot({path:'/tmp/chat'+width+'.png'});
    assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await page.click('#dot');
    await page.fill('#dot-panel input','Quiero ejecutar un script');
    assert.match(await page.locator('.recommended').innerText(),/Codex/);
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('Control+k');
  await page.fill('#dot-panel input','formatear JSON');
  await page.keyboard.press('Enter');
  await page.locator('.code-studio input[type=file]').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from('{"x":123}')});
  await page.waitForSelector('.studio-status:text("Cargado")');
  await page.locator('.studio-code-editor').press('Control+Enter');
  await page.waitForSelector('.studio-console:text("JSON válido")');
  assert.deepEqual(errors,[]);
  console.log('Dot, selección, importación y validación JSON aprobados');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
