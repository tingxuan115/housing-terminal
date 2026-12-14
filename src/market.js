import {median} from '../docs/domain.js';

export const money=x=>x==null?'—':Number(x).toLocaleString('zh-CN',{maximumFractionDigits:2});

export function ordered(rows,order,area){
  if(order==='recent')return rows;
  const key=order==='area'?r=>Math.abs(r.area-area):r=>r[order];
  return [...rows].sort((a,b)=>key(a)-key(b));
}

export function spread(deal,ask){
  if(!deal||!ask)return null;
  const diff=deal-ask;
  return {diff,percent:(100*Math.abs(diff)/ask).toFixed(1)};
}

// Only compare this transaction with its own historical asking price.
// Preserve the displayed sign even for changes smaller than 0.1 percent.
export function dealDifference({price,original}){
  if(!(price>0&&original>0)||!Number.isFinite(price+original))return '';
  const yuan=Math.round(price*10000)-Math.round(original*10000);
  if(!yuan)return '与成交前挂牌价持平';
  const rate=Math.abs(yuan)/(original*100);
  const amount=Math.abs(yuan)<10000?money(Math.abs(yuan))+' 元':money(Math.abs(yuan)/10000)+' 万元';
  return '成交较挂牌'+(yuan<0?'低 ':'高 ')+amount+'（'+(rate<.05?'不足 0.1':rate.toFixed(1))+'%）';
}

// The two samples share one unit-price axis. Keep it stable across tab and sort changes.
export function scaleFor(units){
  const low=Math.min(...units),high=Math.max(...units);
  const span=Math.max(high-low,high*0.04,4);
  const base=10**Math.floor(Math.log10(span/4));
  const step=Math.max(1,[1,2,2.5,5,10].find(n=>n*base>=span/4)*base);
  const start=Math.max(0,Math.floor((low-span*.07)/step)*step);
  const end=Math.ceil((high+span*.07)/step)*step;
  const n=Math.round((end-start)/step);
  return {start,end,ticks:Array.from({length:n+1},(_,i)=>start+i*step),
    x:v=>100*(v-start)/(end-start)};
}

function track(type,rows,x){
  const label=type==='deals'?'成交':'挂牌';
  const vals=rows.map(r=>r.unit);
  const mid=median(rows);
  const from=Math.min(...vals),to=Math.max(...vals);
  const band=!rows.length?'':`
    <line class="extent" x1="${x(from)}%" x2="${x(to)}%" y1="50%" y2="50%"/>
    ${vals.map((v,i)=>`<circle class="point" data-index="${i}" cx="${x(v)}%" cy="50%" r="4"/>`).join('')}
    <circle class="halo" cx="${x(mid)}%" cy="50%" r="10"/>
    <circle class="middle" cx="${x(mid)}%" cy="50%" r="6.2"/>
    <circle class="core" cx="${x(mid)}%" cy="50%" r="2.5"/>
    <circle class="cursor" cy="50%" r="10.5" visibility="hidden"/>`;
  return `<button class="track ${type}" data-action="track" data-mode="${type}" ${rows.length?'':'disabled'}
    aria-label="${label}${rows.length?'单价 '+money(from)+' 至 '+money(to)+' 元每平方米，查看样本':'暂无样本'}">
    <span>${label}</span><svg aria-hidden="true" width="100%" height="100%">
    <line class="rail" x1="0" x2="100%" y1="50%" y2="50%"/>${band}</svg></button>`;
}

export function distribution(pool){
  const units=[...pool.deals,...pool.asks].map(r=>r.unit);
  if(!units.length)return '';
  const {ticks,x}=scaleFor(units);
  const axis=ticks.map((v,i)=>{
    const position=i===0?'start':i===ticks.length-1?'end':'middle';
    const show=position!=='middle'||i===Math.floor(ticks.length/2);
    return `<line x1="${x(v)}%" x2="${x(v)}%" y1="6" y2="77%"/>
      <text class="${show?'major':'minor'}" x="${x(v)}%" y="96%" text-anchor="${position}">${money(v)}</text>`;
  });
  return `<div class="plot">
    <svg class="axis" width="100%" height="100%" aria-hidden="true">${axis.join('')}</svg>
    ${track('deals',pool.deals,x)}${track('asks',pool.asks,x)}
  </div>`;
}
