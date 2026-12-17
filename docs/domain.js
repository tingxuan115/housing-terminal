export const levels={house:'房屋级',resblock:'楼盘级',bizcircle:'商圈级',district:'城区级',city:'城市级'};
function invalid(field,message){
  throw Object.assign(Error(message),{field});
}
function validateHome(h){
    if(!['法拍房报告评估','二手房报告评估'].includes(h.kind))throw Error('请选择报告类型');
    if(!/^.{1,20}市$/u.test(h.city)||/\s/.test(h.city))invalid('city','请输入标准城市名，如福州市');
    if(!/^\d+(\.\d{1,2})?$/.test(h.area)||!(+h.area>0&&+h.area<1e8))invalid('area','请输入正数，最多两位小数');
    if(!h.address || h.address===h.city || !h.address.startsWith(h.city))invalid('address','请核对城市和详细地址');
    for(const [key,v] of Object.entries(h)){
      if(typeof v==='string'&&/[\x00-\x1F\u200B-\u200D\uFEFF]/.test(v))invalid(key,'请去掉隐藏字符');
    }
    for(const k of ['rooms','halls','toilets','floor','totalFloor']){
      if(h[k]!==''&&h[k]!=null&&!/^\d{1,3}$/.test(h[k]))invalid(k,'层数和户型请填写整数');
    }
    for(const key of ['floor','totalFloor'])if(h[key]&&+h[key]===0)invalid(key,'楼层应大于零');
    if(h.totalFloor&&+h.floor>+h.totalFloor)invalid('floor','所在楼层超过总楼层');
}
export function normalizeHome(raw){
  const fields=['kind','city','area','address','rooms','building','unit','floor','totalFloor','room','halls','toilets'];
  const h=Object.fromEntries(fields.map(k=>{
    const v=raw?.[k]??'';
    if(!['string','number'].includes(typeof v)||String(v).length>160)throw Error('请核对输入字段');
    return [k,String(v).normalize('NFKC').trim()];
  }));
  if(!h.city)invalid('city','请填写城市');
  if(!h.city.endsWith('市'))h.city+='市';
  if(!h.area)invalid('area','请填写建筑面积');
  if(!h.address)invalid('address','请填写详细地址');
  h.address=h.address.replace(/\s+/g,'').replace(/^.{2,6}?省(?=.{2,8}?市)/,'');
  const short=h.city.slice(0,-1);
  if(short&&h.address.startsWith(short)&&/^[^市区县]{1,6}[区县]/u.test(h.address.slice(short.length)))
    h.address=h.city+h.address.slice(short.length);
  const city=h.address.match(/^([^区县路街镇村巷市]{2,8}?市)(?=[^市区县]{1,8}?[区县])/u)?.[1];
  if(city&&city!==h.city&&!h.address.startsWith(h.city))invalid('address','请核对城市和地址');
  if(!h.address.startsWith(h.city))h.address=h.city+h.address;
  validateHome(h); h.area=Number(h.area);
  return h;
}
// The reference area belongs to the report request, not to a real property.
export const communityArea=100;
const details=['rooms','building','unit','floor','totalFloor','room','halls','toilets'];
export function needsArea(raw,products){
  return products.valuation||raw.kind==='法拍房报告评估'||details.some(k=>String(raw[k]??'').trim());
}
// A missing area is only meaningful for a name-only second-hand report.
// Never insert a reference area into a valuation or a specific property.
export function normalizeLookup(raw,products){
  if(typeof products?.valuation!=='boolean'||typeof products?.report!=='boolean'||
    (!products.valuation&&!products.report))throw Error('请至少勾选一个查询项目');
  if(!['二手房报告评估','法拍房报告评估'].includes(raw?.kind??'二手房报告评估'))throw Error('请选择报告类型');
  if(!String(raw?.area??'').trim()&&!needsArea(raw??{},products))return normalizeCommunity(raw);
  return normalizeHome({kind:'二手房报告评估',...raw});
}
// Only identical effective inputs may reuse a billable result. A reference
// report and a bare 100 m² second-hand request produce the same inputs.
export function sameLookup(a,b){
  if(a.city!==b.city||a.address!==b.address)return false;
  const kind=h=>h.community?'二手房报告评估':h.kind;
  const area=h=>h.community?communityArea:Number(h.area);
  return kind(a)===kind(b)&&area(a)===area(b)&&details.every(k=>String(a[k]??'')===String(b[k]??''));
}
export function normalizeCommunity(raw){
  if(!String(raw?.address??'').trim())invalid('address','请填写楼盘名称');
  const {city,address}=normalizeHome({city:raw?.city,address:raw?.address,
    kind:'二手房报告评估',area:communityArea});
  const name=address.slice(city.length);
  if(name.length<2||!/[^0-9\s\p{P}\p{S}]/u.test(name))invalid('address','请填写楼盘名称');
  return {city,address,community:true};
}
export function communityReport(raw,identifier){
  const {city,address}=normalizeCommunity(raw);
  return requestPlan({city,address,kind:'二手房报告评估',area:communityArea},identifier).report;
}
// Data contracts only. The public client never holds a token or calls a billing endpoint.
export function requestPlan(h,identifier){
  validateHome(h);
  if(!identifier)throw Error('缺少业务编号');
  const base={standCity:h.city,standDetailedAddress:h.address,standPriceAssessBuildArea:+h.area};
  const optional={standBuilding:h.building,standUnit:h.unit,standOnFloor:h.floor,standTotalFloor:h.totalFloor,standHouse:h.room,standRoomCnt:h.rooms,standParlorCnt:h.halls,standToiletCnt:h.toilets};
  const attrs=Object.fromEntries(Object.entries(optional).filter(([,x])=>x!==''&&x!=null));
  const report={...base,...attrs,identifier,assessType:h.kind==='法拍房报告评估'?'FORECLOSED_REPORT_ASSESS':'SECOND_HAND_REPORT_ASSESS'};
  return {
    valuation:{...base,...attrs,assessType:'AUTO_TO_ARTIFICIAL_ASSESS',identifier:identifier+'-E'},
    report:{prejudge:report,apply:report,progress:{identifier},get:{identifier}},
    optionalCases:{...base,...attrs,timePeriod:'LAST_THREE_MONTH'}
  };
}
export function parseValuation(input){
  if(input?.code!=null&&String(input.code)!=='0')throw Error(String(input.code)==='-2001'?'壳e估额度不足':'壳e估未返回成功结果');
  const v=input?.data??input;
  const asNumber=x=>typeof x==='number'||typeof x==='string'?Number(x):NaN;
  const price=asNumber(v?.priceForHouse),unit=asNumber(v?.avgPrice);
  if(!(price>0&&unit>0&&Number.isFinite(price+unit)))throw Error('未找到有效的估价总价和单价');
  const level=Object.hasOwn(levels,v.avgPriceDim)?levels[v.avgPriceDim]:'层级未提供';
  const warnings=[v.warningAlert].flat().map(w=>typeof w==='string'?w:w?.message||w?.msg||w?.warnMsg||
    (w?'贝壳返回风险提示，请核对地址和估值':'' )).filter(Boolean).map(x=>String(x).slice(0,200));
  return {price:price/10000,unit,level,warnings};
}
const numeric=String.raw`:?(\d+(?:\.\d+)?)`;
const field=(s,key,u)=>{
  const value=Number(s.match(new RegExp(key+numeric+u))?.[1]);
  return Number.isFinite(value)?value:null;
};
function validDay(s){
  const timestamp=Date.parse(s+'T00:00:00Z');
  return Number.isFinite(timestamp)&&new Date(timestamp).toISOString().slice(0,10)===s;
}
const clean=s=>s.normalize('NFKC').replace(/\s+/g,'').replace(/[,，](?=\d{3}(?:[^\d]|$))/g,'').replaceAll('⻄','西').replaceAll('⻔','门').replaceAll('⻉','贝').replaceAll('⻓','长');
export function parseReport(pageTexts){
  const pages=pageTexts.map(clean);
  const data=pages.find(t=>t.includes('房屋总价值')&&t.includes('报告日期'))||'';
  const base=pages.find(t=>t.includes('楼盘名称')&&t.includes('所属城区'))||'';
  const name=base.match(/楼盘名称(.{1,80}?)所属城区/)?.[1]||data.match(/价值分析(.{1,80}?)建筑面积/)?.[1];
  const date=data.match(/报告日期:?(\d{4}-\d\d-\d\d)/)?.[1];
  const area=field(data,'建筑面积','m2');
  if(!name||!area||!date||!validDay(date))throw Error('无法读取楼盘、日期或面积');
  const info={name,date,area,price:field(data,'房屋总价值','万'),unit:field(data,'单位面积价值','元/m2'),
    district:base.match(/所属城区(.{1,30}?)所属商圈/)?.[1]||'',zone:base.match(/所属商圈(.{1,40}?)楼栋总数/)?.[1]||'',
    address:base.match(/地理位置(.{1,120}?)楼盘名称/)?.[1]||'',deals:[],asks:[],issues:[]};
  if(info.price&&info.unit&&Math.abs(info.price*10000-info.unit*area)>Math.max(10000,info.price*100)){
    info.price=null;info.unit=null;info.issues.push('报告总价与单价不符，请核对原文');
  }
  const sections=new Set();
  pages.forEach((text,i)=>{
    for(const deal of [true,false]){
      const section=deal?'小区一年内成交情况':'小区在售房源';
      if(!text.includes(section))continue;
      sections.add(section);
      const body=text.split(section)[1].split('分析对象所在小区供需情况')[0];
      const starts=[...body.matchAll(deal?/(\d{4}-\d\d-\d\d)成交(?=成交价)/g:/在售时长:?(\d+)天(?=挂牌总价)/g)];
      if(!starts.length)info.issues.push('第 '+(i+1)+' 页请核对原文');
      starts.forEach((start,j)=>{
        const block=body.slice(start.index,starts[j+1]?.index);
        const price=field(block,deal?'成交价':'挂牌总价','万'),unit=field(block,deal?'成交单价':'挂牌单价','元/m2');
        const size=field(block,'建筑面积','m2');
        if(!(price&&unit&&size)||(deal&&(!validDay(start[1])||start[1]>date))||Math.abs(price*10000-size*unit)>Math.max(10000,price*100)){
          info.issues.push(`第 ${i+1} 页第 ${j+1} 套待核对`);return;
        }
        const row={price,unit,area:size,name,page:i+1,asof:date};
        if(deal)info.deals.push({...row,date:start[1],original:field(block,'挂牌价','万'),days:field(block,'成交周期','天')});
        else info.asks.push({...row,days:+start[1]});
      });
    }
  });
  if(!sections.has('小区在售房源'))info.issues.push('未识别在售房源页，请核对原文');
  if(!sections.has('小区一年内成交情况'))info.issues.push('未识别成交明细页，请核对原文');
  return info;
}
export function median(rows){
  const ns=rows.map(r=>r.unit).sort((a,b)=>a-b),n=ns.length;
  return n?Math.round((ns[Math.floor((n-1)/2)]+ns[Math.floor(n/2)])/2):null;
}
export function comparables(home,homes,months,similar){
  const date=new Date(home.date+'T00:00:00Z'),day=date.getUTCDate();
  date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()-months);
  const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
  date.setUTCDate(Math.min(day,last));
  const cutoff=date.toISOString().slice(0,10);
  const areaMatch=r=>!similar||Math.abs(r.area-home.area)<=home.area*0.2+1e-8;
  function select(pool){
    const deals=pool.flatMap(h=>h.deals).filter(r=>areaMatch(r)&&r.date>=cutoff&&r.date<=home.date).sort((a,b)=>b.date.localeCompare(a.date));
    const asks=pool.flatMap(h=>h.asks).filter(areaMatch).sort((a,b)=>a.days-b.days);
    return {deals,asks};
  }
  const pool=[home];
  if(home.example)pool.push(...home.nearby);
  // One snapshot per community. Avoid mixing different cities, report dates or example data.
  else if(home.report&&home.city&&home.district&&home.zone){
    const seen=new Set([home.name]);
    for(const h of homes){
      if(!h.report||h.example||h.city!==home.city||h.district!==home.district||h.zone!==home.zone||h.date!==home.date||seen.has(h.name))continue;
      seen.add(h.name);pool.push(h);
    }
  }
  return [select([home]),select(pool.length>1?pool:[])];
}
