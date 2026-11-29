// Toast messages and UI tones.
import { G } from '../core/state.js';
import { $ } from '../core/util.js';

export function toast(t){$('toast').textContent=t;$('toast').style.display='block';clearTimeout(G.toastTimer);G.toastTimer=setTimeout(()=>$('toast').style.display='none',2600)}

export function tone(freq=300){if(!G.sound)return;try{G.audio??=new (window.AudioContext||window.webkitAudioContext)();G.audio.resume();let o=G.audio.createOscillator(),g=G.audio.createGain();o.frequency.value=freq;o.type='sine';g.gain.setValueAtTime(.055,G.audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,G.audio.currentTime+.18);o.connect(g).connect(G.audio.destination);o.start();o.stop(G.audio.currentTime+.19)}catch(e){}}
