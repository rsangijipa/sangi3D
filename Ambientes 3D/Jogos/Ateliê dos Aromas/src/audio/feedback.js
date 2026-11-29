// Toast messages and UI tones.
import { G } from '../core/state.js';
import { $ } from '../core/util.js';
import { uiTone } from './Sound';

export function toast(t){$('toast').textContent=t;$('toast').style.display='block';clearTimeout(G.toastTimer);G.toastTimer=setTimeout(()=>$('toast').style.display='none',2600)}

export function tone(freq=300){try{uiTone(freq)}catch(e){}}
