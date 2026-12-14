import {parseValuation} from '../docs/domain.js';

// The two public exhibits are from different properties and different products.
// Deliberately never construct a query payload or combine their prices.
const name='成铭大厦',date='2025-05-19';
const listing=(area,price,unit,days)=>({name,area,price,unit,days,asof:date,page:12});
const sale=(sold,price,unit,original,days)=>({
  name,date:sold,area:172.39,price,unit,original,days,asof:date,page:13
});

export const reportExample={
  official:true,example:true,report:true,name,date,city:'北京市',district:'西城',zone:'官园',
  address:'西城区西直门南大街2号成铭大厦',area:170,unit:57898,price:984.27,
  pdfLink:'https://s1.ljcdn.com/ke-open-platform/static/media/fbDemo.12b73e2e.pdf',
  nearby:[],
  deals:[sale('2025-05-06',953,55310,1050,11),sale('2025-03-17',880,51047,920,1)],
  asks:[listing(209.73,1350,64368,51),listing(225.61,1260,55848,186),listing(172.39,965,55977,350),
    listing(174.49,930,53298,634),listing(180.97,1060,58573,687)]
};

export const valuationExample={
  name:'龙乡小区东区',city:'北京市',address:'昌平区回龙观镇龙乡小区东区14号楼1单元601',
  area:66.3,url:'https://open.ke.com/service/eva/',
  valuation:parseValuation({avgPrice:47082.88,priceForHouse:3121595.22,avgPriceDim:'resblock'})
};
