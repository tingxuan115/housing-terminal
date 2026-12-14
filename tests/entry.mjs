import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const read=name=>fs.readFile(new URL('../docs/'+name,import.meta.url),'utf8');

test('site and direct links both use the same cache-versioned client',async()=>{
  const root=await read('index.html'),phone=await read('query.html');
  assert.equal(root,phone);
  const file=phone.match(/src="(terminal-[A-Z0-9]{8}\.js)"/)?.[1];
  assert.ok(file);
  const client=await read(file);
  assert.match(client,/query\.html#access=/);
  const pdf=JSON.parse(await fs.readFile(new URL('../package.json',import.meta.url),'utf8')).dependencies['pdfjs-dist'];
  assert.ok(client.includes('pdf.min.mjs?v='+pdf));
  assert.doesNotMatch(client+phone,/输入分享人提供的访问码|授权访问|type="password"|client_secret/);
  assert.doesNotMatch(client,/import .*?from["']\.\/(?:connection|app)\.js/);
});
