const KEYS = { favorites:'sangi3d.favorites', recent:'sangi3d.recent', collections:'sangi3d.collections', prefs:'sangi3d.preferences', searches:'sangi3d.searches' };
function read(key, fallback) { try { const v=JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; } }
function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
function initialSet(key, legacyKey) { const value=read(key, null); if(Array.isArray(value))return new Set(value); const old=read(legacyKey,[]); return new Set(Array.isArray(old)?old:[]); }
let favorites=initialSet(KEYS.favorites,'jogos.fav');let recent=read(KEYS.recent,null);if(!Array.isArray(recent)){const legacy=read('jogos.recent',[]);recent=Array.isArray(legacy)?legacy.filter(id=>typeof id==='string').map(id=>({id,at:0})):[];}
let collections=read(KEYS.collections,[]);if(!Array.isArray(collections))collections=[];
let preferences=read(KEYS.prefs,{view:'grid',density:'comfortable',theme:'dark',sidebarCollapsed:false,hiddenSections:[]});
let searches=read(KEYS.searches,[]);if(!Array.isArray(searches))searches=[];
function persist(){write(KEYS.favorites,[...favorites]);write(KEYS.recent,recent);write(KEYS.collections,collections);write(KEYS.prefs,preferences);write(KEYS.searches,searches);}
export const store={
 favorites:()=>favorites, isFavorite:id=>favorites.has(id), toggleFavorite(id){favorites.has(id)?favorites.delete(id):favorites.add(id);persist();return favorites.has(id)},
 recent:()=>recent, markRecent(id){recent=[{id,at:Date.now()},...recent.filter(x=>x.id!==id)].slice(0,100);persist()},
 collections:()=>collections, createCollection(name){const title=String(name).trim();if(!title)return null;let c=collections.find(x=>x.name.toLowerCase()===title.toLowerCase());if(!c){c={id:'local-'+crypto.randomUUID(),name:title,ids:[],createdAt:Date.now()};collections=[...collections,c];persist()}return c}, addToCollection(collectionId,id){const c=collections.find(x=>x.id===collectionId);if(!c)return false;if(!c.ids.includes(id))c.ids.push(id);persist();return true}, removeCollection(id){collections=collections.filter(x=>x.id!==id);persist()},
 preferences:()=>preferences, updatePreferences(patch){preferences={...preferences,...patch};persist();return preferences},
 searches:()=>searches, addSearch(q){const query=String(q).trim();if(!query)return;searches=[query,...searches.filter(x=>x!==query)].slice(0,12);persist()},
 export(){return {schema:1,exportedAt:new Date().toISOString(),favorites:[...favorites],recent,collections,preferences,searches}},
 import(data){if(!data||typeof data!=='object')throw Error('Arquivo inválido');if(Array.isArray(data.favorites))favorites=new Set(data.favorites.filter(x=>typeof x==='string'));if(Array.isArray(data.recent))recent=data.recent.filter(x=>x&&typeof x.id==='string').slice(0,100);if(Array.isArray(data.collections))collections=data.collections.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&Array.isArray(x.ids));if(data.preferences&&typeof data.preferences==='object')preferences={...preferences,...data.preferences};if(Array.isArray(data.searches))searches=data.searches.filter(x=>typeof x==='string').slice(0,12);persist()},
};
