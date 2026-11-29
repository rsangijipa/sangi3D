// Small DOM builders for the side panel.
import { G } from '../core/state.js';
import { $, clamp } from '../core/util.js';

export function button(t,fn,cl='',disabled=false){let b=document.createElement('button');b.type='button';b.textContent=t;b.dataset.focusKey=t;b.className=cl;b.disabled=disabled;b.onclick=fn;return b}

export function el(tag,t,cl){let e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cl)e.className=cl;return e}

export function section(t,sub){let p=$('panel');p.replaceChildren(el('div','ATELIÊ / '+G.tab.toUpperCase(),'eyebrow'),el('h2',t));if(sub)p.append(el('p',sub));return p}

export function meter(p,v){let e=el('div',undefined,'meter');let s=el('span');s.style.width=clamp(v,0,100)+'%';e.append(s);p.append(e)}

export function line(p,t,v){let e=el('div',undefined,'line');e.append(el('span',t),el('b',v));p.append(e)}

export function note(p,t){p.append(el('div',t,'note'))}

export function entry(p,title,desc){let e=el('div',undefined,'entry');e.append(el('strong',title),el('p',desc));p.append(e);return e}

export function actions(p,...buttons){let e=el('div',undefined,'actions');e.append(...buttons);p.append(e)}
