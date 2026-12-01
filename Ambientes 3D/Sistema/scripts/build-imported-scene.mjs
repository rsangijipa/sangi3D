import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
// Reuse the reviewed local toolchain without installing or changing sibling packages.
export async function buildImportedScene(url){
 const root=fileURLToPath(url);
 const shared=path.resolve(root,'../quintal-ao-sol/node_modules');
 const local=path.join(root,'node_modules');
 const modules=fs.existsSync(path.join(local,'vite/package.json'))?local:shared;
 const {build}=await import(pathToFileURL(path.join(modules,'vite/dist/node/index.js')));
 const {default:react}=await import(pathToFileURL(path.join(modules,'@vitejs/plugin-react/dist/index.js')));
 const {default:tailwind}=await import(pathToFileURL(path.join(modules,'@tailwindcss/vite/dist/index.mjs')));
 const pinned=path.join(root,'vendor/three-0.174.0');
 const three=fs.existsSync(pinned)?pinned:path.join(modules,'three');
 const alias=[
  {find:/^three\/addons\//,replacement:three.replaceAll('\\','/')+'/examples/jsm/'},
  {find:/^three\/examples\//,replacement:three.replaceAll('\\','/')+'/examples/'},
  {find:'three',replacement:path.join(three,'build/three.module.js')},
  {find:'react/jsx-runtime',replacement:path.join(modules,'react/jsx-runtime.js')},
  {find:'react/jsx-dev-runtime',replacement:path.join(modules,'react/jsx-dev-runtime.js')},
  {find:'react-dom/client',replacement:path.join(modules,'react-dom/client.js')},
  {find:'react-dom',replacement:path.join(modules,'react-dom/index.js')},
  {find:'react',replacement:path.join(modules,'react/index.js')},
  {find:'lucide-react',replacement:path.join(modules,'lucide-react/dist/esm/lucide-react.js')},
  {find:'tailwindcss',replacement:path.join(modules,'tailwindcss/index.css')},
  {find:'@',replacement:root},
 ];
 await build({configFile:false,root,base:'./',plugins:[react(),tailwind()],resolve:{alias},build:{outDir:'dist',emptyOutDir:true,cssCodeSplit:false,chunkSizeWarningLimit:6000,rollupOptions:{output:{inlineDynamicImports:true}}}});
}
