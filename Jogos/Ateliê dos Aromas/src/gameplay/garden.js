// Workshop work is saved with its session. Narration and delivery animations are transient.
import { G } from '../core/state.js';
import { tone } from '../audio/feedback.js';

export const demoJobs = [];
const animations = [];

export const av = { x: 0, z: 2.4, th: 0, work: 0, walk: 0, label: '' };

export function gardenJobs() {
  return G.S.gardenJobs ??= [];
}

export function recoverGardenJobs(state) {
  const queued = state.gardenJobs ??= [];
  const plotKinds = { sowing: 'sow', watering: 'water', harvesting: 'harvest' };
  state.plots.forEach((plot, index) => {
    if (plot?.busy && !queued.some((task) => task.kind === plotKinds[plot.busy] && task.index === index)) delete plot.busy;
  });
  state.rack.forEach((tray, index) => {
    if (tray?.busy && !queued.some((task) => (task.kind === 'hang' || task.kind === 'collect') && task.index === index)) delete tray.busy;
  });
}

export function visibleJobs() {
  if (G.tab === 'Escola' && demoJobs.length) return demoJobs;
  if (G.S.campaign?.result) return [];
  const work = gardenJobs();
  return work.length ? work : animations;
}

export function enqueueGardenJob(descriptor) {
  gardenJobs().push({ ...descriptor, t: 0 });
  tone(320);
}

export function job(station, dur, label, fn) {
  animations.push({ station, dur, label, fn, t: 0 });
  tone(320);
}

export function clearWorkshopAnimations() {
  animations.length = 0;
}

