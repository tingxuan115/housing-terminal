import {test} from 'node:test';
import assert from 'node:assert/strict';
import {distribution,ordered,scaleFor,spread,dealDifference} from '../src/market.js';
import {comparables,median,normalizeHome} from '../docs/domain.js';
import {sample} from '../docs/sample.js';

test('transaction discount only uses the same property’s recorded asking total',()=>{
  assert.equal(dealDifference({price:953,original:1050}),'成交较挂牌低 97 万元（9.2%）');
  assert.equal(dealDifference({price:120,original:120}),'与成交前挂牌价持平');
  assert.equal(dealDifference({price:121,original:120}),'成交较挂牌高 1 万元（0.8%）');
  assert.equal(dealDifference({price:119.99,original:120}),'成交较挂牌低 100 元（不足 0.1%）');
  assert.equal(dealDifference({price:953}),'');
  assert.equal(dealDifference({price:953,original:0}),'');
});

test('invalid input identifies the field to focus, including the collapsed section',()=>{
  const input={city:'北京',address:'测试小区',area:'88.5',kind:'二手房报告评估'};
  for(const [field,value] of Object.entries({city:'',address:'',area:'0',rooms:'3.5',floor:'13',totalFloor:'0'})){
    assert.throws(()=>normalizeHome({...input,totalFloor:'12',[field]:value}),{field});
  }
});

test('the gap is measured from the listing median, including the percentage',()=>{
  const [same,zone]=comparables(sample(),[],3,true);
  assert.deepEqual(spread(median(same.deals),median(same.asks)),{diff:-1384,percent:'9.5'});
  assert.deepEqual(spread(median(zone.deals),median(zone.asks)),{diff:-1335,percent:'9.4'});
  assert.deepEqual(spread(11100,10000),{diff:1100,percent:'11.0'});
  assert.deepEqual(spread(9944,9944),{diff:0,percent:'0.0'});
  assert.equal(spread(null,10000),null);
  assert.equal(spread(10000,null),null);
});

test('the common scale contains all data and stays usable for a single price',()=>{
  for(const units of [[1],[13241],[16000,16000],[8001,8002],[126932,183245],[13988,19430,78052]]){
    const {ticks,x}=scaleFor(units);
    assert.ok(ticks.length>=2);
    assert.ok(units.every(v=>x(v)>0&&x(v)<100));
    assert.ok(ticks.every((v,i)=>!i||v>ticks[i-1]));
  }
});

test('the chart preserves the observation count and never invents missing samples',()=>{
  assert.equal(distribution({deals:[],asks:[]}), '');
  const chart=distribution({deals:[{unit:13171},{unit:13171}],asks:[]});
  assert.equal(chart.match(/class="point"/g).length,2);
  assert.equal(chart.match(/class="middle"/g).length,1);
  assert.doesNotMatch(chart,/NaN|undefined|Infinity/);
});

test('ordering the list keeps original sample identity and chart positions',()=>{
  const r=[{unit:13000,price:104,area:80},{unit:12300,price:123,area:100},{unit:12200,price:120,area:98.36}];
  assert.equal(ordered(r,'area',99.8)[0],r[1]);
  assert.equal(ordered(r,'unit',100)[0],r[2]);
  assert.equal(ordered(r,'price',100)[0],r[0]);
  assert.deepEqual(ordered(r,'recent',100).map(x=>x.area),[80,100,98.36]);
});
