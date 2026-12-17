export const to64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('/','_').replaceAll('+','-').replace(/=+$/,'');
export function from64(s){
  const text=s.replaceAll('_','/').replaceAll('-','+');
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(text);
  const decoded=atob(text),bytes=new Uint8Array(decoded.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=decoded.charCodeAt(i);
  return bytes;
}

// Only these two reads can retry on a dropped connection. Each RPC gets a
// fresh nonce. Never retry report booking, billing, or case requests here.
async function retryRead(read){
  try{return await read()}
  catch(e){if(!e.transport)throw e;return read()}
}
export const reportInfo=(rpc,id,sourceOnly)=>retryRead(()=>rpc('reportInfo',{id,sourceOnly}));

// Partial bytes live only on the record in this tab. Recheck the same file
// identity on every part, even if the Mac's short-lived cache has expired.
export async function readParts(rpc,id,state,progress){
  const reset=()=>{delete state.bytes;delete state.hash;state.offset=0};
  if(!state.bytes)reset();
  do{
    const part=await retryRead(()=>rpc('pdfPart',{id,offset:state.offset}));
    const {total,offset,hash}=part;
    if(!Number.isSafeInteger(total)||total<5||total>18*1024*1024||offset!==state.offset||
       !/^[a-zA-Z0-9_-]{43}$/.test(hash)||!part.pdf||part.pdf.length>700000)throw Error('报告分段无效');
    if(!state.bytes){state.bytes=new Uint8Array(total);state.hash=hash}
    if(state.bytes.length!==total||state.hash!==hash){
      reset();throw Error('报告文件已变化，请重新读取');
    }
    const bytes=from64(part.pdf);
    if(!bytes.length||offset+bytes.length>total)throw Error('报告分段无效');
    state.bytes.set(bytes,offset);
    state.offset+=bytes.length;
    progress(Math.floor(100*state.offset/total));
  }while(state.offset<state.bytes.length);
  const {bytes,hash}=state;
  reset();
  if(to64(await crypto.subtle.digest('SHA-256',bytes))!==hash||
     String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-')throw Error('原文校验失败，请重新读取');
  return bytes;
}
