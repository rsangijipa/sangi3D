// Room name to builder; each receives the Império state.
import { bench } from './bench.js';
import { garden } from './garden.js';
import { market } from './market.js';
import { workshop } from './workshop.js';

export const TYCOON_ROOMS = { bench, workshop, garden, market };

/** Rooms to redraw when a station changes level. */
export const ROOM_OF = { estufa: 'garden', secagem: 'workshop', preparo: 'workshop', modelagem: 'workshop', cura: 'workshop', destilador: 'workshop', loja: 'market' };
