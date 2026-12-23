export type Profile = 'classico' | 'imperio';

export interface StorageKeys {
  slot: string;
  legacyKey: string;
  recoveryKey: string;
  dbRecoveryKey: string;
}

const KEYS: Record<Profile, StorageKeys> = {
  classico: {
    slot: 'slot-1',
    legacyKey: 'atelie-aromas-v1',
    recoveryKey: 'atelie-aromas-recovery-v1',
    dbRecoveryKey: 'recovery-v1',
  },
  imperio: {
    slot: 'imperio-1',
    legacyKey: 'atelie-imperio-v1',
    recoveryKey: 'atelie-imperio-recovery-v1',
    dbRecoveryKey: 'imperio-recovery-v1',
  },
};

export function activeProfile(): Profile {
  try {
    return localStorage.getItem('atelie-perfil') === 'imperio' ? 'imperio' : 'classico';
  } catch {
    return 'classico';
  }
}

export function setActiveProfile(profile: Profile): boolean {
  try {
    localStorage.setItem('atelie-perfil', profile);
    return true;
  } catch {
    return false;
  }
}

export function storageKeys(profile: Profile): StorageKeys {
  return { ...KEYS[profile] };
}
