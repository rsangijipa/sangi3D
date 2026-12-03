from pathlib import Path
import re,json
root=Path('Cenas 3D/Jogos/7 - Cenas 3D/33-arvore-fractal-viva');s=(root/'index.html').read_text(encoding='utf-8');classes=set(' '.join(re.findall('class="([^"]+)"',s)).split())
base={'fixed':'position:fixed','inset-0':'inset:0','flex':'display:flex','grid':'display:grid','block':'display:block','hidden':'display:none','inline':'display:inline','inline-flex':'display:inline-flex','flex-col':'flex-direction:column','flex-1':'flex:1 1 0%','shrink-0':'flex-shrink:0','items-center':'align-items:center','justify-center':'justify-content:center','justify-between':'justify-content:space-between','pointer-events-none':'pointer-events:none','pointer-events-auto':'pointer-events:auto','overflow-hidden':'overflow:hidden','overflow-y-auto':'overflow-y:auto','truncate':'overflow:hidden;text-overflow:ellipsis;white-space:nowrap','min-w-0':'min-width:0','w-full':'width:100%','max-w-none':'max-width:none','max-w-2xl':'max-width:42rem','rounded':'border-radius:.25rem','rounded-lg':'border-radius:.5rem','rounded-xl':'border-radius:.75rem','rounded-2xl':'border-radius:1rem','rounded-full':'border-radius:9999px','font-medium':'font-weight:500','font-semibold':'font-weight:600','text-xs':'font-size:.75rem;line-height:1rem','text-sm':'font-size:.875rem;line-height:1.25rem','text-left':'text-align:left','uppercase':'text-transform:uppercase','break-all':'word-break:break-all','leading-relaxed':'line-height:1.625','tracking-wide':'letter-spacing:.025em','tracking-wider':'letter-spacing:.05em','tracking-tight':'letter-spacing:-.025em','cursor-pointer':'cursor:pointer','border':'border-width:1px','border-2':'border-width:2px','border-t':'border-top-width:1px','border-b':'border-bottom-width:1px','border-b-2':'border-bottom-width:2px','border-transparent':'border-color:transparent','rotate-180':'transform:rotate(180deg)','-translate-x-1/2':'transform:translateX(-50%)','-translate-y-2':'transform:translateY(-.5rem)','transition-opacity':'transition-property:opacity;transition-duration:.15s','transition':'transition:all .15s','transition-all':'transition:all .15s','focus:outline-none':'outline:none'}
colors={'emerald-300':'#6ee7b7','emerald-400':'#34d399','emerald-500':'#10b981','emerald-600':'#059669','amber-100':'#fef3c7','amber-400':'#fbbf24','amber-500':'#f59e0b','amber-700':'#b45309','sky-200':'#bae6fd','sky-400':'#38bdf8','sky-500':'#0ea5e9','slate-100':'#f1f5f9','slate-200':'#e2e8f0','slate-300':'#cbd5e1','slate-400':'#94a3b8','slate-950':'#020617','pink-400':'#f472b6','violet-400':'#a78bfa','white':'#ffffff','black':'#000000'}
def rule(c):
 if c in base:return base[c]
 m=re.match(r'(p|px|py|pt|pb|mt|mb|gap|w|h|top|left|right|bottom)-([\d.]+)$',c)
 if m:
  k,v=m.groups();v=str(float(v)*.25)+'rem'; props={'p':['padding'],'px':['padding-left','padding-right'],'py':['padding-top','padding-bottom'],'pt':['padding-top'],'pb':['padding-bottom'],'mt':['margin-top'],'mb':['margin-bottom'],'gap':['gap'],'w':['width'],'h':['height']};return ';'.join(p+':'+v for p in props.get(k,[k]))
 m=re.match(r'(text|bg|border|accent)-(.+?)(?:/(\d+))?$',c)
 if m:
  k,col,a=m.groups();col=colors.get(col,col[1:-1] if col.startswith('[') else None)
  if col:
   if a:col=col+format(round(int(a)*2.55),'02x')
   return {'text':'color','bg':'background-color','border':'border-color','accent':'accent-color'}[k]+':'+col
 m=re.match(r'(w|max-w|top|text)-\[(.+)\]',c)
 if m:return {'w':'width','max-w':'max-width','top':'top','text':'font-size'}[m[1]]+':'+m[2]
 if c=='left-1/2':return 'left:50%'
 if c.startswith('grid-cols-'):return 'grid-template-columns:repeat('+c[10:]+',minmax(0,1fr))'
 if c.startswith('opacity-'):return 'opacity:'+str(int(c[8:])/100)
 if c.startswith('z-'):return 'z-index:'+c[2:]
 if c.startswith('duration-'):return 'transition-duration:'+c[9:]+'ms'
 return ''
