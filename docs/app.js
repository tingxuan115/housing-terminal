import {comparables,median,normalizeHome,parseReport,parseValuation} from './domain.js';
import {init,rpc,disconnect,isOwner,authorized,readPdf} from './connection.js';
import {unpackCases} from './cases.js';
import {sample} from './sample.js';
const $=s=>document.querySelector(s), by=id=>document.getElementById(id);
const txt=(id,s)=>by(id).textContent=s;
const money=x=>x==null?'—':Number(x).toLocaleString('zh-CN',{maximumFractionDigits:2});
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const action=(act,label,style='primary')=>`<button class="${style}" type="button" data-action="${act}">${esc(label)}</button>`;
const items=arr=>'<dl>'+arr.filter(([,v])=>v!=null&&v!=='').map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>';
const dialog=by('sheet'),content=by('content');
const demo=sample(),homes=[];
const directEntry='https://tingxuan115.github.io/housing-terminal/query.html#access=';
let home=demo,scope=0,mode='deals',expanded=false,rows=[],online=false,toastTimer,draft={},pollTimer,selected=null;
function notice(s){clearTimeout(toastTimer);txt('status',s);by('status').hidden=false;toastTimer=setTimeout(()=>by('status').hidden=true,4300)}
function open(title,body,tag=''){
  txt('heading',title);txt('message','');dialog.dataset.page=tag;content.innerHTML=body;
  if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
function close(){dialog.close()}
function errors(e){if(dialog.open)txt('message',e.message);else notice(e.message)}
async function copyAccess(btn,value,label){
  try{await navigator.clipboard.writeText(value);btn.textContent='已复制'+label}
  catch{
    open(label,'<p class="intro">长按复制</p><input aria-label="授权" type="text" readonly>'+action('close','关闭','secondary'));
    const field=content.querySelector('input');field.value=value;field.select();
  }
}
function view(h){
  home=h;mode='deals';expanded=false;scope=0;by('period').value='3';by('range').value='near';close();draw();
}
function showRow(r,i,deal){
  const line=[r.area+' ㎡',scope||r.source?r.name:r.floor,r.face].filter(Boolean).join(' · ');
  const info=deal?r.date+' 成交':'在售 '+r.days+' 天';
  return `<button data-action="detail" data-id="${i}" class="line"><span>${esc(line)}<small>${esc(info)}</small></span><span><b>${money(r.price)} 万</b><small>${money(r.unit)} 元/㎡</small></span></button>`;
}
function draw(){
  const h=home,months=Number(by('period').value);
  txt('city',h.city.replace(/市$/,''));txt('name',h.name);txt('area',h.area+' ㎡');
  txt('location',[h.district,h.zone].filter(Boolean).join(' · ')||h.city);
  txt('source',(h.example?'示例数据':(h.report?'贝壳报告':'查询日期'))+' · '+h.date);
  by('connect').hidden=!(online&&isOwner());
  txt('sold','近'+months+'个月成交');txt('listed',h.example?'当前挂牌':'报告日挂牌');
  const pools=comparables(h,homes,months,by('range').value==='near');
  const grid=pools.map((p,i)=>{
    const cell=rs=>`<b>${money(median(rs))}${rs.length?'<small>'+rs.length+'套</small>':''}</b>`;
    return `<button class="cols" data-action="scope" data-id="${i}" aria-pressed="${scope===i}"><span>${i?'同地段':'同小区'}</span>${cell(p.deals)}${cell(p.asks)}</button>`;
  });
  by('grid').innerHTML=grid.join('');
  const p=pools[scope],a=median(p.asks),b=median(p.deals);
  const caption=scope?'同地段':'同小区';
  const gap=a!=null&&b!=null?caption+'挂牌较成交 '+(a>=b?'+':'−')+money(Math.abs(a-b))+' 元/㎡':scope?'同商圈、同报告日样本':'单价单位　元/㎡';
  txt('spread',gap);
  for(const k of ['deals','asks']){
    const tab=$('[data-action="'+k+'"]');tab.setAttribute('aria-pressed',mode===k);
    tab.textContent=(k==='deals'?'成交':'挂牌')+(p[k].length?' '+p[k].length:'');
  }
  rows=p[mode];const more=$('[data-action="more"]');more.textContent=expanded?'收起':'全部';more.hidden=rows.length<=2;
  const empty=scope?'暂无同商圈其他小区的同期样本':h.report?'所选范围未收录样本':h.reportState;
  by('rows').innerHTML=rows.slice(0,expanded?undefined:2).map((r,i)=>showRow(r,i,mode==='deals')).join('')||`<div class="empty">${esc(empty)}</div>`;
  txt('level',h.valuation?.level||'');
  txt('value',h.valuation?h.valuation.price.toFixed(2)+' 万元':h.evaState||'待查询');
  txt('report',h.report?'查看摘要':h.reportState||'待查询');
  txt('attribution',h.example?'福州示例 · 模拟数据':h.report?'来源　贝壳房屋价值分析报告　'+h.date:'贝壳开放平台');
  $('[data-action="cases"]').textContent=h.cases?'查看补查结果':'补查成交案例';
}
function detail(r,deal){
  const label=deal?'成交':'挂牌';
  open(label+'详情',`<h3>${esc(r.name)} · ${money(r.area)} ㎡</h3><div class="big">${money(r.price)} 万元</div>`+items([
    [label+'单价',money(r.unit)+' 元/㎡'],[deal?'成交日期':'数据日期',deal?r.date:r.asof],['楼层',r.floor],['朝向',r.face],
    ['成交前挂牌价',r.original?money(r.original)+' 万元':null],[deal?'成交周期':'在售时长',r.days!=null&&(!home.example||!deal)?r.days+' 天':null],
    ['来源',home.example?'示例数据':r.source||'贝壳报告 · 第 '+r.page+' 页']
  ])+action('close','返回行情','secondary'));
}
const input=(name,label,placeholder='',keyboard='',required=false,full=false)=>`<label class="${full?'full':''}">${label}<input name="${name}" value="${esc(draft[name])}" placeholder="${esc(placeholder)}" maxlength="${full?120:24}" ${keyboard?'inputmode="'+keyboard+'"':''} ${required?'required':''}></label>`;
function query(){
  draft.city??='福州市';
  open('查询房源',`<form id="query" autocomplete="off"><div class="inputs">
  ${input('city','城市','福州市','',true)}${input('area','建筑面积（㎡）','输入面积','decimal',true)}
  ${input('address','详细地址','区县、小区、楼栋及房号','',true,true)}
  <label>报告类型<select name="kind"><option>二手房报告评估</option><option ${draft.kind==='法拍房报告评估'?'selected':''}>法拍房报告评估</option></select></label>
  ${input('rooms','居室数','选填','numeric')}</div>
  <details><summary>楼栋、楼层及户型</summary><div class="inputs">
  ${input('building','楼栋','如 3 号楼')+input('unit','单元','如 1 单元')+input('floor','所在楼层','','numeric')+input('totalFloor','总楼层','','numeric')+input('room','房号')+input('halls','厅室数','','numeric')+input('toilets','卫生间数','','numeric')}
  </div></details>
  <div class="charge"><span>壳e估</span><small>1 次</small></div>
  <div class="charge"><span>房屋价值分析报告</span><small>1 份</small></div>
  <button class="primary" type="submit">查价并生成报告</button></form>`,'query');
}
function settings(){
  if(online&&isOwner())open('分享',action('share','复制分享链接')+action('ownerLink','复制我的专属链接','secondary')+action('revoke','停用分享链接','plain danger'));
}
function history(){
  open('查询记录',homes.map((h,i)=>`<button class="line" data-action="select" data-id="${i}"><span>${esc(h.name)} · ${money(h.area)} ㎡<small>${esc(h.city)}　${h.date}</small></span><small>${esc(h.report?'已生成':h.reportState)}</small></button>`).join('')+
    (!homes.length?'<div class="empty">暂无查询记录</div>':'')+action('new','查询房源')+action('demo','福州示例','plain'));
}
function showReport(){
  const h=home;
  open('房屋价值分析报告',`<h3>${esc(h.name)} · ${money(h.area)} ㎡</h3>`+
    items([['报告日期',h.date],['房屋总价值',h.price?money(h.price)+' 万元':null],['单位面积价值',h.unit?money(h.unit)+' 元/㎡':null],['同小区成交',h.report?h.deals.length+' 套':null],['报告日挂牌',h.report?h.asks.length+' 套':null],['报告状态',h.report?'已生成':h.reportState],['来源',h.example?'示例数据':'贝壳开放平台']])+
    (h.issues?.length?`<p class="intro">${esc(h.issues.join('，'))}</p>`:'')+
    (h.file?`<a class="primary" href="${esc(h.file)}" target="_blank" rel="noopener">查看 PDF 原文</a>`:'')+
    (h.pdfLink?`<a class="primary" href="${esc(h.pdfLink)}" target="_blank" rel="noopener noreferrer">查看贝壳报告</a>`:'')+
    (!h.example&&!h.report?action('refresh','查看进度','secondary'):'')+action('close','返回行情','plain'));
}
function showCases(){
  if(home.example){open('成交案例库','<p class="intro">选择已查询房源，补查近 3 个月周边相似成交。</p>'+action('history','选择房源'));return}
  if(home.cases){
    open('成交案例库',home.cases.length?home.cases.map((r,i)=>showRow(r,i,true).replace('data-action="detail"','data-action="caseRow"')).join(''):'<p class="empty">未返回可核对的成交记录</p>');return;
  }
  open('补查成交案例',items([['地址',home.name],['建筑面积',home.area+' ㎡'],['范围','同小区或周边相似房源'],['成交时间','近 3 个月'],['成交案例库','1 次']])+action('confirmCases','查询成交案例'));
}

function updateRecord(data){
  let h=homes.find(x=>x.id===data.id);
  if(!h){h={...data.home,id:data.id,name:data.home.address.slice(data.home.city.length),date:data.date,asks:[],deals:[]};homes.unshift(h)}
  h.evaState=data.evaState;h.reportState=data.reportState;
  if(data.valuation)h.valuation=parseValuation(data.valuation);
  if(data.cases)h.cases=unpackCases(data.cases);
  if(data.pdfLink)h.pdfLink=data.pdfLink;
  h.ready=data.ready;h.pending=data.pending;
  return h;
}
const reading=new Set();
async function loadReport(h){
  if(!h.ready||h.file||reading.has(h.id))return;
  reading.add(h.id);
  try{
    const data=await rpc('pdf',{id:h.id});
    if(data.link){h.pdfLink=data.link;h.reportState='查看原文';return}
    const {pages,file}=await readPdf(data.pdf);h.file=file;
    try{const report=parseReport(pages);Object.assign(h,report,{file,report:true})}
    catch{h.reportState='查看原文'}
  }finally{reading.delete(h.id);if(home===h)draw()}
}
async function refresh(h,first=false){
  clearTimeout(pollTimer);
  if(!h.id)return;
  if(!first)updateRecord(await rpc('record',{id:h.id}));
  if(home===h)draw();
  if(h.ready)await loadReport(h);
  if(h.pending&&home===h)pollTimer=setTimeout(()=>refresh(h).catch(errors),4000);
}
async function sync(){
  online=true;draw();
  const list=await rpc('history');
  for(const r of [...list.records].reverse())updateRecord(r);
  // A phone may already be typing while the history request is in flight.
  // Only refresh the underlying prices. Keep the active form and its values.
  if(home.id)return;
  if(homes.length){home=homes[0];draw();await refresh(home,true)}
  else if(!dialog.open&&!location.pathname.endsWith('/query.html'))query();
}
function abandon(){
  clearTimeout(pollTimer);
  homes.forEach(h=>{if(h.file)URL.revokeObjectURL(h.file)});
  homes.length=0;draft={};selected=null;online=false;view(demo);
}
document.addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.target,b=form.querySelector('button[type=submit],.primary');
  if(b.disabled)return;
  const formValues=Object.fromEntries(new FormData(form));
  b.disabled=true;
  try{
    draft=formValues;
    const h=normalizeHome(draft);
    if(!authorized()){txt('message','请从专属链接或分享链接打开查询');return}
    const job=await rpc('query',{home:h});
    const row=updateRecord(job);
    online=true;view(row);draft={city:h.city};
    await refresh(row,true);
  }catch(e){errors(e)}finally{b.disabled=false}
});
document.addEventListener('click',async e=>{
  const btn=e.target.closest('button[data-action]');if(!btn)return;
  const act=btn.dataset.action,index=Number(btn.dataset.id);
  try{
    if(['confirmCases','share','revokeNow','reconnect','refresh','newGuest'].includes(act))btn.disabled=true;
    switch(act){
      case 'close':close();break;
      case 'scope':scope=index;expanded=false;draw();break;
      case 'deals':case 'asks':mode=act;expanded=false;draw();break;
      case 'more':expanded=!expanded;draw();break;
      case 'detail':detail(rows[index],mode==='deals');break;
      case 'caseRow':detail(home.cases[index],true);break;
      case 'cases':showCases();break;
      case 'confirmCases':{
        const h=home;const r=await rpc('cases',{id:h.id});
        h.cases=unpackCases(r.cases);draw();if(h===home)showCases();break;
      }
      case 'demo':view(demo);break;
      case 'report':showReport();break;
      case 'valuation':{
        const v=home.valuation;
        open('壳e估',`<h3>${esc(home.name)} · ${money(home.area)} ㎡</h3>`+
        (v?`<div class="big">${v.price.toFixed(2)} 万元</div>`+items([['参考单价',money(v.unit)+' 元/㎡'],['估值层级',v.level],['数据日期',home.date],['来源',home.example?'示例数据':'贝壳壳e估']]):items([['状态',home.evaState]]))+action('close','返回行情','secondary'));break;
      }
      case 'new':case 'search':query();break;
      case 'history':history();break;
      case 'select':view(homes[index]);await refresh(home);break;
      case 'refresh':await refresh(home);showReport();break;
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
      case 'revoke':open('停用分享链接','<p class="intro">所有使用这条链接的设备将停止访问，共享查询记录将清除。</p>'+action('revokeNow','确认停用')+action('close','取消','plain'));break;
      case 'revokeNow':await rpc('revoke');selected=null;close();notice('已停用分享授权');break;
    }
  }catch(e){errors(e)}finally{btn.disabled=false}
});
for(const id of ['range','period'])by(id).onchange=()=>{expanded=false;draw()};
// Opening another link while already on this page is a fragment navigation.
window.addEventListener('hashchange',()=>{
  if(new URLSearchParams(location.hash.slice(1)).has('access'))location.reload();
});
draw();
if(location.pathname.endsWith('/query.html')||location.hash.startsWith('#access='))query();
init().then(()=>authorized()&&sync()).catch(e=>{
  draw();
  if(authorized()&&!dialog.open&&!e.message.includes('链接已失效'))query();
  errors(e);
});
