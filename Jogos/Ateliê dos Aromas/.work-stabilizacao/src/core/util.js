// DOM and math helpers.
import { RECIPES } from '../data/recipes.js';

export const R2=i=>RECIPES[i].name;

export const $=id=>document.getElementById(id);

export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
