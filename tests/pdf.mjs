import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readParts,reportInfo} from '../src/pdf.js';

const file=Buffer.from('%PDF-sample\n%%EOF');
const hash=createHash('sha256').update(file).digest('base64url');
const part=offset=>({offset,total:file.length,hash,pdf:file.subarray(offset,offset+9).toString('base64')});
const offline=()=>Object.assign(Error('offline'),{transport:true});

test('read-only summary retries one dropped reply and never retries authorization errors',async()=>{
  let requests=0;
  const summary=await reportInfo(async (action,args)=>{
    assert.equal(action,'reportInfo');
    assert.deepEqual(args,{id:'a',sourceOnly:false});
    if(!requests++)throw offline();
    return {summary:{area:100}};
  },'a',false);
  assert.equal(summary.summary.area,100);
  await assert.rejects(reportInfo(async()=>{requests++;throw Error('denied')},'a',true),/denied/);
  assert.equal(requests,3);
});
test('an interrupted transfer resumes from the missing part, then releases partial bytes',async()=>{
  const state={},offsets=[],updates=[];
  const next=()=>readParts(async(action,{id,offset})=>{
    assert.equal(action,'pdfPart');assert.equal(id,'abc');offsets.push(offset);
    if(offset===9&&offsets.length<4)throw offline();
    return part(offset);
  },'abc',state,n=>updates.push(n));
  await assert.rejects(next(),/offline/);
  assert.equal(state.offset,9);
  assert.deepEqual(Buffer.from(await next()),file);
  assert.deepEqual(offsets,[0,9,9,9]);assert.equal(updates.at(-1),100);
  assert.equal(state.bytes,undefined);
});
test('never assemble a changed, oversized or corrupted report',async()=>{
  for(const change of [{hash:'A'.repeat(43)},{total:20*1024*1024},{offset:1},{pdf:Buffer.from('bad-data').toString('base64')}]){
    const read=()=>readParts(async(_,p)=>p.offset?{...part(p.offset),...change}:part(0),'id',{},()=>{});
    await assert.rejects(read(),/报告|原文/);
  }
});
