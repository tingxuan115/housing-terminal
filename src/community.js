import {comparables,median} from '../docs/domain.js';

const key=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
const cityKey=s=>key(s).replace(/市$/,'');
const areaKey=s=>key(s).replace(/[区县]$/,'');
const shortName=(address,city)=>{
  const name=key(address).replace(/^.{2,6}?省(?=.{2,8}?市)/,'');
  const prefix=cityKey(city)+'市';
  return name.startsWith(prefix)?name.slice(prefix.length):name;
};

// Only use the authenticated history. Names from samples and failed searches
// must never turn into real results, nor may a substring trigger a lookup.
export function matchesFor(homes,city,query,includeValuations=false){
  const q=shortName(query,city);
  const rows=[];
  for(const h of homes){
    if(h.example||cityKey(h.city)!==cityKey(city)||!(h.report||h.ready||h.community&&h.pending||includeValuations&&h.valuation))continue;
    const name=key(h.name),district=areaKey(h.district);
    const aliases=[name];
    if(district)aliases.push(key(h.district)+name,/[区县]$/.test(h.district)?district+name:district+'区'+name);
    const original=shortName(h.input?.address,h.city);
    if(!name||!original.includes(q)&&!aliases.some(s=>s.includes(q)))continue;
    // A district inferred by the provider helps with suggestions, but is
    // never evidence that the user previously queried that precise address.
    const sameAddress=!!q&&q===original;
    const bareName=q===name&&(!original||original.includes(name));
    rows.push({h,sameAddress,bareName,resolved:!!q&&aliases.includes(q)});
  }
  return rows.sort((a,b)=>Number(b.sameAddress)-Number(a.sameAddress)||
    Number(b.bareName)-Number(a.bareName)||b.h.inputDate.localeCompare(a.h.inputDate));
}
export function ambiguous(rows){
  return new Set(rows.filter(r=>r.bareName).map(r=>areaKey(r.h.district)).filter(Boolean)).size>1;
}
export function reusable(rows,today){
  if(ambiguous(rows))return;
  return rows.find(r=>(r.sameAddress||r.bareName)&&r.h.inputDate===today)?.h;
}

// A report covers a limited number of recent transactions. Never interpolate
// empty months, and keep the timeline separate from the active period filter.
export function monthlySales(h){
  const sales=comparables(h,[],12,false)[0].deals;
  const months=new Map();
  for(const sale of sales){
    const month=sale.date.slice(0,7);
    if(!months.has(month))months.set(month,[]);
    months.get(month).push(sale);
  }
  return [...months].map(([month,list])=>({month,count:list.length,unit:median(list)}));
}
