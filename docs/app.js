import {comparables,median,normalizeLookup,needsArea,sameLookup,communityArea,parseReport,parseValuation} from './domain.js';
import {matchesFor,reusable,monthlySales,ambiguous} from '../src/community.js';
import {init,rpc,disconnect,isOwner,localOwner,temporaryDevice,authorized,readPdf,saveSummary,restoreSummaries} from './connection.js';
import {reportInfo,readParts} from '../src/pdf.js';
import {unpackCases} from './cases.js';
import {sample} from './sample.js';
import {reportExample,valuationExample} from '../src/examples.js';
import {money,distribution,ordered,spread,dealDifference} from '../src/market.js';
import {enableSheets,enablePlot} from '../src/gestures.js';
const $=s=>document.querySelector(s), by=id=>document.getElementById(id);
const txt=(id,s)=>by(id).textContent=s;
const icon=name=>`<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const wide=matchMedia('(min-width: 960px)');
const rowLimit=()=>wide.matches?4:2;
let pools=[],pool;
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const action=(act,label,style='primary')=>`<button class="${style}" type="button" data-action="${act}">${esc(label)}</button>`;
const items=arr=>'<dl>'+arr.filter(([,v])=>v!=null&&v!=='').map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>';
const dialog=by('sheet'),panel=by('panel'),content=by('content');
const showing=()=>dialog.open&&!dialog.hasAttribute('data-closing');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const demo=sample(),homes=[];
const directEntry='https://tingxuan115.github.io/housing-terminal/query.html#access=';
let home=demo,scope=0,mode='deals',expanded=false,rows=[],online=false,toastTimer,draft={},pollTimer,selected=null;
// Keep each property's view in memory only; never cache inputs or attach them to a URL.
const views=new WeakMap(),overviewViews=new WeakMap();
let overview=true,opening,overviewInput;
const defaultProducts={valuation:true,report:false};
const casesEnabled=false; // Keep the separate case library hidden while its quota is unavailable.
const selectedProducts=values=>({valuation:!!values.valuation,report:!!values.report});
const sameLabel=()=>overview?'同楼盘':'同小区';
let picks={},historyLoading=false,viewVersion=0;
function notice(s){clearTimeout(toastTimer);txt('status',s);by('status').hidden=false;toastTimer=setTimeout(()=>by('status').hidden=true,4300)}
const trail=[];
let resizeAnimation,navAnimation;
function animateNavigation(dir){
  navAnimation?.cancel();
  if(reduceMotion.matches)return;
  navAnimation=content.animate([{opacity:.55,transform:'translateX('+dir*10+'px)'},{opacity:1,transform:'translateX(0)'}],
    {duration:155,easing:'ease-out'});
}
function resizeSheet(before){
  if(reduceMotion.matches||!before||!showing()||document.activeElement?.matches('input'))return;
  resizeAnimation?.cancel();
  const after=panel.offsetHeight;
  if(Math.abs(before-after)<4)return;
  resizeAnimation=panel.animate([{height:before+'px'},{height:after+'px'}],
    {duration:190,easing:'cubic-bezier(.2,.75,.25,1)'});
}
function setHeading(title,tag){
  txt('heading',title);
  dialog.dataset.page=tag;
  dialog.querySelector('[data-action="back"]').hidden=trail.length===0;
  dialog.querySelector('[data-action="example"]').hidden=tag!=='query';
  panel.style.bottom='';panel.style.maxHeight='';
}
function open(title,body,tag=''){
  if(dialog.hasAttribute('data-closing'))return;
  const updating=showing()&&tag&&dialog.dataset.page===tag;
  const active=updating&&content.contains(document.activeElement)?document.activeElement.dataset.action:null;
  resizeAnimation?.cancel();
  const scroll=updating?panel.scrollTop:0;
  setHeading(title,tag);
  txt('message','');
  content.innerHTML=body;
  if(!showing())dialog.showModal();
  if(!updating)by('heading').focus({preventScroll:true});
  else if(active)content.querySelector('[data-action="'+active+'"]:enabled')?.focus({preventScroll:true});
  panel.scrollTop=scroll;
}
// Keep live form controls (including incomplete input), focus and scroll on drill-down.
function drill(next){
  const nested=showing();
  if(nested){
    const frame={title:by('heading').textContent,tag:dialog.dataset.page,scroll:panel.scrollTop,
      focus:document.activeElement,message:by('message').textContent,body:document.createDocumentFragment()};
    frame.body.append(...content.childNodes);
    trail.push(frame);
  }
  next();
  if(nested)animateNavigation(1);
}
function back(offset=0){
  if(!showing())return;
  const frame=trail.pop();
  if(!frame){close({offset});return}
  resizeAnimation?.cancel();
  setHeading(frame.title,frame.tag);
  content.replaceChildren(frame.body);txt('message',frame.message);
  if(frame.tag==='report')showReport();
  if(frame.tag==='valuation')showValuation();
  if(frame.tag==='records')renderRecords();
  if(frame.tag==='query')renderMatches();
  const target=frame.focus;
  (target?.isConnected&&dialog.contains(target)&&!target.matches('input')&&!target.hidden?target:by('heading')).focus({preventScroll:true});
  panel.scrollTop=frame.scroll;
  animateNavigation(-1);
}
function close({immediate=false,offset=0}={}){
  if(!showing())return;
  const leavingDetail=dialog.dataset.page==='detail';
  const leavingQuery=dialog.dataset.page==='query'||trail.some(frame=>frame.tag==='query');
  if(leavingQuery){
    // A refresh should not cover a submitted result with the entry form.
    const nav=window.history;
    nav.replaceState({...nav.state,queryDismissed:true},'');
  }
  trail.length=0;
  resizeAnimation?.cancel();
  navAnimation?.cancel();
  const finish=()=>{
    dialog.close();
    dialog.style.height='';
    delete dialog.dataset.closing;
    panel.style.bottom='';panel.style.maxHeight='';
    if(!leavingDetail||!selected)return;
    const line=by('rows').querySelector('[aria-current=true]');
    if(!line)return;
    const box=line.getBoundingClientRect();
    if(box.bottom>innerHeight||box.top<0)line.scrollIntoView({block:'nearest'});
  };
  if(immediate||reduceMotion.matches){finish();return}
  // Keep the modal in the top layer until the dismissal gesture has ended.
  // This also blocks a second tap from activating a button behind the sheet.
  dialog.dataset.closing='true';
  if(document.activeElement?.matches('input'))document.activeElement.blur();
  const out=panel.animate([{opacity:1,transform:'translateY('+offset+'px)'},{opacity:0,transform:'translateY('+(offset+36)+'px)'}],
    {duration:130,easing:'ease-out',fill:'forwards'});
  const fade=by('shade').animate([{opacity:1-Math.min(.52,offset/panel.offsetHeight)},{opacity:0}],{duration:130,fill:'forwards'});
  // The browser can pause animations while restoring a tab or changing
  // viewport size. A transparent modal must never keep intercepting input.
  let done=false;
  const complete=()=>{
    if(done)return;
    done=true;clearTimeout(timeout);
    finish();out.cancel();fade.cancel();
  };
  const timeout=setTimeout(complete,230);
  fade.finished.then(complete,complete);
}
dialog.addEventListener('cancel',e=>{e.preventDefault();if(showing())back()});
function errors(e){
  if(!showing()){notice(e.message);return}
  txt('message',e.message);
  by('message').scrollIntoView({block:'nearest'});
}
async function copyAccess(btn,value,label){
  try{await navigator.clipboard.writeText(value);btn.textContent='已复制'+label}
  catch{
    if(!showing()||!content.contains(btn))return;
    drill(()=>open(label,'<p class="intro">长按复制</p><input aria-label="授权" type="text" readonly>'+action('back','返回','secondary')));
    const field=content.querySelector('input');field.value=value;field.select();
  }
}
function view(h,fresh=false,asCommunity=!!h.community||h===demo,submitted){
  clearTimeout(pollTimer);
  viewVersion++;
  // Remember only an explicit return home for this browser entry, including a reload.
  const nav=window.history;
  if(nav.state?.marketDetail||!!nav.state?.housingHome!==(h===demo)){
    nav.replaceState({...nav.state,housingHome:h===demo,marketDetail:null},'');
  }
  if(home.report){
    picks[mode]={selected,expanded};
    (overview?overviewViews:views).set(home,{mode,scope,picks,period:by('period').value,range:by('range').value,sort:by('sort').value});
  }
  resetOverview();
  overview=asCommunity;
  overviewInput=submitted;
  const prev=(!fresh&&(overview?overviewViews:views).get(h))||{};
  home=h;mode=prev.mode||'deals';scope=prev.scope||0;picks=prev.picks||{};
  selected=picks[mode]?.selected||null;expanded=!!picks[mode]?.expanded;
  by('period').value=prev.period||'3';by('range').value=overview?'all':prev.range||'near';by('sort').value=prev.sort||'recent';
  close({immediate:true});draw();window.scrollTo(0,0);
}

function showRow(r,i,deal,cases=false){
  const context=cases||scope?r.name:r.floor;
  const info=deal?r.date+' 成交':'在售 '+r.days+' 天';
  return `<button data-action="${cases?'caseRow':'detail'}" data-id="${i}" class="line" ${selected===r?'aria-current="true"':''}>
    <span><strong>${money(r.area)} ㎡</strong>${[context,r.face].filter(Boolean).map(s=>`<span class="attr">${esc(s)}</span>`).join('')}<small>${esc(info)}</small></span>
    <span><b>${money(r.price)} <em>万</em></b><small>${money(r.unit)} 元/㎡</small></span></button>`;
}

function highlight(record){
  for(const cursor of by('distribution').querySelectorAll('.cursor'))cursor.setAttribute('visibility','hidden');
  for(const mark of document.querySelectorAll('.point')){
    const list=pool[mark.closest('button').dataset.mode];
    const picked=list[Number(mark.dataset.index)]===record;
    mark.classList.toggle('picked',picked);
    if(picked){
      const cursor=mark.ownerSVGElement.querySelector('.cursor');
      cursor.setAttribute('cx',mark.getAttribute('cx'));
      cursor.setAttribute('visibility','visible');
    }
  }
  for(const line of by('rows').querySelectorAll('.line')){
    if(rows[Number(line.dataset.id)]===record)line.setAttribute('aria-current','true');
    else line.removeAttribute('aria-current');
  }
}

function drawList(){
  $('.transactions').classList.toggle('asks',mode==='asks');
  $('.transactions').classList.toggle('deals',mode==='deals');
  for(const k of ['deals','asks']){
    const tab=$('[data-action="'+k+'"]');
    tab.setAttribute('aria-pressed',mode===k);
    tab.innerHTML=(k==='deals'?'成交':'挂牌')+' <span>'+pool[k].length+'</span>';
    $('[data-action="metric"][data-mode="'+k+'"]').setAttribute('aria-pressed',mode===k);
  }
  const deal=mode==='deals';
  const sort=by('sort');
  for(const choice of [sort,by('period'),by('range')]){
    choice.parentElement.classList.toggle('changed',choice.selectedIndex!==0);
  }
  sort.options[0].textContent=deal?'最新成交':'在售最短';
  sort.parentElement.hidden=pool[mode].length<2;
  sort.options[3].textContent=overview?'面积从小到大':'面积最接近';
  rows=ordered(pool[mode],sort.value,overview?0:home.area);
  if(!rows.includes(selected))selected=null;
  if(selected&&rows.indexOf(selected)>=rowLimit())expanded=true;
  const count=rowLimit();
  const units=rows.map(r=>r.unit);
  by('bounds').hidden=rows.length<2||rows.length>3;
  by('bounds').innerHTML=rows.length>1?`<span>${deal?'成交':'挂牌'}单价区间</span>
    <span><b>${money(Math.min(...units))} – ${money(Math.max(...units))}</b> 元/㎡</span>`:'';
  const more=$('[data-action="more"]');
  more.textContent=expanded?'收起':'全部';
  more.setAttribute('aria-label',expanded?'收起明细':'查看全部 '+rows.length+' 套');
  more.setAttribute('aria-expanded',expanded);more.hidden=rows.length<=count;
  const empty=scope&&!pool.deals.length&&!pool.asks.length
    ?'暂无同商圈其他小区的同期样本':'所选范围暂无'+(deal?'成交':'挂牌')+'样本';
  const canWiden=!rows.length&&by('range').value==='near'&&
    comparables(home,homes,Number(by('period').value),false)[scope][mode].length>0;
  by('rows').innerHTML=rows.slice(0,expanded?undefined:count).map((r,i)=>showRow(r,i,deal)).join('')||
    `<div class="empty">${icon('home')}${empty}${canWiden?action('allAreas','查看全部面积','plain'):''}</div>`;
  highlight(selected);
}
function chooseMode(next){
  if(mode===next)return;
  picks[mode]={selected,expanded};
  mode=next;expanded=!!picks[mode]?.expanded;selected=picks[mode]?.selected||null;drawList();
}
function switchScope(i){
  if(scope===i)return;
  if(i===1&&!pools[1].deals.length&&!pools[1].asks.length){
    const wider=comparables(home,homes,12,false)[1];
    const possible=wider.deals.length||wider.asks.length;
    const reason=possible?'当前筛选范围内没有同地段样本。可放宽至全部面积和近 12 个月。':
      home.official?'官方示例只包含成铭大厦一个小区，无法计算同地段中位价。':
      '同地段对比需要至少两个小区的报告，且城市、城区、商圈和报告日期一致。';
    open('同地段对比',`<div class="scope-note">${icon('pin')}<strong>${esc([home.city,home.district,home.zone].filter(Boolean).join(' · '))}</strong></div>
      <p class="intro">${reason}</p>`+
      (possible?action('widenZone','查看同地段全部样本'):action('close','返回'+sameLabel(),'secondary')));
    return;
  }
  scope=i;drawMarket();
}
// Only the view marker enters session history. Property details stay in memory.
const detailMarker=()=>performance.timeOrigin+'-'+viewVersion;
let priceIndex=0,priceType='',returnTo;
function revealDetail(visible){
  document.body.classList.toggle('exploring',visible);
  const target=visible?$('.analysis'):$('.summary');
  if(!wide.matches&&!reduceMotion.matches){
    target.animate([{opacity:.55,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:180,easing:'ease-out'});
  }
  if(!wide.matches){
    window.scrollTo(0,0);
    (visible?$('.return-summary'):returnTo)?.focus({preventScroll:true});
  }
}
function showAnalysis(type){
  if(!home.report)return;
  chooseMode(type);
  if(wide.matches){
    const top=$('.analysis').getBoundingClientRect().top;
    if(top<0||top>innerHeight/2)$('.analysis').scrollIntoView({block:'start'});
    return;
  }
  returnTo=document.activeElement?.closest('.summary button')||$('[data-action=market][data-mode="'+type+'"]');
  const nav=window.history;
  nav.pushState({...nav.state,marketDetail:detailMarker()},'');
  revealDetail(true);
}
window.addEventListener('popstate',event=>{
  const next=!!home.report&&event.state?.marketDetail===detailMarker();
  if(next===document.body.classList.contains('exploring'))return;
  close({immediate:true});
  revealDetail(next);
});
function resetOverview(){
  document.body.classList.remove('exploring');
  priceIndex=0;priceType='';
}
function drawPrice(animate=false){
  // A building overview may reuse a specific home's report. Only its
  // comparable samples belong in this view, never its price or area.
  const building=overview&&home!==demo;
  const estimate=!building&&home.valuation;
  const reportValue=!building&&home.report&&(home.price||home.unit);
  const value=estimate||home;
  const type=estimate?'valuation':reportValue?'report':home.report?'market':'';
  if(type!==priceType){priceIndex=0;priceType=type}
  $('.estimate-result').hidden=!type;
  if(!type){
    txt('amount','');txt('priceSource','');txt('warningNote','');
    return;
  }
  const market=type==='market';
  const options=market?['成交','挂牌']:['总价','单价'];
  const values=market?[median(pool.deals),median(pool.asks)]:[value.price,value.unit];
  if(!values[priceIndex]&&values[1-priceIndex])priceIndex=1-priceIndex;
  const current=values[priceIndex],total=!market&&!priceIndex;
  const label=market?(scope?'同地段':sameLabel())+' · '+options[priceIndex]+'中位价':
    estimate?'壳e估 · '+estimate.level:'分析报告 · 参考估值';
  txt('priceSource',label);
  const amount=total&&current?current.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):money(current);
  txt('amount',amount);
  by('amount').className=amount.length>9?'small':amount.length>7?'compact':'';
  txt('measure',total?'万元':'元/㎡');
  const rail=$('.amount-switch');
  rail.setAttribute('aria-label',market?'中位价类别':'金额显示方式');
  rail.classList.toggle('second',!!priceIndex);
  for(const [i,b] of [...rail.children].entries()){
    b.textContent=options[i];
    b.disabled=!values[i];
    b.setAttribute('aria-pressed',i===priceIndex);
  }
  const note=estimate?.warnings?.join('，')||(market&&!current?'当前范围暂无样本，点下方行情可调整筛选。':'');
  txt('warningNote',note);by('warningNote').hidden=!note;
  if(animate&&!reduceMotion.matches){
    $('.price-hero').animate([{opacity:.25,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'});
  }
}
function drawStatus(h){
  const box=by('resultState');
  box.hidden=true;box.replaceChildren();
  if(h.report)return;
  const working=h.pending||reading.has(h.id);
  const state=reading.has(h.id)?'正在读取报告':h.reportState||'暂未取得报告';
  const pct=state.match(/(\d+)%/);
  const onlyEva=h.requested&&!h.requested.report;
  if(h.valuation){
    if(!working||onlyEva)return;
    box.hidden=false;
    box.innerHTML='<p>'+esc(state)+'</p><progress aria-label="报告进度" max="100" '+(pct?'value="'+pct[1]+'"':'')+'></progress>';
    return;
  }
  let title=working?'正在获取房价数据':overview?'暂无楼盘行情':'暂无可比房源数据';
  let note='房屋价值分析报告 · '+state;
  if(onlyEva){
    title=working?'正在获取壳e估':'暂未取得估值';
    note=working?'查询完成后会自动更新。':h.retryEva?'可核对楼盘名称和建筑面积后重新填写。':'点下方壳e估可查看返回详情。';
  }else if(!working&&h.ready){
    title='报告已生成';note='点下方分析报告可读取 PDF 原文。';
  }else if(!working&&state==='额度不足'){
    title='报告额度不足';
    if(overview)note='已保留楼盘名称，额度开通后可从记录中重新查询。';
    else if(h.evaState==='额度不足'){
      title='查询额度不足';note='本次未取得估值和报告，查询记录已保留。';
    }
  }else if(!working&&['暂不可生成','请核对房源参数'].includes(state)){
    title='报告暂不可生成';
    note=overview?'请核对楼盘名称、区县或期数。':'请核对楼盘名称、门牌和实际建筑面积。';
  }
  const retry=onlyEva?h.retryEva&&'retryEva':h.retryReport&&'retryReport';
  box.hidden=false;
  box.innerHTML=`<h3>${title}</h3><p>${esc(note)}</p>`+
    (working?`<progress aria-label="查询进度" max="100" ${pct?'value="'+pct[1]+'"':''}></progress>`:
      retry?action(retry,'重新填写','plain'):'');
}
function drawMarket(){
  const h=home;
  resetPlot();
  $('.analysis').hidden=by('marketLinks').hidden=!h.report;
  $('.workspace').classList.toggle('incomplete',!h.report);
  drawStatus(h);
  if(!h.report){
    by('distribution').replaceChildren();by('rows').replaceChildren();
    drawPrice();txt('attribution','');
    return;
  }
  const months=Number(by('period').value);
  const near=by('range').value==='near';
  pools=comparables(h,homes,months,near);
  pool=pools[scope];
  const deal=median(pool.deals),ask=median(pool.asks);
  drawPrice();
  txt('quickSold',pool.deals.length+' 套');txt('quickListed',pool.asks.length+' 套');
  txt('quickDeal',money(deal));txt('quickAsk',money(ask));
  txt('attribution',(scope?'同地段':sameLabel())+' · 近'+months+'个月成交 · '+(near?'面积 ±20%':'全部面积'));
  $('.switch button').textContent=sameLabel();
  for(const btn of $('.switch').children)btn.setAttribute('aria-pressed',Number(btn.dataset.id)===scope);
  $('.switch').classList.toggle('zone',!!scope);
  txt('sold',pool.deals.length+' 套');txt('listed',pool.asks.length+' 套');
  for(const [id,value] of [['soldPrice',deal],['listedPrice',ask]]){
    const price=money(value);
    txt(id,price);by(id).className=price.length>7?'extra':price.length>6?'long':'';
  }
  by('distribution').innerHTML=distribution(pool);
  const gap=spread(deal,ask);
  by('spread').innerHTML=gap?(gap.diff===0?'成交与挂牌中位价持平':
    `成交较挂牌${gap.diff>0?'高':'低'} <b>${money(Math.abs(gap.diff))}</b> 元/㎡ <strong>${gap.diff>0?'+':'−'}${gap.percent}%</strong>`):
    (scope&&!deal&&!ask?'同地段样本不足，查看对比口径':'样本不足，暂无可比价差');
  const other=pools[1-scope];
  by('other').innerHTML=`<strong>${scope?sameLabel():'同地段'}</strong>`+
    (other.deals.length||other.asks.length?
      `<span>成交 <b>${money(median(other.deals))}</b></span><span>挂牌 <b>${money(median(other.asks))}</b></span>`:
      '<span>暂无同期样本</span>')+icon('chevron');
  drawList();
}
function draw(){
  const h=home;
  txt('name',h.name);txt('area',overview&&h!==demo?'楼盘行情':money(h.area)+' ㎡');
  txt('analysisName',h.name);
  txt('sampleFlag',h.official?'官方示例':h.example?'模拟数据':'');
  by('sampleFlag').hidden=!h.example;
  by('range').parentElement.hidden=overview;by('allSizes').hidden=!overview;
  if(overview)by('range').value='all';
  $('.property').classList.toggle('long',h.name.length>8);
  txt('location',[h.city.replace(/市$/,''),h.district,h.zone].filter(Boolean).join(' · '));
  const checkName=overview&&h.community&&h.report&&!matchesFor([h],h.city,h.input.address).some(r=>r.resolved);
  by('lookupName').hidden=!checkName;
  if(checkName)txt('lookupName','查询名称为「'+h.input.address.slice(h.city.length)+'」，以下为贝壳匹配的「'+h.name+'」。');
  by('source').innerHTML=`<span>${h.official?'官方示例':h.example?'示例数据':h.report?'贝壳报告':'贝壳开放平台'}</span>${h.report?'':esc(h.date)}`;
  by('connect').hidden=!(online&&isOwner());
  $('[data-action=revise]').hidden=!h.input;
  drawMarket();
  const services=$('.services'),eva=services.querySelector('[data-action=valuation]');
  eva.hidden=!!(h.example||h.valuation||overview&&!h.community);
  $('[data-action="cases"]').hidden=!casesEnabled||overview||h.official;
  $('[data-action="months"]').hidden=!h.report;
  const first=h.report||h.requested?.report&&!h.valuation?services.querySelector('[data-action=report]'):eva;
  if(services.firstElementChild!==first)services.prepend(first);
  if(h.report){
    const count=monthlySales(h).reduce((n,r)=>n+r.count,0);
    txt('monthHint',count?'近一年 · '+count+' 套':'暂无样本');
  }
  txt('value',h.evaState||'补查壳e估');
  by('value').classList.toggle('link',!h.evaState);
  txt('report',h.report?h.date.replaceAll('-','.'):h.reportState||'补查分析报告');
  by('report').classList.toggle('link',!h.report&&!h.reportState);
  txt('caseAction',h.cases?'查看补查结果':h.caseBlocked?'查看状态':'补查成交案例');
}
function showMonths(){
  const h=home,months=monthlySales(h);
  open('楼盘月度成交',`<h3>${esc(h.name)}</h3><p class="intro">截至 ${h.date} 近一年 · 全部面积</p>`+
    (months.length?`<div class="months"><div><span>成交月份</span><span>样本</span><span>中位价（元/㎡）</span></div>`+
      months.map(r=>`<div><span>${r.month}</span><span>${r.count} 套</span><b>${money(r.unit)}</b></div>`).join('')+
      '</div><p class="intro">仅列出报告中有成交明细的月份。</p>':'<div class="empty">报告中暂无成交明细</div>')+
    action('close','返回行情','secondary'),'months');
}
function method(){
  const h=home,near=by('range').value==='near';
  open('单价对比口径',items([
    ['比较范围',scope?'同地段 · '+(h.zone||'同商圈'):sameLabel()+' · '+h.name],
    ['建筑面积',near?money(h.area*.8)+' – '+money(h.area*1.2)+' ㎡（±20%）':'全部面积'],
    ['成交时间','截至 '+h.date+' 近 '+by('period').value+' 个月'],
    ['挂牌时间',h.date+' 在售'],
    ['成交中位价',pool.deals.length?money(median(pool.deals))+' 元/㎡':'—'],
    ['挂牌中位价',pool.asks.length?money(median(pool.asks))+' 元/㎡':'—']
  ])+'<p class="intro">圆点代表房源单价，圆环标出中位数。沿价格线滑动可预览房源，点圆点可查看详情。</p><p class="intro">价差比例用成交中位价减去挂牌中位价，再除以挂牌中位价。两组样本可能来自不同房源。</p><p class="intro">同地段合并本小区和同城、同区、同商圈的其他小区，按小区去重，只比较同一报告日的样本。</p>'+action('close','返回行情','secondary'));
}
enableSheets(dialog,{back,pageDetail});
const resetPlot=enablePlot(by('distribution'),{
  row:(type,i)=>pool[type][i],highlight,restore:()=>highlight(selected),chooseMode,inspect
});
function inspect(r){
  selected=r;
  if(rows.indexOf(r)>=rowLimit()&&!expanded){expanded=true;drawList()}
  highlight(r);detail(r,mode==='deals');
}
function pageDetail(step){
  const current=rows.indexOf(selected);
  if(current<0||!rows[current+step])return;
  const before=panel.offsetHeight;
  inspect(rows[current+step]);
  resizeSheet(before);
  if(!reduceMotion.matches){
    content.querySelector('.detail-price').animate([
      {opacity:.45,transform:'translateX('+step*14+'px)'},{opacity:1,transform:'translateX(0)'}
    ],{duration:180,easing:'ease-out'});
  }
  const control=content.querySelector('[data-action="'+(step>0?'next':'previous')+'"]');
  (control?.disabled?content.querySelector('.pager button:enabled'):control)?.focus({preventScroll:true});
  return true;
}
dialog.addEventListener('keydown',e=>{
  if(dialog.dataset.page!=='detail'||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();pageDetail(e.key==='ArrowLeft'?-1:1);
  }
});
function detail(r,deal){
  const label=deal?'成交':'挂牌';
  const group=pool?.[deal?'deals':'asks'];
  let comparison='';
  if(group?.length>1&&group.includes(r)){
    const diff=r.unit-median(group);
    const ref=(scope?'同地段':sameLabel())+label+'中位价';
    comparison=diff?'比'+ref+(diff>0?'高 ':'低 ')+money(Math.abs(diff))+' 元/㎡':'与'+ref+'持平';
  }
  const index=rows.indexOf(r);
  const pager=index>=0&&rows.length>1?`<div class="pager">
    <button data-action="previous" ${index===0?'disabled':''}>${icon('chevron')}上一套</button>
    <span aria-live="polite">${index+1} / ${rows.length}</span>
    <button data-action="next" ${index===rows.length-1?'disabled':''}>下一套${icon('chevron')}</button>
  </div>`:'';
  const difference=deal?dealDifference(r):'';
  open(label+'详情',`<div class="detail-price sale-card ${deal?'deals':'asks'}"><h3>${esc(r.name)} · ${money(r.area)} ㎡</h3>
    <div class="big">${money(r.price)} <em>万元</em></div>
    ${difference?`<div class="negotiated">${icon('gap')}${difference}</div>`:''}
    ${comparison?'<p>'+comparison+'</p>':''}</div>`+items([
    [label+'单价',money(r.unit)+' 元/㎡'],[deal?'成交日期':'数据日期',deal?r.date:r.asof],['户型',r.frame],['楼层',r.floor],['朝向',r.face],
    ['成交前挂牌价',r.original?money(r.original)+' 万元':null],[deal?'成交周期':'在售时长',r.days!=null&&(home!==demo||!deal)?r.days+' 天':null],
    ['来源',home.official?'贝壳示例报告 · 第 '+r.page+' 页':home.example?'示例数据':r.source||'贝壳报告 · 第 '+r.page+' 页']
  ])+(r.source?action('back','返回成交案例','secondary'):pager||action('close','返回行情','secondary')),r.source?'caseDetail':'detail');
}
function input(name,label,placeholder='',keyboard='',required=false,full=false,symbol='',suffix='',values=draft){
  const clear=['address','area'].includes(name)?`<button type="button" class="erase" data-action="erase" aria-label="清空${label}">${icon('close')}</button>`:'';
  const hint=name==='city'||name==='area'?'next':name==='address'?'search':'done';
  return `<div class="field ${full?'full':''}"><label for="field-${name}">${label}</label>
    <span class="control">${symbol?icon(symbol):''}<input name="${name}" id="field-${name}" enterkeyhint="${hint}" value="${esc(values[name])}" placeholder="${esc(placeholder)}" maxlength="${full?120:24}" ${keyboard?'inputmode="'+keyboard+'"':''} ${required?'required':''}>${clear}${suffix?'<span>'+suffix+'</span>':''}</span></div>`;
}
const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
const enteredAddress=h=>h.input.address.slice(h.input.city.length);
function formValues(form){
  return {...Object.fromEntries(new FormData(form)),
    valuation:form.elements.valuation.checked,report:form.elements.report.checked};
}
function renderMatches(){
  const form=by('query');
  if(!showing()||!form||dialog.dataset.page!=='query')return;
  const values=formValues(form),products=selectedProducts(values);
  const any=products.valuation||products.report;
  const required=needsArea(values,products),blank=!values.area.trim();
  const area=form.elements.area;
  area.required=required;
  area.placeholder=required?'实际面积':'选填';
  let normalized;
  if(any&&values.address.trim()){
    try{normalized=normalizeLookup(values,products)}
    catch{/* Leave unfinished fields editable until submission. */}
  }
  const matches=matchesFor(homes,values.city,normalized?.address||values.address,true);
  const reports=matches.filter(({h})=>h.report||h.ready||h.community&&h.pending);
  const overviewOnly=products.report&&!required&&blank;
  const multiple=overviewOnly&&ambiguous(reports);
  let hit;
  if(overviewOnly)hit=reusable(reports,today());
  else if(normalized)hit=homes.find(h=>h.inputDate===today()&&sameLookup(normalized,h.input));
  const haveEva=!!hit?.valuation,haveReport=!!hit?.ready;
  const reuse=!!hit&&(!products.valuation||haveEva)&&(!products.report||haveReport);
  txt('evaCost',haveEva?'今日已查':'');
  txt('reportCost',haveReport?'今日已查':'');
  const button=form.querySelector('[type=submit]');
  if(!button.hasAttribute('aria-busy')){
    button.disabled=!any;
    txt('submitLabel',!any?'请选择查询项目':multiple?'补充区县':reuse?'查看今日记录':
      products.valuation&&products.report?'查询壳e估和分析报告':products.valuation?'查询壳e估':'查询分析报告');
  }
  const note=by('queryNote');
  note.classList.toggle('warn',!any||multiple);
  note.textContent=!any?'请至少勾选一个项目。':multiple?'同名楼盘分属不同区县，请补充区县。':
    reuse?'今日已有结果，直接查看不重复计费。':
    overviewOnly?'留空面积按 '+communityArea+' ㎡ 查询行情。同名楼盘可加区县、街道或门牌号。':
    required&&blank?products.valuation&&!products.report&&!needsArea(values,{valuation:false})?'只看楼盘行情可单选分析报告，面积留空。':'请填写实际建筑面积。':(haveEva&&products.valuation||haveReport&&products.report)?
    '今日已有的结果将复用，只查询缺少的项目。':'地址、面积或房屋信息有变化时，按新条件查询。';
  const menu=by('recentBuildings');
  menu.hidden=!matches.length;
  menu.innerHTML=matches.length?`<div class="recent-title">${values.address?'匹配的记录':'最近查询'}<small>点开查看，不重新申请</small></div>`+
    matches.slice(0,3).map(({h})=>`<button type="button" data-action="openBuilding" data-id="${esc(h.id)}">
      ${icon('history')}<strong>${esc(enteredAddress(h))}</strong><small>${esc(h.district||'')}${h.community?'':' '+money(h.input.area)+' ㎡'}</small>
      <time>${h.pending?'生成中':esc(h.inputDate)}</time>${icon('chevron')}</button>`).join(''):'';
}
function query(prefill=''){
  draft.city??='福州市';
  const auction=draft.kind==='法拍房报告评估';
  const products=typeof draft.valuation==='boolean'?selectedProducts(draft):defaultProducts;
  open(prefill==='revise'?'修改重查':'房价查询',`<form id="query" autocomplete="off" novalidate>
    <fieldset class="kinds" aria-label="房产类型">
      <label><input type="radio" name="kind" value="二手房报告评估" ${auction?'':'checked'}><span>${icon('home')}二手房</span></label>
      <label><input type="radio" name="kind" value="法拍房报告评估" ${auction?'checked':''}><span>${icon('auction')}法拍房</span></label>
    </fieldset>
    <div class="inputs">
      ${input('city','城市','输入城市','',true,false,'pin')}
      ${input('area','建筑面积','实际面积','decimal',true,false,'','㎡')}
      ${input('address','楼盘名称或详细地址','楼盘名，或区县、楼栋及房号','',true,true)}
    </div>
    <details><summary>楼栋、楼层及户型<small>选填</small>${icon('chevron')}</summary>
      <div class="inputs">
        ${input('building','楼栋','如 3 号楼')+input('unit','单元','如 1 单元')+input('floor','所在楼层','','numeric')+input('totalFloor','总楼层','','numeric')+input('room','房号')+input('rooms','居室数','','numeric')+input('halls','厅室数','','numeric')+input('toilets','卫生间数','','numeric')}
      </div>
    </details>
    <fieldset class="products">
      <legend>查询项目<small>可多选</small></legend>
      <label class="product"><input type="checkbox" name="valuation" ${products.valuation?'checked':''}>壳e估<small id="evaCost"></small></label>
      <label class="product"><input type="checkbox" name="report" ${products.report?'checked':''}>房屋价值分析报告<small id="reportCost"></small></label>
    </fieldset>
    <p id="queryNote" aria-live="polite"></p>
    <button class="primary" type="submit">${icon('search')}<span id="submitLabel"></span></button>
    <div id="recentBuildings" hidden></div>
  </form>`,'query');
  const form=by('query');
  if(prefill)form.dataset.prefill=prefill;
  const updateExtras=()=>{
    const n=[...form.querySelectorAll('details input')].filter(el=>el.value.trim()).length;
    const parts=['rooms','halls','toilets'].map((key,i)=>{
      const v=form.elements[key].value.trim();
      return v?v+['室','厅','卫'][i]:'';
    }).join('');
    form.querySelector('summary small').textContent=n?(parts||'已填 '+n+' 项'):'选填';
  };
  updateExtras();renderMatches();
  form.addEventListener('input',()=>{
    if(!prefill)draft=formValues(form);
    clearFieldError(form);
    txt('message','');updateExtras();renderMatches();
  });
}
function supplement(product){
  const input=overviewInput||home.input;
  if(!input)return;
  const previous=draft;
  const products=product==='revise'?(overview?{valuation:false,report:true}:home.requested):
    {valuation:product==='valuation',report:product==='report'};
  draft={...input,address:input.address.slice(input.city.length),...products};
  drill(()=>query(product));
  draft=previous;
}
function clearFieldError(form){
  const field=form.querySelector('[aria-invalid]');
  field?.removeAttribute('aria-invalid');
  field?.removeAttribute('aria-describedby');
  form.querySelector('.field-hint')?.remove();
}
function fieldError(form,e){
  const input=form.elements.namedItem(e.field);
  if(!(input instanceof HTMLInputElement))return false;
  clearFieldError(form);
  const extras=input.closest('details');
  if(extras)extras.open=true;
  const hint=document.createElement('small');
  hint.className='field-hint';hint.id='fieldHint';hint.role='alert';hint.textContent=e.message;
  input.closest('.field').append(hint);
  input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',hint.id);
  input.focus({preventScroll:true});requestAnimationFrame(alignForm);
  return true;
}
// A phone keyboard can shorten the visual viewport without resizing the page.
function alignForm(){
  if(!showing()||!['query','records'].includes(dialog.dataset.page))return;
  const viewport=window.visualViewport;
  const keyboard=viewport&&Math.abs(viewport.scale-1)<.01&&innerHeight-viewport.height>90&&innerWidth<620;
  const bottomInset=keyboard?Math.max(0,dialog.clientHeight-viewport.height-viewport.offsetTop):0;
  panel.style.bottom=keyboard?bottomInset+'px':'';
  panel.style.maxHeight=keyboard?Math.floor(viewport.height-Math.min(44,viewport.height*.1))+'px':'';
  const field=document.activeElement?.closest('#query .field');
  if(!field)return;
  const box=field.getBoundingClientRect();
  const top=$('.modal-header').getBoundingClientRect().bottom+8;
  const bottom=panel.getBoundingClientRect().bottom-12;
  if(box.bottom>bottom)panel.scrollTop+=box.bottom-bottom;
  else if(box.top<top)panel.scrollTop-=top-box.top;
}
dialog.addEventListener('focusin',e=>{
  if(e.target.matches('input'))resizeAnimation?.cancel();
  requestAnimationFrame(alignForm);
});
// On WebKit a canceled pointerdown can drop the entire touch click.
panel.addEventListener('mousedown',e=>{
  if(e.target.closest('.erase'))e.preventDefault();
});
panel.addEventListener('keydown',e=>{
  const input=e.target;
  if(e.key!=='Enter'||e.isComposing||e.keyCode===229||!input.matches('#query input'))return;
  if(input.enterKeyHint==='next'){
    e.preventDefault();
    const form=input.form;
    const next=input.name==='city'&&form.elements.area?form.elements.area:form.elements.address;
    next.focus({preventScroll:true});
  }else if(input.enterKeyHint==='done'){
    e.preventDefault();input.blur();
  }
});
panel.addEventListener('click',e=>{
  if(e.target.closest('button,input,label,a,select,summary'))return;
  const field=e.target.closest('.control')?.querySelector('input');
  if(field)field.focus({preventScroll:true});
  else if(document.activeElement?.matches('input'))
    document.activeElement.blur();
});
// WebKit can leave an open dialog at the previous viewport height when
// only the browser toolbar changes. Keep the entire page covered.
function fitSheet(){
  if(!dialog.open)return;
  if(dialog.clientHeight!==innerHeight)dialog.style.height=innerHeight+'px';
  alignForm();
}
window.addEventListener('resize',fitSheet);
window.visualViewport?.addEventListener('resize',fitSheet);
window.visualViewport?.addEventListener('scroll',()=>{
  if(panel.style.bottom)alignForm();
});
function example(kind='report'){
  const isReport=kind==='report';
  const h=isReport?reportExample:valuationExample;
  const option=(id,symbol,label)=>`<button type="button" data-action="pickExample" data-kind="${id}" aria-pressed="${kind===id}">${icon(symbol)}${label}</button>`;
  const field=(name,label,value,full=false)=>`<label class="field ${full?'full':''}"><span>${label}</span>
    <span class="control"><input readonly name="${name}" value="${esc(value)}">${name==='area'?'<span>㎡</span>':''}</span></label>`;
  // No form or submit button here: this mode cannot call any billable operation.
  open('官方示例',`<div id="example">
    <div class="kinds" role="group" aria-label="示例类型">
      ${option('report','report','价值报告')}${option('valuation','price','壳e估')}
    </div>
    <div class="inputs">
      ${field('city','城市',h.city)}${field('area','建筑面积',h.area)}
      ${field('address','详细地址',h.address,true)}
    </div>
    <div class="example-note" aria-live="polite">${icon(isReport?'report':'price')}
      <div><strong>${isReport?'2 套成交 · 5 套挂牌':'楼盘级估值 · 总价与单价'}</strong>
      <small>${isReport?'贝壳公开样本报告':'贝壳接口返回示例'} · 不消耗额度</small></div>
    </div>
    <button type="button" class="primary" data-action="preview" data-kind="${kind}">${icon('search')}${isReport?'查看示例行情':'查看示例估值'}</button>
    ${action('back',trail.length?'返回填写':'返回行情','plain')}
  </div>`,'example');
}
function exampleValuation(){
  const h=valuationExample,v=h.valuation;
  open('壳e估 · 官方示例',`<div class="detail-price deals"><h3>${h.name} · ${h.area} ㎡</h3>
    <div class="big">${v.price.toFixed(2)} <em>万元</em></div><p>参考单价 ${money(v.unit)} 元/㎡</p></div>`+
    items([['估值层级',v.level],['地址',h.address],['来源','贝壳开放平台 · 壳e估响应示例']])+
    `<a class="secondary" href="${h.url}" target="_blank" rel="noopener noreferrer">查看官方接口示例</a>`+
    action('back','返回示例','plain'),'exampleValue');
}
function settings(){
  if(online&&isOwner())open('分享',`<p class="intro">分享链接共用查询额度，各浏览器只能查看自己的记录。</p>`+
    action('share','复制分享链接')+action('revoke','停用分享链接','plain danger')+
    '<h3>个人入口</h3><p class="intro">个人链接有分享管理权限，请勿转发。</p>'+action('ownerLink','复制个人链接','secondary'));
}
function history(switching=false){
  const samples=[[reportExample,'sampleReport','官方示例 · 房产'],[demo,'demo','模拟数据 · 楼盘']];
  open(switching?'切换房源':'查询记录',`
    <div class="record-tools">
      <label class="control" hidden>${icon('search')}<input id="findHome" type="search" enterkeyhint="search" autocomplete="off" aria-label="搜索查询记录" placeholder="搜索地址或面积"></label>
      ${action('new','新查询')}
    </div>
    <p class="history-scope">${temporaryDevice?'当前浏览器无法保存身份，刷新后可能无法找回记录。':localOwner()?'本机查询记录 · 保留 30 天':'仅显示此浏览器的查询记录 · 保留 30 天'}</p>
    <div id="records" data-switching="${switching}"></div>
    <div class="record-examples"><h3>示例房源</h3>
      ${samples.map(([h,act,source])=>`<button data-action="${act}" ${h===home?'aria-current="true"':''}>
        <span class="symbol">${icon(h.official?'report':'home')}</span>
          <span><strong>${h.name}</strong><small>${h.city.slice(0,-1)} · ${source}${h===demo?'':' · '+h.area+' ㎡'}</small></span>
        ${h===home?'<small>当前</small>':icon('chevron')}
      </button>`).join('')}
    </div>`,'records');
  by('findHome').addEventListener('input',()=>{panel.scrollTop=0;renderRecords()});
  by('findHome').addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing)e.currentTarget.blur();
  });
  renderRecords();
}
function renderRecords(){
  if(!showing()||dialog.dataset.page!=='records')return;
  const field=by('findHome');
  field.parentElement.hidden=homes.length<4;
  const key=s=>String(s).normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const q=key(field.value);
  content.querySelector('.record-examples').hidden=!!q;
  const matches=homes.filter(h=>[h.name,h.city,h.input?.address,h.area,h.district,h.zone,h.inputDate].some(v=>v!=null&&key(v).includes(q)));
  const empty=historyLoading?'正在读取查询记录':q?'未找到匹配的房源':'暂无查询记录';
  by('records').hidden=by('records').dataset.switching==='true'&&!historyLoading&&!homes.length;
  by('records').innerHTML=matches.map(h=>{
    const status=h.report?'已生成':h.reportState||h.evaState||'未查询';
    const amount=h.community?null:h.valuation?.price||(h.report&&h.price);
    const label=h.valuation?(h.report?'壳e估 · 含报告':'壳e估'):'报告总价';
    return `<button class="line" data-action="select" data-id="${esc(h.id)}" ${h===home?'aria-current="true"':''}>
      <span><strong>${esc(h.name)}</strong>${h===home?'<em>当前</em>':''}
        ${enteredAddress(h)!==h.name?'<small>'+esc(enteredAddress(h))+'</small>':''}
        <small>${esc(h.city)} · ${h.community?'楼盘行情':money(h.input?.area??h.area)+' ㎡'} · <time>${esc(h.inputDate||h.date)}</time></small>
      </span>
      <span>${amount?`<b>${money(amount)} <em>万</em></b><small>${label}</small>`:`<small>${esc(status)}</small>`}</span>
    </button>`;
  }).join('')||`<div class="empty">${icon(q?'search':'history')}${empty}${q?action('clearSearch','清空搜索','plain'):''}</div>`;
}
function reportControls(h){
  const external='target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"';
  if(h.official)return `<a class="primary" href="${esc(h.pdfLink)}" ${external}>查看官方示例 PDF</a>`;
  if(h.file)return `<a class="primary" href="${esc(h.file)}" ${external}>查看 PDF 原文</a>`+
    `<a class="secondary" href="${esc(h.file)}" download="房屋价值分析报告-${esc(h.date)}.pdf">下载 PDF</a>`;
  if(!h.ready)return '';
  const busy=reading.has(h.id),resume=!!h.partial?.offset;
  const label=resume?'继续读取 PDF · '+h.readPct+'%':'读取 PDF';
  const button=busy?`<button class="primary" type="button" disabled aria-busy="true" data-action="loadPdf">${esc(h.readStatus)}</button>`:
    action('loadPdf',label);
  const meter=busy||resume?`<progress class="pdf-progress" aria-label="PDF 读取进度" max="100" value="${h.readPct??0}" ${h.readPct==null?'hidden':''}></progress>`:'';
  const hint=!busy&&h.readError?`<p class="intro">${esc(h.readError)}</p>`:'';
  const download=h.pdfLink?`<a class="secondary" href="${esc(h.pdfLink)}" ${external}>下载 PDF</a>`:'';
  return button+meter+hint+download;
}
function showReport(){
  const h=home;
  open(overview?'行情来源报告':'房屋价值分析报告',`<h3>${esc(h.name)}${overview?'':' · '+money(h.area)+' ㎡'}</h3>`+
    (h.report?'<p class="intro">以下为报告中的全部明细，未套用页面筛选条件。</p>':'')+
    items([[h.report?'报告日期':'查询日期',h.date],
      ...(overview?[['报告地址',h.report?h.address:null],['查询楼盘',h.community?h.input.address:null],
        ['申请方式',h.community?'参考面积 '+communityArea+' ㎡':!h.example?'复用房产报告':null]]:
        [['房屋总价值',h.price?money(h.price)+' 万元':null],['单位面积价值',h.unit?money(h.unit)+' 元/㎡':null]]),
      [overview?'同楼盘成交样本':'同小区成交样本',h.report?(h.deals.length?h.deals.length+' 套':'—'):null],['报告日挂牌样本',h.report?(h.asks.length?h.asks.length+' 套':'—'):null],['报告状态',h.report?'已生成':h.reportState],['返回码',h.reportCode],['服务追踪号',h.reportTrace],['来源',h.official?'贝壳开放平台 · 官方示例':h.example?'示例数据':'贝壳开放平台']])+
    (h.issues?.length?`<p class="intro">${esc(h.issues.join('，'))}</p>`:'')+
    reportControls(h)+
    (h.canCheck?action('refresh','查看进度','secondary'):'')+
    (h.retryReport?action('retryReport','重新填写查询','secondary'):'')+
    action('close','返回行情','plain'),'report');
}
function showCases(){
  if(home.official){example();return}
  if(home.example){open('成交案例库','<p class="intro">选择已查询房源，补查近 3 个月周边相似成交。</p>'+action('history','选择房源'));return}
  if(home.cases){
    const reason=home.omittedCases?'有 '+home.omittedCases+' 条记录字段不全或价格不符，未纳入。':'未返回匹配记录';
    open('成交案例库',home.cases.map((r,i)=>showRow(r,i,true,true)).join('')+
      (home.omittedCases||!home.cases.length?'<p class="intro">'+esc(reason)+'</p>':''));return;
  }
  if(home.caseBlocked){open('成交案例库',items([['查询状态',home.caseState]])+action('close','返回行情','plain'));return}
  open('补查成交案例',items([['地址',home.name],['建筑面积',home.area+' ㎡'],['范围','同小区或周边相似房源'],['成交时间','近 3 个月'],['成交案例库','1 次']])+action('confirmCases','查询成交案例'));
}
function showValuation(){
  const v=home.valuation;
  open('壳e估',`<h3>${esc(home.name)} · ${money(home.area)} ㎡</h3>`+
    (v?`<div class="big">${v.price.toFixed(2)} 万元</div>`+items([['参考单价',money(v.unit)+' 元/㎡'],['估值层级',v.level],['估值日期',home.inputDate||home.date],['来源',home.example?'示例数据':'贝壳开放平台'],['贝壳提示',v.warnings?.join('，')]]):items([['状态',home.evaState],['返回码',home.evaCode],['服务追踪号',home.evaTrace]]))+
    (home.retryEva?action('retryEva','重新填写查询','secondary'):'')+action('close','返回结果','secondary'),'valuation');
}

function updateRecord(data){
  let h=homes.find(x=>x.id===data.id);
  if(!h){h={...data.home,id:data.id,name:data.home.address.slice(data.home.city.length),date:data.date,asks:[],deals:[]};homes.unshift(h)}
  h.evaState=data.evaState;h.reportState=data.reportState;
  for(const k of ['reportCode','reportTrace','evaCode','evaTrace','retryReport','retryEva','caseBlocked','caseState','canCheck'])h[k]=data[k];
  h.input=data.home;h.inputDate=data.date;h.requested=data.requested;
  h.community=!!data.home.community;
  if(!h.community&&!h.report)h.area=data.home.area;
  if(data.valuation){
    try{h.valuation=parseValuation(data.valuation)}
    catch{h.evaState='估值结果待核对'}
  }
  if(data.cases){h.cases=unpackCases(data.cases);h.omittedCases=data.cases.length-h.cases.length}
  if(data.pdfLink)h.pdfLink=data.pdfLink;
  h.ready=data.ready;h.pending=data.pending;
  return h;
}
const reading=new Set();
function applySummary(h,report){
  if(!h.community&&Math.abs(report.area-h.input.area)>0.01)report.issues.push('报告面积与输入不同，请核对原文');
  Object.assign(h,report,{report:true});
  // Do not persist signed source URLs, partial bytes or Blob URLs.
  void saveSummary(h.id,report);
}
async function loadReport(h,original=false){
  if(!h.ready||h.file||(!original&&h.pdfLink)||reading.has(h.id))return;
  reading.add(h.id);
  h.readError='';
  h.readStatus=original?'正在读取 PDF':'正在读取行情';
  const visible=()=>home===h&&showing()&&dialog.dataset.page==='report';
  const progress=pct=>{
    h.readPct=pct;
    h.readStatus=pct===100?'正在校验原文':'正在读取 PDF · '+pct+'%';
    if(!visible())return;
    const button=content.querySelector('[data-action="loadPdf"]');
    if(button)button.textContent=h.readStatus;
    const meter=content.querySelector('.pdf-progress');
    if(meter){meter.hidden=false;meter.value=pct}
  };
  if(home===h&&!h.report)drawMarket();
  if(visible())showReport();
  try{
    let bytes;
    if(!original){
      try{
        const info=await reportInfo(rpc,h.id,false);
        if(info.link)h.pdfLink=info.link;
        if(info.summary){applySummary(h,info.summary);return}
        if(h.report)return;
        if(info.link&&info.summary===undefined){h.reportState='查看原文';return}
      }catch(e){
        if(e.message!=='未知操作')throw e;
        // A cached page may still be talking to the previous gateway.
        const legacy=await rpc('pdf',{id:h.id});
        if(legacy.link){h.pdfLink=legacy.link;h.reportState='查看原文';return}
        bytes=legacy.pdf;
      }
    }
    // The primary reader always uses the Mac, including after an interruption.
    if(!bytes){
      progress(h.partial?.offset?h.readPct:0);
      bytes=await readParts(rpc,h.id,h.partial??={},progress);
    }
    const {pages,file}=await readPdf(bytes,!h.report);
    if(!homes.includes(h)){URL.revokeObjectURL(file);return}
    h.file=file;
    if(!h.report){
      try{applySummary(h,parseReport(pages))}
      catch{h.reportState='查看原文';h.issues=['未能提取价格，请查看 PDF 原文']}
    }
  }catch(e){
    if(!h.report)h.reportState='报告已生成，点此读取';
    h.readError=h.partial?.offset?'传输中断，保留此页面可从中断处继续。':
      e.message==='链接已失效'?e.message:'暂时未能读取，可重试已有报告，无需重新查询。';
  }finally{
    reading.delete(h.id);
    if(!h.partial?.offset)delete h.readPct;
    if(home===h)draw();
    if(visible())showReport();
    renderMatches();
  }
}
async function refresh(h,first=false,checkReport=true){
  if(!h.id||h!==home)return;
  clearTimeout(pollTimer);
  if(!first)updateRecord(await rpc('record',{id:h.id,checkReport}));
  if(h!==home)return;
  draw();
  if(h.ready&&!h.report)await loadReport(h);
  if(home===h&&showing()&&dialog.dataset.page==='report')showReport();
  if(home===h&&showing()&&dialog.dataset.page==='valuation')showValuation();
  if(h.pending&&home===h)pollTimer=setTimeout(()=>refresh(h,false,checkReport).catch(errors),checkReport?4000:1200);
}
async function sync(){
  const version=viewVersion;
  online=true;historyLoading=true;draw();renderRecords();
  try{
    const list=await rpc('history');
    const prior=[];
    for(const r of [...list.records].reverse()){
      if(!homes.some(h=>h.id===r.id))prior.push(updateRecord(r));
    }
    await restoreSummaries(prior);
  }finally{
    historyLoading=false;renderRecords();renderMatches();
  }
  // A phone may already be typing while the history request is in flight.
  // Only refresh the underlying prices. Keep the active form and its values.
  const canResume=()=>version===viewVersion&&!window.history.state?.housingHome&&home===demo&&!document.body.classList.contains('exploring')&&
    !(dialog.dataset.page==='records'&&showing());
  if(!canResume())return;
  const latest=homes[0];
  if(!latest){
    if(!dialog.open&&!openedDirectly&&!window.history.state?.queryDismissed)query();
    return;
  }
  // Never reopen a failed result or silently substitute an older property.
  // If the PDF isn't cached, verify it can supply a report before leaving home.
  if(latest.ready&&!latest.report)await loadReport(latest);
  if(!canResume()||(!latest.report&&!latest.valuation&&!latest.pending))return;
  resetOverview();home=latest;overview=!!latest.community;
  by('range').value=overview?'all':'near';
  await refresh(home,true);
}
function abandon(){
  clearTimeout(pollTimer);
  homes.forEach(h=>{if(h.file)URL.revokeObjectURL(h.file)});
  homes.length=0;draft={};selected=null;online=false;view(demo);
}
document.addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.target;
  if(!showing()||form!==by('query')||dialog.dataset.page!=='query')return;
  const b=form.querySelector('button[type=submit]');
  if(b.disabled)return;
  const values=formValues(form),products=selectedProducts(values);
  const unchanged=()=>JSON.stringify(values)===JSON.stringify(formValues(form));
  b.disabled=true;
  b.setAttribute('aria-busy','true');
  txt('message','');txt('submitLabel','正在提交查询');
  try{
    if(!form.dataset.prefill)draft=values;
    const h=normalizeLookup(values,products);
    if(h.community||!authorized())await opening;
    if(!showing()||!content.contains(form)||!unchanged())return;
    if(!authorized())throw Error('请从专属链接或分享链接打开查询');
    if(h.community){
      const matches=matchesFor(homes,h.city,h.address);
      if(ambiguous(matches)){
        fieldError(form,{field:'address',message:'请在楼盘名前加区县'});return;
      }
      const found=reusable(matches,today());
      if(found){
        draft={city:h.city};
        view(found,true,true,h);
        await refresh(found,true);
        return;
      }
    }
    const job=await rpc('lookup',{home:h,products});
    const row=updateRecord(job);
    online=true;
    if(!showing()||!content.contains(form)||!unchanged()){
      if(!showing())notice('已提交，可在查询记录中查看');
      else if(content.contains(form))txt('message','上一笔已提交，可在查询记录中查看。');
      if(dialog.dataset.page==='records')renderRecords();
      return;
    }
    draft={city:h.city};
    view(row,true,!!h.community);
    await refresh(row,true,products.report);
  }catch(e){
    if(showing()&&!content.contains(form))notice(e.message);
    else if(!showing()||!e.field||!fieldError(form,e))errors(e);
  }finally{
    b.removeAttribute('aria-busy');
    renderMatches();
  }
});
document.addEventListener('click',async e=>{
  const btn=e.target.closest('button[data-action]');if(!btn)return;
  if(btn.disabled||dialog.hasAttribute('data-closing'))return;
  const act=btn.dataset.action==='priceInfo'?priceType:btn.dataset.action,index=Number(btn.dataset.id);
  const lock=['confirmCases','share','ownerLink','revokeNow','reconnect','refresh','loadPdf','newGuest'].includes(act);
  try{
    if(lock){btn.disabled=true;btn.setAttribute('aria-busy','true')}
    switch(act){
      case 'home':{
        const pending=home.pending;
        view(demo,true);
        if(pending)notice('可在查询记录中查看进度');
        break;
      }
      case 'close':close();break;
      case 'back':back();break;
      case 'erase':{
        const input=btn.closest('.control').querySelector('input');
        input.value='';input.focus({preventScroll:true});
        input.dispatchEvent(new Event('input',{bubbles:true}));
        break;
      }
      case 'example':drill(()=>example());break;
      case 'months':showMonths();break;
      case 'amount':
        if(index!==priceIndex){priceIndex=index;drawPrice(true)}
        break;
      case 'market':showAnalysis(btn.dataset.mode||(priceIndex?'asks':'deals'));break;
      case 'summary':window.history.back();break;
      case 'pickExample':{
        if(btn.getAttribute('aria-pressed')==='true')break;
        example(btn.dataset.kind);
        content.querySelector('[aria-pressed=true]').focus({preventScroll:true});
        break;
      }
      case 'preview':
        if(btn.dataset.kind==='valuation')drill(exampleValuation);
        else view(reportExample,true);
        break;
      case 'previous':pageDetail(-1);break;
      case 'next':pageDetail(1);break;
      case 'scope':switchScope(index);break;
      case 'other':switchScope(1-scope);break;
      case 'widenZone':close();by('range').value='all';by('period').value='12';scope=1;resetFilter();break;
      case 'method':method();break;
      case 'deals':case 'asks':chooseMode(act);break;
      case 'metric':chooseMode(btn.dataset.mode);break;
      case 'allAreas':by('range').value='all';resetFilter();break;
      case 'more':
        expanded=!expanded;
        if(!expanded&&rows.indexOf(selected)>=rowLimit())selected=null;
        drawList();break;
      case 'detail':inspect(rows[index]);break;
      case 'caseRow':drill(()=>detail(home.cases[index],true));break;
      case 'cases':if(casesEnabled)showCases();break;
      case 'confirmCases':{
        if(!casesEnabled)break;
        const h=home;const r=await rpc('cases',{id:h.id});
        h.cases=unpackCases(r.cases);h.omittedCases=r.cases.length-h.cases.length;
        draw();if(h===home&&showing()&&content.contains(btn))showCases();break;
      }
      case 'demo':view(demo);break;
      case 'report':{
        const h=home;
        if(h.requested&&!h.requested.report){supplement('report');break}
        showReport();
        // A cached summary has no signed URL. Fetch the optional download
        // link separately so it never blocks the Mac reader.
        if(h.report&&h.ready&&!h.file&&!h.pdfLink&&!reading.has(h.id)){
          const info=await reportInfo(rpc,h.id,true).catch(()=>null);
          if(info?.link&&!h.file){
            h.pdfLink=info.link;
            if(home===h&&showing()&&dialog.dataset.page==='report')showReport();
          }
        }
        break;
      }
      case 'valuation':
        if(home.requested&&!home.requested.valuation)supplement('valuation');
        else home.official?showReport():showValuation();
        break;
      case 'retryEva':supplement('valuation');break;
      case 'retryReport':supplement('report');break;
      case 'revise':supplement('revise');break;
      case 'new':drill(query);break;
      case 'openBuilding':{
        const target=homes.find(h=>h.id===btn.dataset.id);
        if(!target){errors(Error('记录已更新，请重新选择'));break}
        view(target,true);await refresh(target,true);break;
      }
      case 'search':drill(()=>history(true));break;
      case 'clearSearch':by('findHome').value='';panel.scrollTop=0;renderRecords();by('findHome').focus();break;
      case 'history':drill(()=>history(false));break;
      case 'sampleReport':view(reportExample);break;
      case 'select':{
        const target=homes.find(h=>h.id===btn.dataset.id);
        if(!target){errors(Error('记录已更新，请重新选择'));break}
        view(target);await refresh(target);break;
      }
      case 'refresh':await refresh(home);break;
      case 'loadPdf':{
        await loadReport(home,true);
        break;
      }
      case 'settings':settings();break;
      case 'reconnect':await rpc('status');close();await sync();break;
      case 'disconnect':await disconnect();abandon();break;
      case 'ownerLink':{
        const {code}=await rpc('ownerLink');
        await copyAccess(btn,directEntry+code,'个人链接');break;
      }
      case 'share':{
        const {code}=await rpc('newGuest');
        await copyAccess(btn,directEntry+code,'分享链接');break;
      }
      case 'revoke':drill(()=>open('停用分享链接','<p class="intro">这条链接将在所有设备上失效，各设备通过分享链接产生的记录将清除。个人记录会保留。</p>'+action('revokeNow','确认停用')+action('back','取消','plain')));break;
      case 'revokeNow':await rpc('revoke');selected=null;if(content.contains(btn))close();notice('已停用分享授权');break;
    }
  }catch(e){
    if(!lock||showing()&&content.contains(btn))errors(e);
    else notice(e.message);
  }finally{if(lock){btn.disabled=false;btn.removeAttribute('aria-busy')}}
});
function resetFilter(){drawMarket()}
for(const id of ['range','period'])by(id).onchange=resetFilter;
by('sort').onchange=drawList;
wide.addEventListener('change',()=>{if(home.report)drawList()});
by('rows').addEventListener('pointerover',event=>{
  if(!matchMedia('(hover:hover)').matches)return;
  const line=event.target.closest('.line');
  if(line&&event.pointerType==='mouse')highlight(rows[Number(line.dataset.id)]);
});
by('rows').addEventListener('pointerleave',()=>highlight(selected));
// Opening another link while already on this page is a fragment navigation.
window.addEventListener('hashchange',()=>{
  if(new URLSearchParams(location.hash.slice(1)).has('access'))location.reload();
});
draw();
const openedDirectly=location.hash.startsWith('#access=')||
  (location.pathname.endsWith('/query.html')&&!window.history.state?.housingHome&&!window.history.state?.queryDismissed);
if(openedDirectly)query();
opening=init().then(()=>authorized()&&sync()).catch(e=>{
  draw();
  if(authorized()&&!openedDirectly&&!window.history.state?.housingHome&&!window.history.state?.queryDismissed&&!dialog.open&&!e.message.includes('链接已失效'))query();
  errors(e);
});
