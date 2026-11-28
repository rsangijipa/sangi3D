import type { Config } from '../core/types';
export const $=(id:string)=>document.getElementById(id)!;
export class Interface {
 panel:HTMLElement;body:HTMLElement;tool='';private timer=0;
 private opener: HTMLElement | null = null;
 constructor(public config:Config){document.documentElement.style.setProperty('--accent',config.accent);document.body.innerHTML=`<div id="world" aria-label="Ambiente tridimensional"></div><div class="vignette"></div><header><a class="back" href="/" aria-label="Voltar ao launcher">←</a><div class="brand"><span>${config.category}</span><h1>${config.title}</h1></div><nav aria-label="Controles do ambiente"><button id="sound" aria-pressed="false">Som: off</button><button id="pause" aria-pressed="false">Pausar</button><button id="view">Câmera</button><button id="settings">Opções</button><button id="hide" aria-label="Recolher interface">H</button></nav></header><section id="invitation"><span class="eyebrow">${config.subtitle}</span><p id="context">Escolha uma ferramenta para começar.</p><span id="detail"></span></section><aside id="panel" hidden><button id="closePanel" class="close" aria-label="Fechar painel">×</button><span class="eyebrow" id="panelTag">Ferramentas</span><h2 id="panelTitle"></h2><div id="panelBody"></div><p class="help" id="panelHelp"></p></aside><div id="dock" role="toolbar" aria-label="Ferramentas"></div><div id="toast" role="status" aria-live="polite"></div><div id="welcome" class="modal"><article><span class="eyebrow">Experiência interativa · 3D</span><h2>${config.title}</h2><p>${config.intro}</p><label for="mode">Como deseja experimentar?</label><select id="mode"><option value="livre">Explorar livremente</option><option value="guiado">Com sugestões</option><option value="acompanhado">Em companhia / mediação</option></select><label for="preset">Configuração inicial</label><select id="preset">${config.presets.map((s,i)=>`<option value="${i}">${s}</option>`).join('')}</select><button id="begin" class="primary">Entrar no ambiente →</button><button id="skip" class="quiet">Entrar sem instruções</button><small>Sem gravação automática. Som desligado ao entrar.</small></article></div><input id="loadFile" type="file" accept="application/json,.json" hidden><dialog id="confirm"><form method="dialog"><h2 id="confirmTitle">Recomeçar?</h2><p>A configuração atual será substituída. Você poderá usar Desfazer.</p><button value="cancel">Cancelar</button><button value="ok" class="primary">Confirmar</button></form></dialog>`;
 this.panel=$('panel');this.body=$('panelBody');this.panel.setAttribute('aria-labelledby','panelTitle');$('panelTitle').tabIndex=-1;
 $('dock').setAttribute('role','group');
 $('closePanel').onclick=()=>this.close();
 $('hide').onclick=()=>document.body.classList.toggle('immersive');
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!this.panel.hidden&&!$('confirm').hasAttribute('open')){
     e.preventDefault();
     this.close();
   }
   if((e.target as HTMLElement).matches('input,textarea,select'))return;
   if(e.key.toLowerCase()==='h')document.body.classList.toggle('immersive');
 });
 }
 setTools(tools:{id:string;label:string;help:string;draw:()=>void}[]){
   const dock=$('dock');
   dock.replaceChildren();
   for(const t of tools){
     const b=document.createElement('button');
     b.dataset.tool=t.id;
     b.textContent=t.label;
     b.setAttribute('aria-controls','panel');
     b.setAttribute('aria-expanded','false');
     b.onclick=()=>{
       this.open(t.label,t.help,b);
       this.tool=t.id;
       b.classList.add('active');
       b.setAttribute('aria-expanded','true');
       t.draw();
     };
     dock.append(b);
   }
 }
 open(title:string,help='',trigger=document.activeElement){
   if(trigger instanceof HTMLElement&&!this.panel.contains(trigger))this.opener=trigger;
   this.clearTool();
   this.panel.hidden=false;
   $('panelTitle').textContent=title;
   $('panelHelp').textContent=help;
   this.body.replaceChildren();
   $('panelTitle').focus();
 }
 private close(){
   this.panel.hidden=true;
   this.clearTool();
   this.opener?.focus();
   this.opener=null;
 }
 private clearTool(){
   this.tool='';
   for(const button of $('dock').querySelectorAll('button')){
     button.classList.remove('active');
     button.setAttribute('aria-expanded','false');
   }
 }
 button(label:string,fn:()=>void,primary=false){const b=document.createElement('button');b.textContent=label;b.className=primary?'primary':'';b.onclick=fn;this.body.append(b);return b}
 range(label:string,min:number,max:number,value:number,fn:(n:number)=>void,step=.01){const l=document.createElement('label');l.textContent=label;const out=document.createElement('output');out.textContent=String(Math.round(value*100)/100);l.append(out);const r=document.createElement('input');r.type='range';r.min=String(min);r.max=String(max);r.value=String(value);r.step=String(step);r.setAttribute('aria-label',label);r.oninput=()=>{out.textContent=String(Math.round(+r.value*100)/100);fn(+r.value)};this.body.append(l,r);return r}
 select(label:string,options:string[],value:number,fn:(v:number)=>void){const l=document.createElement('label');l.textContent=label;const s=document.createElement('select');s.setAttribute('aria-label',label);options.forEach((x,i)=>s.add(new Option(x,String(i))));s.value=String(value);s.onchange=()=>fn(+s.value);this.body.append(l,s);return s}
 text(label:string,value:string,fn:(v:string)=>void){const l=document.createElement('label');l.textContent=label;const t=document.createElement('input');t.type='text';t.maxLength=160;t.value=value;t.setAttribute('aria-label',label);t.onchange=()=>fn(t.value);this.body.append(l,t);return t}
 note(value:string){const p=document.createElement('p');p.textContent=value;this.body.append(p);return p}
 context(text:string,detail=''){if($('context').textContent!==text)$('context').textContent=text;if($('detail').textContent!==detail)$('detail').textContent=detail}
 toast(text:string){$('toast').textContent=text;$('toast').classList.add('visible');clearTimeout(this.timer);this.timer=window.setTimeout(()=>$('toast').classList.remove('visible'),3200)}
 async confirm(title:string){$('confirmTitle').textContent=title;const d=$('confirm') as HTMLDialogElement;d.showModal();return new Promise<boolean>(resolve=>d.addEventListener('close',()=>resolve(d.returnValue==='ok'),{once:true}))}
}
