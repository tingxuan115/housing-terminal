import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCommunity,communityReport,normalizeHome} from '../docs/domain.js';
import {matchesFor,reusable,monthlySales,ambiguous} from '../src/community.js';
import {reportExample} from '../src/examples.js';
const input={city:'福州',address:'中庚城'};
const date='2026-12-14';
const property={id:'one',city:'福州市',name:'中庚城',district:'仓山',input:normalizeCommunity(input),inputDate:date,report:true};
test('building request never saves a simulated property or requires a floor or area',()=>{
  const b=normalizeCommunity(input);
  assert.deepEqual(b,{community:true,city:'福州市',address:'福州市中庚城'});
  assert.deepEqual(normalizeCommunity(b),b);
  assert.throws(()=>normalizeHome(input),{field:'area'});
  assert.throws(()=>normalizeCommunity({...input,address:' '}),{field:'address'});
  assert.throws(()=>normalizeCommunity({...input,address:'12'}),{field:'address'});
  assert.throws(()=>normalizeCommunity({...input,address:'厦门市思明区中庚城'}));
  const p=communityReport(b,'sample');
  assert.equal(p.prejudge.standPriceAssessBuildArea,100);
  assert.equal(p.apply.assessType,'SECOND_HAND_REPORT_ASSESS');
  assert.equal(p.apply.standDetailedAddress,'福州市中庚城');
});
test('suggestions use the right city, exclude examples and require an exact name to reuse',()=>{
  const homes=[property,{...property,city:'厦门市'},{...property,example:true},{...property,report:false}];
  const partial=matchesFor(homes,'福州','中庚');
  assert.equal(partial.length,1);assert.equal(reusable(partial,date),undefined);
  for(const term of ['中 庚城','福州市中庚城']){
    const m=matchesFor(homes,'福州市',term);
    assert.equal(reusable(m,date),property);
    assert.equal(reusable(m,'2026-12-15'),undefined);
  }
  const another={...property,district:'鼓楼',input:normalizeCommunity({...input,address:'鼓楼区中庚城'})};
  const shared=matchesFor([property,another],'福州','中庚城');
  assert.equal(ambiguous(shared),true);
  assert.equal(reusable(shared,date),undefined);
  assert.equal(reusable(matchesFor([property,another],'福州','鼓楼区中庚城'),date),another);
});
test('an inferred district or building phase cannot absorb a more specific address',()=>{
  for(const query of ['仓山区中庚城','仓山中庚城','仓山区金山路1号中庚城','中庚城一期']){
    const rows=matchesFor([property],'福州',query);
    assert.equal(ambiguous(rows),false);
    assert.equal(reusable(rows,date),undefined);
  }
  const resolved={...property,name:'中庚城一期'};
  assert.equal(reusable(matchesFor([resolved],'福州','中庚城一期'),date),undefined);
  assert.equal(reusable(matchesFor([resolved],'福州','中庚城'),date),resolved);
  const precise={...property,input:normalizeCommunity({...input,address:'仓山区金山路1号中庚城'})};
  const rows=matchesFor([precise,property],'福州','中庚城');
  assert.equal(reusable(rows,date),property);
  assert.equal(reusable(matchesFor([precise],'福州','中庚城'),date),precise);
  assert.equal(reusable(matchesFor([precise],'福州','仓山区金山路1号中庚城'),date),precise);
  assert.equal(reusable(matchesFor([precise],'福州','仓山区金山路2号中庚城'),date),undefined);
});
test('monthly building medians cover all report sizes and do not interpolate gaps',()=>{
  assert.deepEqual(monthlySales(reportExample),[
    {month:'2025-05',count:1,unit:55310},{month:'2025-03',count:1,unit:51047}
  ]);
  const r=monthlySales({...reportExample,deals:[...reportExample.deals,{date:'2025-05-02',unit:53000,area:60}]});
  assert.equal(r[0].unit,54155);assert.equal(r[0].count,2);
});
