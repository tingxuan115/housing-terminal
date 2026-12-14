import {money} from './market.js';

const mobile=matchMedia('(max-width:619px)');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');

// The scrim is an actual hit target in the modal, including while the
// visual viewport is moving. A tap never depends on a synthesized click.
function enableBackdrop(dialog,shade,back){
  let press=null,ignoreUntil=0;
  const reset=()=>{press=null};
  function begin(id,x,y){
    ignoreUntil=performance.now()+750;
    press={id,x,y,started:performance.now()};
  }
  function move(id,x,y){
    if(press?.id===id&&Math.hypot(x-press.x,y-press.y)>13)reset();
  }
  function release(id,x,y){
    move(id,x,y);
    if(!press||press.id!==id)return;
    const start=press;
    reset();
    ignoreUntil=performance.now()+500;
    if(!dialog.open||dialog.hasAttribute('data-closing')||performance.now()-start.started>700)return;
    // Pointer capture can retarget the release even when the finger ends
    // over a control near the panel edge. Check the actual release point.
    if(document.elementFromPoint(x,y)===shade)back();
  }
  shade.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0){reset();return}
    begin(e.pointerId,e.clientX,e.clientY);
    // Do not move focus and collapse the keyboard under the user's finger.
    e.preventDefault();
  });
  shade.addEventListener('pointermove',e=>move(e.pointerId,e.clientX,e.clientY));
  shade.addEventListener('pointerup',e=>{
    if(e.button===0)release(e.pointerId,e.clientX,e.clientY);
    else reset();
  });
  shade.addEventListener('pointercancel',reset);
  // Also handle touch-only sequences in embedded browsers. Never run a
  // second back operation for a pointer gesture or its compatibility click.
  shade.addEventListener('touchstart',e=>{
    if(e.touches.length!==1){reset();return}
    if(!press)begin('touch',e.touches[0].clientX,e.touches[0].clientY);
  },{passive:true});
  shade.addEventListener('touchmove',e=>{
    if(e.touches.length!==1){reset();return}
    if(press)move(press.id,e.touches[0].clientX,e.touches[0].clientY);
  },{passive:true});
  shade.addEventListener('touchend',e=>{
    if(e.cancelable)e.preventDefault();
    if(press&&e.changedTouches.length===1)release(press.id,e.changedTouches[0].clientX,e.changedTouches[0].clientY);
    else reset();
  },{passive:false});
  shade.addEventListener('touchcancel',reset);
  shade.addEventListener('click',e=>{
    e.preventDefault();e.stopPropagation();
    if(performance.now()>=ignoreUntil&&dialog.open&&!dialog.hasAttribute('data-closing'))back();
  });
  dialog.addEventListener('pointerdown',e=>{
    if(e.target!==shade||!e.isPrimary){reset();ignoreUntil=performance.now()+750}
  },true);
  dialog.addEventListener('close',reset);
  window.addEventListener('blur',reset);
}

function swipeTarget(dialog,event){
  if(!mobile.matches||event.pointerType==='mouse')return;
  if(event.target.closest('.modal-header')&&!event.target.closest('[data-action=close],[data-action=back],[data-action=example]'))return 'sheet';
  if(event.target.closest('button,input,a,summary'))return;
  if(dialog.dataset.page==='detail'&&event.target.closest('#content')&&dialog.querySelector('.pager')){
    if(event.clientX>24&&event.clientX<innerWidth-24)return 'detail';
  }
}

