// Shared mutable game state (G) and save/load.
import { saveStore } from '../persistence/SaveStore';
import { sessionNow } from './SessionTime';
/** Mutable game-wide state: S, tab, toastTimer, audio, spin, shake, targetYaw, targetZoom, lessonOpen, seed, MAT, lastT, W, H, drag, sound, last, yaw, zoom, three. */
export const G = {};
import { BASES, NOPLANT, names } from '../data/catalog.js';
import { RECIPES } from '../data/recipes.js';

export const fresh=()=>({money:100,xp:0,day:1,stock:Object.fromEntries(names.map(n=>[n,BASES.includes(n)?24:3])),collection:[],holders:[1],holder:1,recipe:0,mode:'guided',step:0,amount:{},work:0,water:0,oil:false,shape:'Cone',scores:[],completed:0,notes:[],burn:false,rep:50,orders:[],active:null,lessons:{},orderSeq:1,raw:{},dried:{},plots:[null,null,null,null,null,null],rack:[null,null,null,null],clock:0,chain:1});

export const now=()=>sessionNow(G.S);

export const plantable=()=>names.filter(n=>!BASES.includes(n)&&!NOPLANT.includes(n));

export const R=()=>RECIPES[G.S.recipe];

export function save(){saveStore.write(G.S)}
