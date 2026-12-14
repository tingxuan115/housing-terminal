// Run with Playwright and its browsers installed: node tests/phone.cjs
// Only serve the built frontend in memory. No credentials, requests or real homes.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const root=path.resolve(__dirname,'../docs');

async function verify(browser,height){
  const page=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:3,
    viewport:{width:402,height},screen:{width:402,height:874},colorScheme:height===754?'dark':'light',locale:'zh-CN'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.method()!=='GET')errors.push(r.method()+' '+r.url())});
  page.setDefaultTimeout(7000);
  await page.route('**/*',route=>{
    const file=new URL(route.request().url()).pathname.slice(1);
    if(!/^(query\.html|icon\.svg|layout-[A-Z0-9]+\.css|terminal-[A-Z0-9]+\.js)$/.test(file))return route.abort();
    return route.fulfill({path:path.join(root,file)});
  });
  const el=s=>page.locator(s);
  const tap=name=>el('[data-action="'+name+'"]:visible').first().tap();
  const rect=s=>el(s).boundingBox();
  await page.goto('https://housing.test/query.html');
  await el('#query').waitFor();
  assert.deepEqual(await el('.dock button').allTextContents(),['查楼盘','查房产']);
  assert.equal(await el('[name=city]').inputValue(),'福州市');
  assert.equal(await el('#query input').count(),2);
  await el('#query button[type=submit]').tap();
  assert.equal(await el('[aria-invalid=true]').getAttribute('name'),'address');
  await el('[name=address]').fill('中庚城');
  await tap('example');
  assert.equal(await el('#area').textContent(),'楼盘行情');
  assert.equal(await el('[data-action=asks]').innerText(),'挂牌 5');
  assert.ok(!await el('#range').isVisible());
  assert.ok(!await el('[data-action=valuation]').isVisible());
  await tap('months');
  assert.match(await el('#content').innerText(),/2025-05[\s\S]*55,310/);
  await tap('close');await tap('report');
  assert.doesNotMatch(await el('#content').innerText(),/984\.27|170 ㎡|房屋总价值/);
  await tap('close');await tap('home');await tap('community');
  assert.equal(await el('[name=address]').inputValue(),'中庚城');
  await el('[data-action=switchQuery][data-mode=property]').tap();
  assert.equal(await el('[name=address]').inputValue(),'中庚城');
  await el('.kinds label:last-child').tap();
  await el('[name=area]').fill('88.5');
  await el('summary').tap();
  await page.setViewportSize({width:402,height:370});
  await el('[name=totalFloor]').fill('18');
  await page.waitForFunction(()=>{
    const field=document.querySelector('[name=totalFloor]').getBoundingClientRect();
    return field.top>=document.querySelector('.modal-header').getBoundingClientRect().bottom&&field.bottom<=innerHeight;
  });
  await page.setViewportSize({width:402,height});
  await tap('close');
  const list=await rect('.transactions'),dock=await rect('.dock');
  assert.ok(list.y+list.height<=dock.y,'Both visible rows should fit above the action bar');
  assert.match(await el('#spread').innerText(),/成交较挂牌低\s*1,717.*11\.5%/);
  await tap('other');
  await tap('asks');
  await el('#sort').selectOption('area');
  const point=await rect('.asks.track .point[data-index="0"]');
  await page.touchscreen.tap(point.x+point.width/2,point.y+point.height/2);
  await el('#sheet[open]').waitFor();
  assert.match(await el('#content').innerText(),/88\.8 万元/);
  await tap('close');
  assert.equal(await el('#rows .line[aria-current=true]').count(),1);
  assert.equal(await el('.point.picked').count(),1);
  await tap('new');
  assert.equal(await el('[name=area]').inputValue(),'88.5');
  assert.equal(await el('[name=totalFloor]').inputValue(),'18');
  assert.equal(await el('[name=kind]:checked').inputValue(),'法拍房报告评估');
  const outside=async()=>{
    await el('#sheet').waitFor();
    await page.touchscreen.tap(17,12);
  };
  await tap('example');
  assert.equal(await el('#example [name=area]').inputValue(),'170');
  assert.equal(await el('#sheet form').count(),0);
  await el('[data-kind=valuation]').first().tap();
  assert.equal(await el('#example [name=area]').inputValue(),'66.3');
  await tap('preview');
  assert.match(await el('#content').innerText(),/312\.16 万元/);
  await outside();
  await el('#example').waitFor();
  assert.equal(await el('#example [name=area]').inputValue(),'66.3');
  await page.keyboard.press('Escape');
  await el('#query').waitFor();
  assert.equal(await el('[name=totalFloor]').inputValue(),'18');
  assert.equal(await el('[name=kind]:checked').inputValue(),'法拍房报告评估');
  await tap('example');await tap('preview');
  assert.equal(await el('#name').textContent(),'成铭大厦');
  assert.match(await el('#spread').innerText(),/成交较挂牌低\s*2,798.*5\.0%/);
  assert.equal(await el('[data-action=asks]').innerText(),'挂牌 3');
  await el('#range').selectOption('all');
  assert.equal(await el('[data-action=asks]').innerText(),'挂牌 5');
  await tap('detail');
  assert.equal(await el('.negotiated').innerText(),'成交较挂牌低 97 万元（9.2%）');
  await tap('next');
  assert.match(await el('#content').innerText(),/880 万元/);
  await outside();
  await el('#sheet').waitFor({state:'hidden'});
  assert.equal(await el('#rows [aria-current=true]').getAttribute('data-id'),'1');
  await el('#sort').selectOption('price');
  assert.equal(await el('#rows [aria-current=true]').getAttribute('data-id'),'0');
  await tap('other');
  assert.match(await el('#content').innerText(),/无法计算同地段中位价/);
  await outside();
  assert.equal(await el('[data-action=scope][data-id="0"]').getAttribute('aria-pressed'),'true');
  await tap('search');await tap('demo');
  assert.equal(await el('#sort').inputValue(),'area');
  assert.equal(await el('[data-action=scope][data-id="1"]').getAttribute('aria-pressed'),'true');
  assert.equal(await el('[data-action=asks]').getAttribute('aria-pressed'),'true');
  assert.match(await el('#rows [aria-current=true]').innerText(),/88\.8/);
  await tap('search');await tap('sampleReport');
  assert.equal(await el('#sort').inputValue(),'price');
  assert.equal(await el('#range').inputValue(),'all');
  assert.match(await el('#rows [aria-current=true]').innerText(),/880/);
  await tap('report');
  assert.match(await el('#content a').getAttribute('href'),/^https:\/\/s1\.ljcdn\.com\/.*\.pdf$/);
  await outside();
  await el('#sheet').waitFor({state:'hidden'});
  await tap('new');
  assert.equal(await el('#query [name=area]').inputValue(),'88.5');
  await el('[name=address]').fill('示例路');
  await el('[name=area]').fill('88.555');
  await el('#query button[type=submit]').tap();
  assert.equal(await el('[aria-invalid=true]').getAttribute('name'),'area');
  await el('[name=area]').fill('88.55');
  await el('summary').tap();
  await el('[name=floor]').fill('19');
  await el('summary').tap();
  await el('#query button[type=submit]').tap();
  assert.equal(await el('[aria-invalid=true]').getAttribute('name'),'floor');
  assert.equal(await el('[name=floor]').isVisible(),true);
  await tap('close');
  await el('h1 [data-action=home]').tap();
  assert.equal(await el('#name').textContent(),'书香名邸');
  assert.equal(await el('#sort').inputValue(),'recent');
  assert.equal(await el('#range').inputValue(),'all');
  assert.equal(await el('[data-action=scope][data-id="0"]').getAttribute('aria-pressed'),'true');
  assert.equal(await el('[data-action=deals]').getAttribute('aria-pressed'),'true');
  assert.equal(await el('#rows [aria-current=true]').count(),0);
  await page.reload();
  await el('#soldPrice:not(:empty)').waitFor();
  assert.equal(await el('#sheet').isVisible(),false);
  assert.match(await el('#source').innerText(),/示例数据/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  await page.close();
}

(async()=>{
  for(const engine of [chromium,webkit]){
    const browser=await engine.launch(engine===chromium&&process.platform==='win32'?{channel:'msedge'}:{});
    try{
      for(const h of [714,754,874]){
        await verify(browser,h);
        console.log('PASS',engine.name(),402,h);
      }
    }finally{await browser.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
