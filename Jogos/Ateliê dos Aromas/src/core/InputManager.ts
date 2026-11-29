// Screen → world picking on a horizontal plane, for whichever renderer is active.
// Both renderers share the same offset and orthographic frame.
import { G as GState } from './state.js';
import { cameraProjection, screenToPlane } from '../environments/locations.js';

const G = GState as any;

export type WorldPoint = [number, number, number];

export function pickPlane(clientX: number, clientY: number, y: number): WorldPoint | null {
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  if (!canvas) return null;
  const bounds = canvas.getBoundingClientRect();
  return screenToPlane(clientX - bounds.left, clientY - bounds.top, y, cameraProjection(G)) as WorldPoint;
}
