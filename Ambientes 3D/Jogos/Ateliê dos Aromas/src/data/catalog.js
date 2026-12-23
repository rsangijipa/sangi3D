// Static game catalogs: ingredients, stages, tabs, clients, stations, timings.
import { RECIPES } from './recipes.js';
import ingredients from '../../data/ingredients.json';
import customers from '../../data/customers.json';

export const names=[...new Set(RECIPES.flatMap(r=>Object.keys(r.items)))].sort((a,b)=>a.localeCompare(b));

export const colors=['#a3a46b','#927fa7','#c6a16b','#b66e54','#657c53','#e0c78a','#8a593d','#c899b0'];

export const color=n=>n==='Carvão vegetal'?'#353832':n==='Madeira neutra'?'#c1a17c':n==='Makko'||n==='Goma arábica'?'#dfc18b':colors[names.indexOf(n)%colors.length]||'#a58b59';

export const BASES=ingredients.bases;

export const NOPLANT=ingredients.notPlantable;

export const stages=ingredients.stages;

export const tabGroups = [
  { label: 'Produção e comércio', tabs: ['Campanha', 'Pedidos', 'Oficina', 'Horta', 'Mercado'] },
  { label: 'Escola e acervo', tabs: ['Escola', 'Receitas', 'Coleção', 'Almanaque'] },
  { label: 'Preferências', tabs: ['Ajustes'] },
];
export const tycoonTabGroups = [
  { label: 'Negócio', tabs: ['Loja', 'Oficina', 'Horta', 'Mercado', 'Evoluir'] },
  { label: 'Gestão', tabs: ['Equipe', 'Receitas', 'Ajustes'] },
];
export const tabs = tabGroups.flatMap(group => group.tabs);

export const phases=ingredients.moonPhases;

export const holders=ingredients.holders;

export const CLIENTS=customers.names;

export const WANTS=customers.wants;

export const GROW=35;

export const DRY=30;

export const DAY=300;

export const STATIONS={cabinet:[2.2,-1.25],mortar:[-.7,1.62],table:[.75,1.62],rack:[1.78,.7],test:[-2.75,2.15],garden:[1.05,2.3],door:[0,2.6],counter:[-1.3,2.12]};
