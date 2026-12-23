import { G } from '../core/state.js';

// Elevation is the camera pitch above the floor plane (radians). About 0.95 (~54°) reads as a
// 3D room seen from above: furniture sides and wall height show, the floor plan stays legible.
const overview = {
  bench: { x: -0.25, y: 0.8, z: 0.3, width: 8.9, height: 7.1, yaw: 0, elevation: 0.95 },
  workshop: { x: 0.2, y: 0.75, z: 0.2, width: 8.8, height: 6.8, yaw: 0.1, elevation: 0.95 },
  garden: { x: 0.1, y: 0.55, z: 0.6, width: 7.55, height: 6.0, yaw: -0.06, elevation: 0.98 },
  market: { x: -0.2, y: 0.75, z: 0.35, width: 8.3, height: 6.9, yaw: 0.06, elevation: 0.95 },
};

// Império: the camera looks across the room at two walls, like a dollhouse.
const diorama = { x: 0.1, y: 1.17, z: 0.1, width: 10.2, height: 7.9, yaw: -0.785, elevation: 0.6 };
const tycoonRooms = { Loja: 'market', Mercado: 'market', Evoluir: 'market', Oficina: 'workshop', Equipe: 'workshop', Horta: 'garden' };

// Stations stay steeper than room views so bowl interiors remain readable for dragging.
const station = [
  { x: -1.05, y: 1.45, z: 0.38, width: 2.8, height: 2.22, yaw: 0.02, elevation: 1.12 },
  { x: -0.7,  y: 1.48, z: 0.42, width: 1.78, height: 1.52, yaw: 0.12, elevation: 1.15 },
  { x: 0.48,  y: 1.47, z: 0.22, width: 1.84, height: 1.45, yaw: -0.1, elevation: 1.15 },
  { x: -0.48, y: 1.38, z: 0.51, width: 2.05, height: 1.6, yaw: -0.1, elevation: 1.12 },
  { x: -0.78, y: 1.26, z: 0.66, width: 2.4, height: 1.65, yaw: 0.02, elevation: 1.1 },
  { x: 2.62,  y: 1.39, z: 0.58, width: 3.45, height: 3.0, yaw: -0.47, elevation: 1.02 },
  { x: -2.88, y: 1.29, z: 0.27, width: 2.0, height: 1.58, yaw: 0.12, elevation: 1.05 },
];

export function locationFor(tab, step, tycoon = false) {
  if (tab === 'Bancada' && station[step]) {
    return { room: step === 5 ? 'workshop' : 'bench', station: step, framing: station[step] };
  }
  if (tycoon) return { room: tycoonRooms[tab] ?? 'bench', station: null, framing: diorama };
  const room = ({ Oficina: 'workshop', Horta: 'garden', Mercado: 'market' })[tab] ?? 'bench';
  return { room, station: null, framing: overview[room] };
}

export function resetCamera() {
  const location = G.location ?? locationFor(G.tab, G.S?.step, Boolean(G.S?.tycoon));
  G.cameraTarget = location.framing;
  G.targetYaw = location.framing.yaw;
  G.targetZoom = 1;
  G.targetPitch = 0;
}

export function syncLocation() {
  const next = locationFor(G.tab, G.S?.step, Boolean(G.S?.tycoon));
  const previous = G.location;
  if (previous?.room === next.room && previous.station === next.station) return;

  G.location = next;
  resetCamera();
  const roomChanged = previous?.room !== next.room;
  if (roomChanged) {
    G.camera = { ...next.framing };
    G.yaw = G.targetYaw;
    G.zoom = G.targetZoom;
  }

  const world = document.getElementById('world');
  if (!world) return;
  world.dataset.room = next.room;
  if (next.station == null) delete world.dataset.station;
  else world.dataset.station = String(next.station);
  if (previous && roomChanged) fadeIn(190);
}

/** Short fade over a change of scenery; skipped with reduced motion. */
export function fadeIn(duration) {
  const world = globalThis.document?.getElementById('world');
  if (!world || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const canvas of world.querySelectorAll('canvas')) {
    canvas.getAnimations?.().forEach((animation) => animation.cancel());
    canvas.animate?.([{ opacity: 0 }, { opacity: getComputedStyle(canvas).opacity }], { duration, easing: 'ease-out' });
  }
}

/** Share the orthographic camera with WebGL, Canvas and plane picking. */
export function cameraProjection(state) {
  const framing = state.camera ?? state.cameraTarget ?? overview.bench;
  const yaw = state.yaw ?? framing.yaw;
  const zoom = state.zoom ?? 1;
  // Player tilt from mouse/keys, kept between a low 3/4 view and straight down.
  const elevation = Math.min(1.5, Math.max(0.5, framing.elevation + (state.pitch ?? 0)));
  const cssWidth = Math.max(1, state.W);
  const cssHeight = Math.max(1, state.H);
  const bounds = state.sceneBounds ?? { left: 0, top: 0, right: cssWidth, bottom: cssHeight };
  const centerX = (bounds.right + bounds.left) / 2;
  const centerY = (bounds.bottom + bounds.top) / 2;
  return {
    x: framing.x, y: framing.y, z: framing.z,
    sinYaw: Math.sin(yaw), cosYaw: Math.cos(yaw),
    sinElevation: Math.sin(elevation), cosElevation: Math.cos(elevation),
    scale: Math.min(Math.max(1, bounds.right - bounds.left) / framing.width,
      Math.max(1, bounds.bottom - bounds.top) / framing.height) * zoom,
    centerX, centerY, cssWidth, cssHeight,
  };
}

export function worldToScreen([x, y, z], camera) {
  const { x: cx, y: cy, z: cz, cosYaw, sinYaw, sinElevation, cosElevation, scale, centerX, centerY } = camera;
  const across = (x - cx) * cosYaw - (z - cz) * sinYaw;
  const along = (x - cx) * sinYaw + (z - cz) * cosYaw;
  return [centerX + across * scale,
    centerY + (along * sinElevation - (y - cy) * cosElevation) * scale,
    along * cosElevation + (y - cy) * sinElevation];
}

export function screenToPlane(sx, sy, y, camera) {
  const { x: cx, y: cy, z: cz, cosYaw, sinYaw, sinElevation, cosElevation, scale, centerX, centerY } = camera;
  const across = (sx - centerX) / scale;
  const along = ((sy - centerY) / scale + (y - cy) * cosElevation) / sinElevation;
  return [cx + across * cosYaw + along * sinYaw, y, cz - across * sinYaw + along * cosYaw];
}