def esc(c):return ''.join(x if x.isalnum() or x in '-_' else '\\'+x for x in c)
css=['/* Local, scoped utility subset used by this scene; no runtime CDN compiler. */','button,input{font:inherit;color:inherit}button{cursor:pointer;background:transparent}button,input{border-style:solid;border-width:0}h1,p{margin:0}button:focus-visible{outline:2px solid #34d399;outline-offset:3px}svg{display:inline-block;vertical-align:middle;flex-shrink:0}']
for c in sorted(classes):
 parts=c.split(':'); core=parts[-1];r=rule(core)
 if not r:continue
 selector='.'+esc(c)
 if parts[0] in ['hover','focus']:selector+=':'+parts[0]
 item=selector+'{'+r+'}'
 if parts[0] in ['sm','md','lg']:item='@media(min-width:'+{'sm':'640','md':'768','lg':'1024'}[parts[0]]+'px){'+item+'}'
 css.append(item)
for n in [1,1.5,2,2.5,3,4]:css.append('.'+esc('space-y-'+str(n))+' > :not([hidden]) ~ :not([hidden]){margin-top:'+str(n*.25)+'rem}')
(root/'studio-local.css').write_text('\n'.join(css),encoding='utf-8')
s=s.replace('<script src="https://cdn.tailwindcss.com/3.4.17"></script>','<link rel="stylesheet" href="studio-local.css">').replace('<script src="https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js"></script>','<script src="studio-icons.js"></script>')
s=s.replace("    domEl.addEventListener('contextmenu',", "    const stopOrbitGesture = () => { orbit.isDragging = false; orbit.isPanning = false; };\n    window.addEventListener('pointercancel', stopOrbitGesture);\n    window.addEventListener('blur', stopOrbitGesture);\n    domEl.addEventListener('contextmenu',",1)
(root/'index.html').write_text(s,encoding='utf-8')
(root/'studio-icons.js').write_text('''// Small local SVG icons; labels and accessible names stay on the existing controls.
window.lucide = { createIcons() { document.querySelectorAll('[data-lucide]').forEach(el => {
const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
svg.setAttribute('class',el.getAttribute('class')||'');svg.id=el.id;
const paths={trees:'M12 3 4 15h5v6h6v-6h5L12 3Z',sprout:'M12 21v-9M12 14C3 14 3 5 3 5s9 0 9 9ZM12 10c0-7 9-7 9-7s0 9-9 9',camera:'M3 7h5l2-3h4l2 3h5v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',pause:'M8 5v14M16 5v14',play:'m8 4 12 8-12 8Z',download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4','sliders-horizontal':'M3 6h18M3 12h18M3 18h18M8 3v6m8 0v6m-6 0v6',leaf:'M4 20C-2 4 12 2 21 3c1 12-4 18-17 17Zm0 0L16 8',box:'m3 7 9-4 9 4v11l-9 4-9-4Zm0 0 9 5 9-5M12 12v10'};
const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[el.dataset.lucide]||'M4 12h16M12 4v16');svg.append(path);el.replaceWith(svg);
});}};
''',encoding='utf-8')