export function enableSheets(dialog,{back,pageDetail}){
  const panel=dialog.querySelector('#panel'),shade=dialog.querySelector('#shade');
  enableBackdrop(dialog,shade,back);
  let drag,rebound,suppress=false;
  function finish(e,cancel=false){
    if(!drag||drag.id!==e.pointerId)return;
    const {element,axis,delta,started}=drag;
    drag=null;
    const from=element.style.transform;
    element.style.transform='';
    shade.style.opacity='';
    const vertical=axis==='sheet';
    const speed=Math.abs(delta)/Math.max(1,performance.now()-started);
    if(!cancel&&vertical&&(delta>=58||delta>=26&&speed>.48)){
      back(reduced.matches?0:Math.min(delta*.85,160));return;
    }
    if(!cancel&&!vertical&&(Math.abs(delta)>=48||Math.abs(delta)>=26&&speed>.48)){
      if(pageDetail(delta<0?1:-1))return;
    }
    if(from&&!reduced.matches&&dialog.open&&!dialog.hasAttribute('data-closing')){
      rebound=element.animate([{transform:from},{transform:'none'}],{duration:170,easing:'cubic-bezier(.22,.8,.25,1)'});
    }
  }
  function stop(){if(drag)finish({pointerId:drag.id},true)}
  dialog.addEventListener('pointerdown',e=>{
    suppress=false;
    if(drag){stop();return}
    if(!e.isPrimary||e.button!==0||dialog.hasAttribute('data-closing'))return;
    const axis=swipeTarget(dialog,e);
    if(!axis)return;
    rebound?.cancel();
    const element=axis==='sheet'?panel:dialog.querySelector('#content');
    drag={id:e.pointerId,axis,element,x:e.clientX,y:e.clientY,delta:0,started:performance.now()};
  });
  function update(e){
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    const vertical=drag.axis==='sheet';
    const delta=vertical?dy:dx;
    if(!drag.locked){
      if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
      if(Math.abs(vertical?dx:dy)>=Math.abs(delta)){suppress=true;stop();return}
      drag.locked=true;
      suppress=true;
      if(e.type==='pointermove'&&!drag.element.hasPointerCapture(e.pointerId)){
        try{drag.element.setPointerCapture(e.pointerId)}catch{/* The pointer has already lifted. */}
      }
    }
    drag.delta=vertical?Math.max(0,delta):delta;
    if(reduced.matches)return;
    const move=vertical?Math.min(drag.delta*.85,160):Math.min(40,Math.max(-40,delta*.38));
    drag.element.style.transform=vertical?'translateY('+move+'px)':'translateX('+move+'px)';
    if(vertical)shade.style.opacity=String(1-Math.min(.52,move/panel.offsetHeight));
  }
  dialog.addEventListener('pointermove',update);
  dialog.addEventListener('pointerup',e=>{update(e);finish(e)});
  dialog.addEventListener('click',e=>{
    if((suppress&&e.detail)||dialog.hasAttribute('data-closing')){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  dialog.addEventListener('touchmove',e=>{
    if(drag?.locked&&e.cancelable&&e.touches.length===1)e.preventDefault();
  },{passive:false});
  dialog.addEventListener('pointercancel',e=>finish(e,true));
  dialog.addEventListener('lostpointercapture',e=>{
    // A transfer from implicit touch capture to the panel is not cancellation.
    if(drag?.element===e.target)finish(e,true);
  });
  window.addEventListener('blur',stop);
  dialog.addEventListener('close',stop);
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
    if(drag||!e.isPrimary){drag=null;ignoreClick=true;clear();return}
    if(!track||e.button!==0||!e.target.closest('svg'))return;
    drag={track,id:e.pointerId,x:e.clientX,y:e.clientY};
    try{track.setPointerCapture(e.pointerId)}catch{/* A touch may already have ended. */}
  });
  root.addEventListener('pointermove',e=>{
    if(drag&&e.pointerId===drag.id){
      const dx=Math.abs(e.clientX-drag.x),dy=Math.abs(e.clientY-drag.y);
      if(!drag.axis){
        if(Math.max(dx,dy)<8)return;
        drag.axis=dx>dy?'x':'y';
      }
      ignoreClick=true;
      if(drag.axis==='y'){clear();return}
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
  function cancel(){
    if(drag)ignoreClick=true;
    drag=null;clear();
  }
  window.addEventListener('blur',cancel);
  window.addEventListener('scroll',cancel,{passive:true});
  document.addEventListener('visibilitychange',cancel);
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    root.addEventListener(name,e=>{
      if(drag?.id!==e.pointerId)return;
      if(name==='lostpointercapture'&&e.target!==drag.track)return;
      if(name!=='pointerup'||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>12)ignoreClick=true;
      drag=null;clear();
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
