import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req=createRequire(import.meta.url);
let esbuild;
try{esbuild=req('esbuild');}catch{esbuild=req(path.join(root,'../quintal-ao-sol/node_modules/esbuild'));}
const result=await esbuild.build({entryPoints:[path.join(root,'src/main.js')],bundle:true,write:false,minify:true,format:'iife',target:'es2020',alias:{three:path.join(root,'vendor/three.module.js')},legalComments:'inline'});
const template=fs.readFileSync(path.join(root,'src/template.html'),'utf8');
const license=fs.readFileSync(path.join(root,'vendor/THREE-LICENSE.txt'),'utf8');
fs.writeFileSync(path.join(root,'index.html'),template.replace('/* APP_BUNDLE */',()=>result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')).replace('THREE_LICENSE',license));
console.log('HTML offline:',fs.statSync(path.join(root,'index.html')).size,'bytes; Three.js 0.160.1');
