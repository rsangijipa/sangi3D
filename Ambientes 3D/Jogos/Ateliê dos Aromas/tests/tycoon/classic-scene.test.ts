import { expect, it } from 'vitest';
import { fresh } from '../../src/core/state.js';
import { sceneHash } from './sceneHash';

// Never update this snapshot while building the Império: the classic scene must not change.
it('a cena clássica não muda', () => { expect(sceneHash(fresh())).toMatchSnapshot(); });
