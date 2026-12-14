import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sample} from '../docs/sample.js';
import {normalizeHome,requestPlan,parseValuation,comparables,parseReport,median} from '../docs/domain.js';
import {unpackCases} from '../docs/cases.js';

test('price sources and filters remain distinct',()=>{
  const h=sample();
  const [same,local]=comparables(h,[],3,true);
  assert.deepEqual([median(same.deals),median(same.asks),local.deals.length],[13241,14625,5]);
  assert.equal(comparables(h,[],6,false)[0].deals.length,5);
});
test('the same room can still return a building level estimate',()=>{
  assert.equal(parseValuation({data:{avgPriceDim:'resblock',avgPrice:15000,priceForHouse:1800000}}).level,'楼盘级');
  assert.throws(()=>parseValuation({code:-2001}));
});
test('normalize totals against unit price and area',()=>{
  const house={buildSize:100,unitPrice:30000,transDate:'2025-01-01'};
  assert.deepEqual(unpackCases([300,3000000,3000].map(transPrice=>({...house,transPrice}))).map(r=>r.price),[300,300]);
});
test('real report text variants keep asking and historic listing prices separate',()=>{
  const h=parseReport(['价值分析示例小区建筑面积90m²单位面积价值10000元/m²房屋总价值90万元报告日期2026-02-03',
    '小区在售房源在售时⻓:8天挂牌总价105万挂牌单价11667元/m²建筑面积90m²',
    '小区一年内成交情况2026-01-22成交成交价90万成交单价10000元/m²挂牌价99万建筑面积90m²']);
  assert.deepEqual([h.asks[0].price,h.deals[0].original,h.deals[0].price],[105,99,90]);
  assert.equal(comparables(h,[],3,true)[1].asks.length,0);
});
test('distinct calls reference the correct report identifier',()=>{
  const h=normalizeHome({city:'福州',address:'示例小区',kind:'二手房报告评估',area:'60.72'});
  const {report,valuation}=requestPlan(h,'test');
  assert.equal(report.apply.standDetailedAddress,'福州市示例小区');
  assert.equal(report.apply.identifier,report.get.identifier);
  assert.notEqual(valuation.identifier,report.get.identifier);
  assert.throws(()=>normalizeHome({...h,area:0}));
});
test('product example in yuan, table in ten-thousands, and mixed fields agree',()=>{
  const row={buildSize:73.04,unitPrice:'46892.12',unitListingPrice:'47782.03',transDate:'2020-06-15 00:48:41',listDays:'0'};
  for(const transPrice of ['3,425,000.00',342.5])for(const listingPrice of ['3490000',349]){
    const [r]=unpackCases([{...row,transPrice,listingPrice}]);
    assert.deepEqual([r.price,r.original,r.date,r.days],[342.5,349,'2020-06-15',0]);
  }
  const bad={...row,transPrice:342.5,listingPrice:34.9};
  assert.equal(unpackCases([bad])[0].original,null);
  assert.deepEqual(unpackCases([{...bad,transDate:'2025-02-29'},null,{...bad,buildSize:0},{...bad,transPrice:'-'}]),[]);
});
test('estimate warnings, missing levels and refusal are not mistaken for a house estimate',()=>{
  const result=parseValuation({avgPrice:'22000',priceForHouse:'2200000',avgPriceDim:'bizcircle',warningAlert:[{message:'地址待核对'},'估值偏差']});
  assert.deepEqual(result,{unit:22000,price:220,level:'商圈级',warnings:['地址待核对','估值偏差']});
  assert.equal(parseValuation({avgPrice:30000,priceForHouse:1500000}).level,'层级未提供');
  for(const x of [null,true,0,Infinity,'-'])assert.throws(()=>parseValuation({priceForHouse:x,avgPrice:1000}));
  assert.throws(()=>parseValuation({code:'-2001'}),/额度不足/);
});
test('normalize mobile input once and validate optional integer fields',()=>{
  const h={city:'福州',address:'福建省 福州市 仓山区 示例小区',kind:'法拍房报告评估',area:'８８．５０',rooms:'２',halls:'0'};
  const q=normalizeHome(h);
  assert.deepEqual(normalizeHome(q),q);
  assert.deepEqual(normalizeHome({...h,address:'福州仓山区示例小区'}),q);
  const p=requestPlan(q,'fixture');
  assert.equal(p.report.apply.assessType,'FORECLOSED_REPORT_ASSESS');
  assert.equal(p.valuation.assessType,'AUTO_TO_ARTIFICIAL_ASSESS');
  assert.equal(p.optionalCases.standDetailedAddress,'福州市仓山区示例小区');
  assert.equal(p.optionalCases.standRoomCnt,'2');
  assert.equal(p.optionalCases.standParlorCnt,'0');
  assert.ok(!('standHouse' in p.valuation));
  for(const invalid of [{floor:'0'},{floor:-1},{floor:11,totalFloor:10},{area:12.345},{rooms:'2.5'},
    {address:'厦门市思明区示例小区'},{address:''},{city:''},{city:{}},{address:'福州市'}])assert.throws(()=>normalizeHome({...h,...invalid}));
});
test('same district and zone must have another distinct, real, same-day community',()=>{
  const a={name:'甲',report:true,city:'福州市',district:'仓山区',zone:'示例',date:'2026-05-31',area:100,
    deals:[{area:120,date:'2026-02-28',unit:10000},{area:100,date:'2026-02-27',unit:9000}],asks:[{area:80,unit:30000}]};
  const b={...a,name:'乙'};
  const wrong=[a,{...b,example:true},{...b,district:'其他区'},{...b,city:'厦门市'},{...b,zone:'其他商圈'},{...b,date:'2026-05-30'}];
  assert.equal(comparables(a,wrong,3,true)[1].deals.length,0);
  const [same,zone]=comparables(a,[...wrong,b,b],3,true);
  assert.deepEqual([same.deals.length,same.asks.length,zone.deals.length,zone.asks.length],[1,1,2,2]);
});
test('invalid dates and conflicting PDF prices stay outside comparison results',()=>{
  const r=parseReport(['价值分析示例小区建筑面积90m²单位面积价值10000元/m²房屋总价值900万元报告日期2026-02-03',
    '小区一年内成交情况2026-02-04成交成交价90万成交单价10000元/m²建筑面积90m²',
    '小区在售房源在售时长:3天挂牌总价99万挂牌单价10000元/m²建筑面积90m²']);
  assert.equal(r.price,null);assert.equal(r.issues.length,3);
  assert.deepEqual([r.deals,r.asks],[[],[]]);
  assert.throws(()=>parseReport(['价值分析示例小区建筑面积90m²房屋总价值90万元报告日期2026-02-31']));
});
