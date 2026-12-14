const enc=new TextEncoder();
const to64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('/','_').replaceAll('+','-').replace(/=+$/,'');
function from64(s){
  const text=s.replaceAll('_','/').replaceAll('-','+');
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(text);
  const decoded=atob(text),bytes=new Uint8Array(decoded.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=decoded.charCodeAt(i);
  return bytes;
}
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
  id=user;key=k;
  try{await rpc('status')}
  catch(e){
    if(e.message.includes('链接已失效')){id='';key=null}
    throw e;
  }
  await storage('save',{id,key}).catch(()=>{});
}
export async function disconnect(){key=null;id='';await storage('clear')}
export async function init(){
  const code=new URLSearchParams(location.hash.slice(1)).get('access');
  if(code)history.replaceState(null,'',location.pathname+location.search);
  if(code!==null)return pair(code.trim());
  const existing=await storage('get').catch(()=>null);
  if(existing){id=existing.id;key=existing.key}
  if(key)await rpc('status');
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
  }finally{if(!reply?.ok)clearTimeout(timer)}
  iv[11]=1;
  let obj;
  try{
    const msg=await crypto.subtle.decrypt({name:'AES-GCM',iv},cipher,await reply.arrayBuffer());
    obj=JSON.parse(new TextDecoder().decode(msg));
  }catch{throw Error('结果未完整接收，请查看查询记录')}
  finally{clearTimeout(timer)}
  if(obj.error)throw Error(obj.error);
  return obj;
}

// The report summary is local to this browser and the current link. It can
// only be read for IDs in a successfully authenticated history response.
function summaries(action){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('housing-report-summaries',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('summaries');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      try{
        const tx=db.transaction('summaries','readwrite');
        const out=action(tx.objectStore('summaries'));
        tx.oncomplete=()=>{db.close();resolve(out?.result)};
        tx.onabort=()=>{db.close();reject(tx.error)};
      }catch(e){db.close();reject(e)}
    };
  });
}
async function summaryKey(recordId){
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode(recordId),info:enc.encode('housing/summary/v1/'+id)},key,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function saveSummary(recordId,info){
  try{
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await summaryKey(recordId),enc.encode(JSON.stringify(info)));
    await summaries(store=>store.put({data,iv,until:Date.now()+30*86400000},recordId));
  }catch{/* Private browsing and full storage must not block a query. */}
}
export async function restoreSummaries(records){
  const byId=new Map(records.filter(r=>r.ready).map(h=>[h.id,h]));
  try{
    const rows=await summaries(store=>{
      const entries=store.openCursor();
      entries.onsuccess=()=>{
        const c=entries.result;
        if(!c)return;
        if(c.value.until<=Date.now())c.delete();
        c.continue();
      };
      return store.getAllKeys();
    });
    await Promise.all(rows.filter(k=>byId.has(k)).map(async k=>{
      try{
        const item=await summaries(store=>store.get(k));
        if(!item||item.until<=Date.now())return;
        const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:item.iv},await summaryKey(k),item.data);
        Object.assign(byId.get(k),JSON.parse(new TextDecoder().decode(plain)),{report:true});
      }catch{/* Recover from the existing PDF URL on a cache miss. */}
    }));
  }catch{/* Summaries are optional. */}
}
export async function readPdf(b64){
  const bytes=from64(b64);
  const file=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  try{
    const pdfLib=await import('./vendor/pdf.min.mjs?v=6.5.438');
    pdfLib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs?v='+pdfLib.version,import.meta.url).href;
    const task=pdfLib.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:false,isOffscreenCanvasSupported:false});
    const pages=[];
    try{
      const doc=await task.promise;
      for(let i=1;i<=Math.min(doc.numPages,42);i++){
        const text=await (await doc.getPage(i)).getTextContent();
        pages.push(text.items.map(x=>x.str||'').join(''));
      }
    }finally{await task.destroy().catch(()=>{})}
    return {file,pages};
  }catch{return {file,pages:[]}}
}
