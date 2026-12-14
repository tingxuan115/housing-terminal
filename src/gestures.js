import {money} from './market.js';

const mobile=matchMedia('(max-width:619px)');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');

function swipeTarget(dialog,event){
  if(!mobile.matches||event.pointerType==='mouse'||event.target.closest('button,input,a,summary'))return;
  if(event.target.closest('.modal-header'))return 'sheet';
  if(dialog.dataset.page==='detail'&&event.target.closest('#content')&&dialog.querySelector('.pager')){
    // Leave the two screen edges to Safari's navigation gestures.
    if(event.clientX>24&&event.clientX<innerWidth-24)return 'detail';
  }
}

// The header owns the downward gesture. Content remains a native vertical scroller.
export function enableSheets(dialog,{back,pageDetail}){
  let drag;
  function finish(e,cancel=false){
    if(!drag||e.pointerId!==drag.id)return;
    const {element,axis,delta}=drag;
    drag=null;
    const from=element.style.transform;
    element.style.transform='';
    if(!cancel&&axis==='sheet'&&delta>=65){back();return}
    if(!cancel&&axis==='detail'&&Math.abs(delta)>=48){
      pageDetail(delta<0?1:-1);
    }else if(from&&!reduced.matches&&dialog.open){
      element.animate([{transform:from},{transform:'none'}],{duration:155,easing:'ease-out'});
    }
  }
  dialog.addEventListener('pointerdown',e=>{
    if(drag){finish({pointerId:drag.id},true);return}
    const axis=swipeTarget(dialog,e);
    if(!axis||!e.isPrimary||e.button!==0)return;
    const element=axis==='sheet'?dialog:dialog.querySelector('#content');
    drag={id:e.pointerId,axis,element,x:e.clientX,y:e.clientY,delta:0};
    element.setPointerCapture(e.pointerId);
  });
  dialog.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    const vertical=drag.axis==='sheet';
    const delta=vertical?dy:dx;
    if(Math.abs(vertical?dx:dy)>Math.max(9,Math.abs(delta))){finish(e,true);return}
    if(Math.abs(delta)<6&&!drag.delta)return;
    drag.delta=vertical?Math.max(0,delta):delta;
    if(reduced.matches)return;
    const move=vertical?Math.min(drag.delta*.68,90):Math.min(34,Math.max(-34,delta*.32));
    drag.element.style.transform=vertical?'translateY('+move+'px)':'translateX('+move+'px)';
  });
  dialog.addEventListener('pointerup',e=>finish(e));
  dialog.addEventListener('touchmove',e=>{
    if(drag?.delta&&e.cancelable&&e.touches.length===1)e.preventDefault();
  },{passive:false});
  for(const key of ['pointercancel','lostpointercapture'])dialog.addEventListener(key,e=>finish(e,true));
  dialog.addEventListener('close',()=>{if(drag)finish({pointerId:drag.id},true)});
}

function nearest(track,x){
  const svg=track.querySelector('svg');
  const local=x-svg.getBoundingClientRect().left;
  let point,distance=Infinity;
  for(const p of svg.querySelectorAll('.point')){
    const diff=Math.abs(p.cx.baseVal.value-local);
    if(diff<distance){point=p;distance=diff}
  }
  return {point,distance};
}

// Tap opens details, horizontal scrubbing only previews. A vertical drag is
// cancelled by the browser, so scrolling past the plot never changes the list.
export function enablePlot(root,{row,highlight,restore,chooseMode,inspect}){
  const quote=document.getElementById('quote');
  let drag,ignoreClick=false,current;
  function preview(track,point){
    if(current===point)return;
    current=point;
    const type=track.dataset.mode;
    const r=row(type,Number(point.dataset.index));
    quote.className='quote '+type;
    quote.querySelector('#quoteType').textContent=type==='deals'?'成交':'挂牌';
    quote.querySelector('#quoteArea').textContent=money(r.area)+' ㎡';
    quote.querySelector('#quoteTotal').textContent=money(r.price)+' 万';
    quote.querySelector('#quoteUnit').textContent=money(r.unit)+' 元/㎡';
    quote.hidden=false;
    highlight(r);
  }
  function clear(){
    current=null;
    if(!quote.hidden){quote.hidden=true;restore()}
  }
  root.addEventListener('pointerdown',e=>{
    ignoreClick=false;
    const track=e.target.closest('.track:not(:disabled)');
    if(!track||!e.isPrimary||e.button!==0||!e.target.closest('svg'))return;
    drag={track,id:e.pointerId,x:e.clientX,y:e.clientY};
    track.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove',e=>{
    if(drag&&e.pointerId===drag.id){
      const dx=Math.abs(e.clientX-drag.x),dy=Math.abs(e.clientY-drag.y);
      if(!ignoreClick&&(dx<7||dy>dx))return;
      ignoreClick=true;
      const {point}=nearest(drag.track,e.clientX);
      if(point)preview(drag.track,point);
    }else if(!drag&&e.pointerType==='mouse'){
      const track=e.target.closest('.track:not(:disabled)');
      if(!track){clear();return}
      const {point,distance}=nearest(track,e.clientX);
      if(point&&distance<16)preview(track,point);
      else clear();
    }
  });
  root.addEventListener('pointerleave',()=>{if(!drag)clear()});
  window.addEventListener('blur',()=>{drag=null;clear()});
  window.addEventListener('scroll',()=>{if(!drag)clear()},{passive:true});
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    root.addEventListener(name,e=>{
      if(drag?.id===e.pointerId){drag=null;clear()}
    });
  }
  root.addEventListener('click',e=>{
    const track=e.target.closest('.track:not(:disabled)');
    if(!track)return;
    clear();
    if(ignoreClick&&e.detail)return;
    const type=track.dataset.mode;
    chooseMode(type);
    if(!e.detail)return;
    const {point,distance}=nearest(track,e.clientX);
    if(point&&distance<=18)inspect(row(type,Number(point.dataset.index)));
  });
  return ()=>{drag=null;current=null;quote.hidden=true};
}
