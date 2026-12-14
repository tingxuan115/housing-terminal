// Some product examples give totals in yuan and others in ten thousands.
// Cross-check against area × unit price before displaying the total.
export function unpackCases(raw){
  if(!Array.isArray(raw))throw Error('未返回有效的成交记录');
  return raw.flatMap(c=>{
    const area=Number(c.buildSize),unit=Number(c.unitPrice),total=Number(c.transPrice);
    const date=String(c.transDate||'').slice(0,10);
    if(!(area>0&&unit>0&&total>0)||!Number.isFinite(Date.parse(date)))return [];
    const ratio=total/(area*unit);
    const factor=Math.abs(ratio-1)<.025?10000:Math.abs(ratio*10000-1)<.025?1:null;
    if(!factor)return [];
    return [{date,area,unit,price:total/factor,original:+c.listingPrice>0?+c.listingPrice/factor:null,
      name:c.resblockName||'小区未提供',floor:c.buildingHeight,face:c.face,source:'贝壳成交案例库'}];
  });
}
