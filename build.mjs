import fs from 'node:fs/promises';

await fs.mkdir('docs/vendor', {recursive: true});
for (const name of ['pdf.min.mjs','pdf.worker.min.mjs']) {
  await fs.copyFile('node_modules/pdfjs-dist/legacy/build/'+name, 'docs/vendor/'+name);
}
for (const dep of ['pdfjs-dist']) {
  await fs.copyFile('node_modules/'+dep+'/LICENSE', 'docs/vendor/'+dep+'-LICENSE.txt');
}
await fs.writeFile('docs/.nojekyll','');
