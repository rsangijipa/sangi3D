// Active save profile. The classic workshop and the Império never share storage keys.
import data from '../../data/tycoon.json';

export type Profile = 'classico' | 'imperio';
export interface StorageKeys { slot: string; mirror: string; recovery: string; dbRecovery: string }

const ACTIVE = 'atelie-perfil';
const KEYS: Record<Profile, StorageKeys> = {
  classico: { slot: 'slot-1', mirror: 'atelie-aromas-v1', recovery: 'atelie-aromas-recovery-v1', dbRecovery: 'recovery-v1' },
  imperio: { slot: 'imperio-1', mirror: 'atelie-imperio-v1', recovery: 'atelie-imperio-recovery-v1', dbRecovery: 'imperio-recovery-v1' },
};

const currentSearch = () => (typeof location === 'undefined' ? '' : location.search);

/** The mode stays hidden until release; `?imperio=1` opens it for testing. */
export function imperioAvailable(search: string, released: boolean = data.released): boolean {
  return released || new URLSearchParams(search).get('imperio') === '1';
}

export function activeProfile(search: string = currentSearch(), released: boolean = data.released): Profile {
  if (!imperioAvailable(search, released)) return 'classico';
  try { return localStorage.getItem(ACTIVE) === 'imperio' ? 'imperio' : 'classico'; }
  catch { return 'classico'; }
}

export function setActiveProfile(profile: Profile): boolean {
  try { localStorage.setItem(ACTIVE, profile); return true; }
  catch { return false; }
}

export const storageKeys = (profile: Profile): StorageKeys => KEYS[profile];
