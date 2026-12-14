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
