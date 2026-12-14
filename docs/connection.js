const enc=new TextEncoder();
const to64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('/','_').replaceAll('+','-').replace(/=+$/,'');
const from64=s=>Uint8Array.from(atob(s.replaceAll('_','/').replaceAll('-','+')),c=>c.charCodeAt(0));
let key, endpoint='', id='';
const local=location.hostname==='127.0.0.1'||location.hostname==='localhost';
// The original site and the direct mobile entry point share one local session.
const storagePath=location.pathname.replace(/\/(?:query|index)\.html$/, '/');
function storage(action,value){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('housing-authorizations',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('keys');
    req.onerror=()=>reject(Error('浏览器未开放本地存储'));
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('keys','readwrite'),s=tx.objectStore('keys');
      const q=action==='save'?s.put(value,storagePath):action==='clear'?s.delete(storagePath):s.get(storagePath);
      tx.oncomplete=()=>{db.close();resolve(q.result)};
      tx.onabort=()=>{db.close();reject(Error('保存授权失败'))};
    };
  });
}
export const authorized=()=>!!key;
export const isOwner=()=>id==='owner';
export async function pair(code){
  if(!/^(owner|guest)\.[\w-]{43}$/.test(code))throw Error('链接不完整');
  const [user,part]=code.split('.');
  const k=await crypto.subtle.importKey('raw',from64(part),'HKDF',false,['deriveKey']);
  const previous={key,id};
  id=user;key=k;
  try{await rpc('status')}
  catch(e){
    if(e.message.includes('链接已失效')){id=previous.id;key=previous.key}
    else await storage('save',{id,key}).catch(()=>{});
    throw e;
  }
  await storage('save',{id,key}).catch(()=>{});
}
export async function disconnect(){key=null;id='';await storage('clear')}
export async function init(){
  const code=new URLSearchParams(location.hash.slice(1)).get('access');
  if(code)history.replaceState(null,'',location.pathname+location.search);
  const existing=await storage('get').catch(()=>null);
  if(existing){id=existing.id;key=existing.key}
  if(code)await pair(code.trim());
  else if(key)await rpc('status');
}
async function route(){
  if(local)return location.origin;
  const r=await fetch('./route.json?v='+Date.now(),{cache:'no-store',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('连接信息暂不可用');
  const config=await r.json();
  if(!config.endpoint)throw Error('查询服务尚未接入公网');
  const url=new URL(config.endpoint);
  if(url.protocol!=='https:'||url.username||url.password)throw Error('连接地址无效');
  return url.origin;
}
// Each request has a fresh AES key. The separate response IV cannot decrypt as a request.
export async function rpc(action,params={}){
  if(!key)throw Error('请从专属链接或分享链接打开');
  const stamp=Date.now(),nonce=crypto.getRandomValues(new Uint8Array(24));
  const info=enc.encode('housing/v1/'+id+'/'+stamp);
  const cipher=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:nonce,info},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const iv=new Uint8Array(12);
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},cipher,enc.encode(JSON.stringify({action,...params})));
  if(!endpoint)endpoint=await route();
  let reply;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),50000);
  try{
    reply=await fetch(endpoint+'/v1',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({stamp,id,nonce:to64(nonce),data:to64(data)}),signal:controller.signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if(!reply.ok)throw Error();
  }catch{
    endpoint='';
    if(reply?.status===403)throw Error('链接已失效');
    throw Error('电脑服务未连接，请稍后查看查询记录');
  }finally{clearTimeout(timer)}
  iv[11]=1;
  const msg=await crypto.subtle.decrypt({name:'AES-GCM',iv},cipher,await reply.arrayBuffer());
  const obj=JSON.parse(new TextDecoder().decode(msg));
  if(obj.error)throw Error(obj.error);
  return obj;
}
export async function readPdf(b64){
  const pdfLib=await import('./vendor/pdf.min.mjs');
  pdfLib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
  const bytes=from64(b64);
  const file=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  try{
    const doc=await pdfLib.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:false,isOffscreenCanvasSupported:false}).promise;
    const pages=[];
    try{
      for(let i=1;i<=Math.min(doc.numPages,42);i++){
        const text=await (await doc.getPage(i)).getTextContent();
        pages.push(text.items.map(x=>x.str||'').join(''));
      }
    }finally{await doc.destroy()}
    return {file,pages};
  }catch{return {file,pages:[]}}
}
