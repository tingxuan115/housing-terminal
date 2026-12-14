export function sample(){
  const date='2026-12-14',name='书香名邸';
  function row(area,price,days,floor,face,n=name){
    return {area,price,unit:Math.round(price*10000/area),date:new Date(Date.parse(date)-days*86400000).toISOString().slice(0,10),days,floor,face,name:n,asof:date};
  }
  return {name,date,city:'福州市',district:'长乐区',zone:'漳港街道',area:60.72,example:true,report:true,
    valuation:{price:81.6,unit:13439,level:'楼盘级'},price:82.2,unit:13538,
    deals:[row(60.72,80.4,8,'中楼层','南'),row(62.13,84.6,18,'高楼层','南北'),row(58.9,75.5,57,'低楼层','东南'),row(61.4,79.2,138,'低楼层','南'),row(95.4,122.8,155,'中楼层','南北')],
    asks:[row(60.72,88.8,3,'高楼层','南北'),row(61.8,94.5,12,'中楼层','南'),row(59.35,84,28,'中楼层','东南'),row(95.9,149.2,31,'低楼层','南')],
    nearby:[{deals:[row(62.4,76.5,12,'高楼层','东南','海风里'),row(63.8,79.8,33,'低楼层','南','望云庭'),row(59.3,72.2,116,'中楼层','南','海风里')],asks:[row(60.2,83.8,5,'低楼层','东南','海风里'),row(59.4,78.8,14,'高楼层','南','望云庭')]}]};
}
