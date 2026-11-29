// Direct manipulation of workshop tools (GDD §5.3–5.6): drag the pestle in
// circles, shake the sieve, stir the dough and roll the incense on the bench.
// Progress comes from the distance the pointer travels; buttons stay as an
// accessible alternative. Hold-to-pour doses ingredients continuously.
import { G as GState } from '../core/state.js';
import { pickPlane } from '../core/InputManager';
import { fx } from '../physics/MaterialFX';
import { adjust, work } from './production.js';
import { JUG } from '../physics/MaterialFX';
import { render } from '../ui/render.js';
import { toast } from '../audio/feedback.js';

const G = GState as any;

interface Tool {
  kind: 'grind' | 'sieve' | 'stir' | 'shape' | 'pour' | 'press';
  c: [number, number];
  r: number;
  y: number;
  /** Pointer travel (world units) per work point. */
  per: number;
}

const TOOLS: Record<number, Tool> = {
  1: { kind: 'grind', c: [-0.7, 0.42], r: 0.5, y: 1.35, per: 0.55 },
  2: { kind: 'sieve', c: [0.48, 0.22], r: 0.5, y: 1.5, per: 0.45 },
  3: { kind: 'stir', c: [-0.7, 0.42], r: 0.5, y: 1.38, per: 0.5 },
  4: { kind: 'shape', c: [-0.7, 0.55], r: 0.8, y: 1.18, per: 0.35 },
};

export const TOOL_HINTS: Record<number, string> = {
  1: 'Arraste em círculos dentro do almofariz para triturar.',
  2: 'Arraste de um lado para o outro sobre a peneira.',
  3: 'Segure a jarra para despejar água na massa; mexa arrastando em círculos no almofariz.',
  4: 'Cone: segure sobre a bancada e solte na faixa dourada. Vareta: arraste indo e voltando. Bolinha: pequenos círculos.',
};

let active: { tool: Tool; last: [number, number]; dist: number } | null = null;

const JUG_TOOL: Tool = { kind: 'pour', c: [JUG[0], JUG[2]], r: 0.2, y: 1.3, per: Infinity };
const PRESS_TOOL: Tool = { kind: 'press', c: [-1.25, 0.8], r: 0.3, y: 1.18, per: Infinity };
const PRESS_SECONDS = 1.1;
let pressStart = 0;

/** Release window for a well-compacted cone; wider with molds. */
export function PRESS_WINDOW(): [number, number] {
  return (G.S.equip?.shaping ?? 0) >= 1 ? [0.55, 0.95] : [0.68, 0.88];
}

function within(e: PointerEvent, tool: Tool): boolean {
  const p = pickPlane(e.clientX, e.clientY, tool.y);
  return !!p && Math.hypot(p[0] - tool.c[0], p[2] - tool.c[1]) <= tool.r;
}

/** Tool under the pointer for the current step, if any. */
export function toolAt(e: PointerEvent): Tool | null {
  if (G.tab !== 'Bancada') return null;
  if (G.S.step === 3 && within(e, JUG_TOOL)) return JUG_TOOL;
  if (G.S.step === 4 && G.S.shape === 'Cone' && G.S.work < 10) return within(e, PRESS_TOOL) ? PRESS_TOOL : null;
  const tool = TOOLS[G.S.step];
  if (!tool || G.S.work >= 10) return null;
  const p = pickPlane(e.clientX, e.clientY, tool.y);
  if (!p) return null;
  return Math.hypot(p[0] - tool.c[0], p[2] - tool.c[1]) <= tool.r ? tool : null;
}

export function toolActive(): boolean {
  return active != null;
}

export function startTool(e: PointerEvent, tool: Tool): void {
  if (tool.kind === 'pour') {
    active = { tool, last: [0, 0], dist: 0 };
    fx.pouring = true;
    return;
  }
  if (tool.kind === 'press') {
    active = { tool, last: [0, 0], dist: 0 };
    pressStart = performance.now();
    tickPress();
    return;
  }
  const p = pickPlane(e.clientX, e.clientY, tool.y)!;
  active = { tool, last: [p[0], p[2]], dist: 0 };
  steer(p[0], p[2]);
}

export function moveTool(e: PointerEvent): void {
  if (!active) return;
  const { tool } = active;
  if (tool.kind === 'pour' || tool.kind === 'press') return;
  const p = pickPlane(e.clientX, e.clientY, tool.y);
  if (!p) return;
  const d = Math.hypot(p[0] - active.last[0], p[2] - active.last[1]);
  active.last = [p[0], p[2]];
  active.dist += Math.min(d, 0.2);
  G.shake = Math.max(G.shake || 0, Math.min(0.35, d * 4));
  steer(p[0], p[2]);
  // Sticks roll back and forth; balls are rounded in small circles.
  if (tool.kind === 'shape' && G.S.shape === 'Bolinha') active.dist += Math.min(d, 0.2) * 0.4;
  const per = tool.kind === 'grind' && (G.S.equip?.grinding ?? 0) >= 1 ? tool.per / 1.6 : tool.per;
  while (active.dist >= per && G.S.work < 10) {
    active.dist -= per;
    work();
  }
  if (G.S.work >= 10) endTool();
}

export function endTool(commit = true): void {
  if (active?.tool.kind === 'pour') {
    fx.pouring = false;
    render();
  }
  if (active?.tool.kind === 'press') {
    if (commit) releasePress();
    else fx.press = -1;
  }
  active = null;
  fx.manual = null;
}

function tickPress() {
  if (active?.tool.kind !== 'press') return;
  fx.press = Math.min(1, (performance.now() - pressStart) / 1000 / PRESS_SECONDS);
  requestAnimationFrame(tickPress);
}

/** Releasing inside the window compacts a good cone (+2, or +3 with molds); outside it, +1. */
function releasePress() {
  const p = fx.press, [a, b] = PRESS_WINDOW();
  fx.press = -1;
  const good = p >= a && p <= b;
  const gain = good ? ((G.S.equip?.shaping ?? 0) >= 1 ? 3 : 2) : 1;
  for (let i = 0; i < gain && G.S.work < 10; i++) work();
  toast(good ? 'Ponta firme e bem compactada!' : p < a ? 'Pouca pressão: massa fofa.' : 'Pressão demais: a ponta rachou.');
}

/** Pestle follows the pointer, held inside the mortar wall. */
function steer(x: number, z: number) {
  if (!active || (active.tool.kind !== 'grind' && active.tool.kind !== 'stir')) return;
  const [cx, cz] = active.tool.c;
  let dx = x - cx, dz = z - cz;
  const d = Math.hypot(dx, dz), lim = 0.17;
  if (d > lim) { dx *= lim / d; dz *= lim / d; }
  fx.manual = { x: cx + dx, z: cz + dz, until: performance.now() + 250 };
}

// ---- Hold to pour ------------------------------------------------------------
let pour: ReturnType<typeof setInterval> | null = null;

export function startPour(name: string): void {
  stopPour();
  adjust(name, 1);
  pour = setInterval(() => adjust(name, 1), 320);
  window.addEventListener('pointerup', stopPour);
  window.addEventListener('pointercancel', stopPour);
}

export function stopPour(): void {
  if (pour) clearInterval(pour);
  pour = null;
  window.removeEventListener('pointerup', stopPour);
  window.removeEventListener('pointercancel', stopPour);
}
