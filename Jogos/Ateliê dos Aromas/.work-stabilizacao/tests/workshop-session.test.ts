import { beforeEach, expect, it, vi } from 'vitest';
import { fresh, G } from '../src/core/state.js';
import { demoJobs, visibleJobs } from '../src/gameplay/garden.js';
import { ensureGreenhouse, completeGreenhouseJob } from '../src/gameplay/Greenhouse';
import { exitLevel, startLevel } from '../src/gameplay/LevelManager';
import { latestSave } from '../src/persistence/SaveStore';

const game = G as any;
vi.mock('../src/ui/render.js', () => ({ render: vi.fn() }));

beforeEach(() => {
  game.S = fresh();
  game.tab = 'Horta';
});

it('preserves free-play chores while campaign chores stay in their own session', () => {
  const pending = { kind: 'water', index: 0, station: 'garden', dur: 1.2, t: 0.3, label: 'Regando' };
  game.S.gardenJobs = [pending];
  startLevel(1);
  expect(visibleJobs()).toEqual([]);
  game.S.gardenJobs.push({ ...pending, index: 1 });
  exitLevel();
  expect(visibleJobs()).toEqual([pending]);
});

it('uses a separate queue for demonstrations while a greenhouse job is pending', () => {
  const chore = { kind: 'sow', index: 0, station: 'garden', dur: 1.6, t: 0, label: 'Plantando' };
  const demo = { station: 'mortar', dur: 1, t: 0, label: 'Demonstração', fn: () => {} };
  game.S.gardenJobs = [chore];
  demoJobs.push(demo);
  game.tab = 'Escola';
  expect(visibleJobs()[0]).toBe(demo);
  demoJobs.length = 0;
  expect(visibleJobs()[0]).toBe(chore);
});

it('recovers legacy busy flags and resumes a serialized task without double credit', () => {
  game.S.plots[0] = { h: 'Lavanda', p: 0.2, m: 0.4, good: 1, total: 1, busy: 'watering' };
  game.S.rack[0] = { h: 'Rosa', q: 3, p: 0, busy: true };
  game.S = JSON.parse(JSON.stringify(game.S));
  ensureGreenhouse();
  expect(game.S.rack[0].busy).toBeUndefined();
  expect(game.S.plots[0].busy).toBeUndefined();

  const chore = { kind: 'harvest', index: 0, station: 'garden', dur: 1.6, t: 0, label: 'Colhendo' };
  game.S.plots[0] = { h: 'Lavanda', p: 1, m: 0.5, good: 1, total: 1, busy: 'harvesting' };
  game.S.gardenJobs = [chore];
  game.S = JSON.parse(JSON.stringify(game.S));
  ensureGreenhouse();
  expect(game.S.plots[0].busy).toBe('harvesting');
  expect(completeGreenhouseJob(chore)).toMatchObject({ herb: 'Lavanda', quantity: 5 });
  expect(completeGreenhouseJob(chore)).toBeUndefined();
  expect(game.S.raw.Lavanda).toBe(5);
});

it('uses the newest save if the page closed before the IndexedDB write', () => {
  expect(latestSave({ _savedAt: 10, money: 50 }, { _savedAt: 11, money: 45 })).toMatchObject({ money: 45 });
  expect(latestSave({ _savedAt: 12, money: 45 }, { _savedAt: 11, money: 50 })).toMatchObject({ money: 45 });
  expect(latestSave({ money: 45 }, { money: 50 })).toMatchObject({ money: 45 });
});
