import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BASE, scanAll } from './lib/roots.mjs';

const ROOTS=['Ambientes 3D/Jogos','Cenas 3D/Jogos','Novos'];
const SKIP=new Set(['.git','.git-antigo','node_modules','dist','build','public','vendor','coverage','capturas','screenshots','.vercel','.vite','tests','test']);
const normalize=p=>String(p||'').replaceAll('\\','/').replace(/^\.\//,'').replace(/\/$/,'');
function walk(dir,root,out=[]){let entries;try{entries=fs.readdirSync(dir,{withFileTypes:true})}catch{return out}for(const e of entries){if(e.isSymbolicLink())continue;if(e.isDirectory()&&(SKIP.has(e.name)||e.name.startsWith('.')))continue;const abs=path.join(dir,e.name),rel=normalize(path.relative(root,abs));if(e.isDirectory())walk(abs,root,out);else if(e.isFile()&&(/\.html?$/i.test(e.name)||/^(manifest|package)\.json$/i.test(e.name)))out.push({abs,path:rel,size:fs.statSync(abs).size,mtime:fs.statSync(abs).mtimeMs,ext:path.extname(e.name).toLowerCase(),name:e.name})}return out}
function entryPath(app){return normalize(app.path)}
function represents(entryPathValue,candidate){if(!entryPathValue)return false;return candidate===entryPathValue||candidate.startsWith(entryPathValue+'/')}
function titleFrom(file,name){try{const head=fs.readFileSync(file,{encoding:'utf8',flag:'r'}).slice(0,24000);const title=head.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim();if(title)return title.replace(/&amp;/g,'&').replace(/&quot;/g,'"')}catch{}return name.replace(/\.(html?|json)$/i,'').replace(/[-_]+/g,' ').trim()}
export async function findNewFiles({rootDir=BASE}={}){
 const catalogFile=path.join(rootDir,'Launcher','api','apps.json');let saved=[];try{saved=JSON.parse(fs.readFileSync(catalogFile,'utf8'))}catch{}
 const dynamic=await scanAll({base:rootDir,staticMode:false,existingCatalog:saved});
 const savedIds=new Set(saved.map(a=>a.id));const savedPaths=saved.map(entryPath);const dynamicPaths=dynamic.apps.map(entryPath);
 const discovered=dynamic.apps.filter(a=>!savedIds.has(a.id)).map(a=>({type:'catalog-entry',id:a.id,title:a.name||a.fullTitle||a.id,path:a.path||'',status:a.status||'unknown',reason:'O scanner atual encontrou esta entrada, mas ela ainda não consta no catálogo estático.'}));
 const files=[];for(const relRoot of ROOTS)files.push(...walk(path.join(rootDir,relRoot),rootDir));for(const e of fs.readdirSync(rootDir,{withFileTypes:true})){if(e.isFile()&&/\.html?$/i.test(e.name)&&!['index.html','loading.html'].includes(e.name)){const abs=path.join(rootDir,e.name),st=fs.statSync(abs);files.push({abs,path:e.name,size:st.size,mtime:st.mtimeMs,ext:path.extname(e.name).toLowerCase(),name:e.name})}}
 const seen=new Set(),candidates=[];
 for(const f of files){if(f.ext==='.json'&&!/^(manifest|package)\.json$/i.test(f.name))continue;const rel=normalize(f.path);if(seen.has(rel))continue;seen.add(rel);if(savedPaths.some(p=>represents(p,rel))||dynamicPaths.some(p=>represents(p,rel)))continue;const key=rel.toLowerCase();const candidate={type:f.name.toLowerCase()==='manifest.json'?'manifest':f.name.toLowerCase()==='package.json'?'project-config':'unregistered-entry',title:titleFrom(f.abs,f.name),path:rel,size:f.size,modifiedAt:new Date(f.mtime).toISOString(),reason:f.name.toLowerCase()==='manifest.json'?'Manifesto sem projeto correspondente no catálogo.':f.name.toLowerCase()==='package.json'?'Projeto com configuração local ainda não reconhecido pelo catálogo.':'Arquivo de entrada ainda não associado a um projeto do catálogo.'};candidates.push(candidate)}
 const unique=new Map();for(const item of [...discovered,...candidates]){const key=(item.id||item.path).toLowerCase();if(!unique.has(key))unique.set(key,item)}
 return {generatedAt:new Date().toISOString(),roots:ROOTS,staticEntries:saved.length,scannerEntries:dynamic.apps.length,candidateCount:unique.size,candidates:[...unique.values()].sort((a,b)=>a.path.localeCompare(b.path,'pt-BR'))};
}
const isMain=process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href;
if(isMain)findNewFiles().then(r=>process.stdout.write(JSON.stringify(r,null,2)+'\n')).catch(e=>{console.error('Falha ao buscar arquivos novos:',e.message);process.exitCode=1});
