// Persisted simulation time: no offline catch-up and no dependence on system-clock changes.
export interface Timeline { version: 1; time: number; paused: boolean }
export function ensureTimeline(state: any): Timeline {
  return state.timeline ??= { version: 1, time: Number.isFinite(state._savedAt) && state._savedAt > 0 ? state._savedAt / 1000 : Date.now() / 1000, paused: false };
}
export function advanceTimeline(state: any, seconds: number): void {
  const timeline = ensureTimeline(state);
  if (!timeline.paused && Number.isFinite(seconds) && seconds > 0) timeline.time += seconds;
}
export function sessionNow(state: any): number {
  // Legacy/unbound fixtures keep the civil coordinate until boot/migration binds a timeline.
  return state?.timeline?.time ?? Date.now() / 1000;
}
