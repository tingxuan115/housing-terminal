// node tests/touch.cjs. Both engines read the release bundle offline.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');

async function run(browser,engine){
  const page=await browser.newPage({viewport:{width:402,height:758},screen:{width:402,height:874},
    deviceScaleFactor:3,locale:'zh-CN',isMobile:true,hasTouch:true});
  page.setDefaultTimeout(4800);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const req=route.request();
    const name=new URL(req.url()).pathname.slice(1);
    if(req.method()!=='GET'||!/^(query\.html|icon\.svg|layout-[A-Z0-9]+\.css|terminal-[A-Z0-9]+\.js)$/.test(name)){
      errors.push(req.method()+' unexpected asset');return route.abort();
    }
    return route.fulfill({path:path.join(__dirname,'../docs',name)});
  });
  const el=s=>page.locator(s);
  const tap=act=>el('[data-action="'+act+'"]:visible').first().tap();
  const closed=()=>el('#sheet').waitFor({state:'hidden'});
  const frame=()=>el('#sheet').getAttribute('data-page');
  const outside=(x=185,y=70)=>page.touchscreen.tap(x,y);
  // Inject precise endpoints and cancellation cases that a perfect tap
  // cannot reproduce. The browser still does hit testing and layout.
  const gesture=(s,steps,extra={})=>page.evaluate(({s,steps,extra})=>{
    const el=document.querySelector(s),rect=el.getBoundingClientRect();
    const x=rect.left+rect.width/2,y=s==='#shade'?42:rect.top+rect.height/2;
    const point=(type,dx=0,dy=0,primary=true)=>el.dispatchEvent(new PointerEvent(type,{
      bubbles:true,cancelable:true,button:0,pointerType:'touch',pointerId:primary?88:89,isPrimary:primary,
      clientX:x+dx,clientY:y+dy
    }));
    point('pointerdown');
    if(extra.multi)point('pointerdown',0,0,false);
    for(const [dx,dy] of steps)point('pointermove',dx,dy);
    const preview=!document.querySelector('#quote').hidden;
    point(extra.cancel?'pointercancel':'pointerup',...steps.at(-1));
    if(extra.click)el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX:x+19,clientY:y-9}));
    return preview;
  },{s,steps,extra});
  await page.goto('https://housing.test/query.html');
  await el('#query').waitFor();
  // Default link, keyboard focused and compatibility click deliberately lost.
  await el('[name=address]').fill('中庚城');
  await el('#shade').evaluate(s=>s.addEventListener('click',e=>e.stopImmediatePropagation(),true));
  await outside(205,32);await closed();
  await tap('new');assert.equal(await el('[name=address]').inputValue(),'中庚城');
  await el('#query [aria-label^=清空楼盘]').tap();
  assert.equal(await el('[name=address]').inputValue(),'');
  assert.equal(await page.evaluate(()=>document.activeElement.name),'address');
  await el('[name=address]').fill('中庚城');
  await gesture('#shade',[[3,4]],{click:true});await closed();
  await page.reload();await el('#quickDeal:not(:empty)').waitFor();await closed();
  console.log(engine,'PASS backdrop tap, lost click, jitter, clear, draft, reload');
  await tap('new');
  await gesture('#shade',[[0,36],[0,2]],{click:true});
  await gesture('#shade',[[1,1]],{cancel:true,click:true});
  await gesture('#shade',[[0,1]],{multi:true,click:true});
  await page.mouse.click(48,48,{button:'right'});
  const panel=await el('#panel').boundingBox();
  await page.mouse.move(8,panel.y+90);await page.mouse.down();
  await page.mouse.move(12,30,{steps:4});await page.mouse.up();
  await page.touchscreen.tap(6,panel.y+100);
  await el('.product:has([name=report])').tap();
  assert.ok(await el('[name=report]').isChecked());
  await el('[name=area]').fill('91.5');
  await el('[name=area]').press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement.name),'address');
  await el('summary').tap();await el('[name=room]').fill('502');
  await el('[name=valuation]').tap();await el('[name=valuation]').tap();
  assert.ok(await el('[name=room]').isVisible());
  await tap('example');await el('[data-kind=valuation]').first().tap();await tap('preview');
  await gesture('#shade',[[3,0]],{click:true});
  assert.equal(await frame(),'example');
  await outside(32,44);
  assert.equal(await frame(),'query');assert.equal(await el('[name=room]').inputValue(),'502');
  await gesture('.modal-header',[[0,14],[0,18]]);
  assert.equal(await frame(),'query');
  await gesture('.modal-header',[[1,15],[3,104]]);
  await closed();
  console.log(engine,'PASS no drag-through, cancellation, multitouch, nested back, checkboxes, keyboard and swipe');
  const track='.track.asks svg';
  await tap('market');
  assert.equal(await gesture(track,[[0,22],[50,25]],{click:true}),false);
  assert.equal(await gesture(track,[[28,1],[70,1]],{click:true}),true);
  assert.equal(await el('#quote').isVisible(),false);
  assert.equal(await el('[data-action=deals]').getAttribute('aria-pressed'),'true');
  assert.equal(await el('#sheet').isVisible(),false);
  await tap('detail');
  const index=()=>el('.pager span').textContent();
  const card='.sale-card';
  assert.match(await index(),/^1 /);
  await gesture(card,[[0,20],[-70,22]]);
  assert.match(await index(),/^1 /);
  await gesture(card,[[-25,0],[-80,0]]);
  assert.match(await index(),/^2 /);
  await gesture(card,[[67,0]],{cancel:true});
  assert.match(await index(),/^2 /);
  await gesture(card,[[65,1]]);
  assert.match(await index(),/^1 /);
  await outside();await closed();
  assert.equal(await el('#rows [aria-current=true]').count(),1);
  await tap('history');await el('#content [data-action=new]').tap();await tap('close');await closed();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goBack();await el('.summary').waitFor();
  await el('[data-action=market][data-mode=asks]').tap();
  assert.equal(await el('[data-action=asks]').getAttribute('aria-pressed'),'true');
  await tap('summary');await el('.summary').waitFor();
  await tap('new');await outside(388,26);await closed();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS plot, direction lock, detail paging, close all, reduced motion');
  await page.close();
}
(async()=>{
  for(const engine of [chromium,webkit]){
    const browser=await engine.launch(engine===chromium&&process.platform==='win32'?{channel:'msedge'}:{});
    try{await run(browser,engine.name())}finally{await browser.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
