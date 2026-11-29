// Fixed-step game clock. Logic (orders, drying, growth) advances in fixed steps
// from wall-clock time, so production never depends on frame rate or on which
// station the camera is looking at. Long gaps (tab hidden) are capped.

type StepFn = (dt: number) => void;

interface Task {
  step: number;
  acc: number;
  fn: StepFn;
}

export class GameClock {
  private tasks: Task[] = [];
  private last = performance.now();
  private timer: ReturnType<typeof setInterval> | null = null;
  private advanceHooks: StepFn[] = [];
  paused = false;
  /** Game seconds per real second. */
  speed = 1;
  /** Largest real-time gap processed at once (seconds). */
  maxCatchUp = 5;
  onAdvance(fn: StepFn): void { this.advanceHooks.push(fn); }
  setPaused(paused: boolean): void { this.paused = paused; this.last = performance.now(); }

  /** Run `fn(step)` every `step` game seconds. */
  every(step: number, fn: StepFn): void {
    this.tasks.push({ step, acc: 0, fn });
  }

  /** Advance by real elapsed time; safe to call from rAF and from the interval. */
  update(): void {
    const now = performance.now();
    let dt = Math.max(0, Math.min((now - this.last) / 1000, this.maxCatchUp));
    this.last = now;
    if (this.paused) return;
    dt *= this.speed;
    this.advanceHooks.forEach(fn => fn(dt));
    for (const t of this.tasks) {
      t.acc += dt;
      while (t.acc >= t.step) {
        t.acc -= t.step;
        t.fn(t.step);
      }
    }
  }

  /** Keeps logic running even when rAF is throttled (background tab). */
  start(intervalMs = 250): void {
    if (this.timer) return;
    this.last = performance.now();
    this.timer = setInterval(() => this.update(), intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

export const clock = new GameClock();
