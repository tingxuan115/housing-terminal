// Product examples show yuan, the technical table says ten-thousands of yuan.
// Check each field on its own; a price that cannot be reconciled stays out.
function number(value){
  const s=String(value??'').trim().replaceAll(',','');
  return /^\d+(\.\d+)?$/.test(s)&&Number.isFinite(+s)&&+s>0?+s:null;
}
function normalizeTotal(value,expected){
  if(!value||!expected)return null;
  for(const factor of [1,10000]){
    const price=value/factor;
    if(Math.abs(price*10000-expected)<=Math.max(1,expected*.025))return price;
  }
  return null;
}
export function unpackCases(raw){
  if(!Array.isArray(raw))throw Error('未返回有效的成交记录');
  return raw.flatMap(c=>{
    if(!c||typeof c!=='object')return [];
    const area=number(c.buildSize),unit=number(c.unitPrice),total=number(c.transPrice);
    const date=String(c.transDate||'').trim().slice(0,10);
    const t=Date.parse(date+'T00:00:00Z');
    if(!area||!unit||!total||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date)return [];
    const price=normalizeTotal(total,area*unit);
    if(!price)return [];
    const listing=number(c.listingPrice),listingUnit=number(c.unitListingPrice);
    // When the historic asking unit price is absent, only use an unambiguous
    // order of magnitude relative to the verified transaction.
    let original=listingUnit?normalizeTotal(listing,area*listingUnit):null;
    if(!listingUnit&&listing){
      const plausible=[listing,listing/10000].filter(x=>x>=price/10&&x<=price*10);
      if(plausible.length===1)original=plausible[0];
    }
    return [{date,area,unit,price,original,days:/^\d+$/.test(String(c.listDays))?Number(c.listDays):null,
      name:c.resblockName||'小区未提供',floor:c.buildingHeight,face:c.face,frame:c.frame,source:'贝壳成交案例库'}];
  }).sort((a,b)=>b.date.localeCompare(a.date));
}
