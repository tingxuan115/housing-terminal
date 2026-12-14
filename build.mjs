import fs from 'node:fs/promises';
import path from 'node:path';
import {build} from 'esbuild';

await fs.mkdir('docs/vendor', {recursive: true});
for (const name of ['pdf.min.mjs','pdf.worker.min.mjs']) {
  await fs.copyFile('node_modules/pdfjs-dist/legacy/build/'+name, 'docs/vendor/'+name);
}
for (const dep of ['pdfjs-dist']) {
  await fs.copyFile('node_modules/'+dep+'/LICENSE', 'docs/vendor/'+dep+'-LICENSE.txt');
}
await fs.writeFile('docs/.nojekyll','');

// Pages may cache HTML and ES modules independently. Bundle first-party modules
// together so that a new entry point can never import an old sign-in screen.
const {outputFiles}=await build({
  entryPoints:{terminal:'docs/app.js',layout:'docs/style.css'},
  loader:{'.svg':'dataurl'},
  bundle:true, write:false, minify:true, charset:'utf8', format:'esm',
  target:['safari15.4','chrome100'], external:['./vendor/*'],
  outdir:'docs',entryNames:'[name]-[hash]'
});
let html=await fs.readFile('src/index.html','utf8');
for(const asset of outputFiles){
  const name=path.basename(asset.path);
  html=html.replace(name.endsWith('.js')?'src="app.js"':'href="style.css"',
    name.endsWith('.js')?'src="'+name+'"':'href="'+name+'"');
  await fs.writeFile(asset.path,asset.contents);
}
for(const page of ['index.html','query.html'])await fs.writeFile('docs/'+page,html);
