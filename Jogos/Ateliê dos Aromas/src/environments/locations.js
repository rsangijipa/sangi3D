import { G } from '../core/state.js';

const overview = {
  bench: { x: -0.25, y: 0.8, z: 0.18, width: 8.9, height: 7.1, yaw: 0, elevation: 1.34 },
  workshop: { x: 0.2, y: 0.75, z: 0.1, width: 8.8, height: 6.8, yaw: 0.1, elevation: 1.23 },
  garden: { x: 0.1, y: 0.55, z: 0.55, width: 7.55, height: 6.0, yaw: -0.06, elevation: 1.35 },
  market: { x: -0.2, y: 0.65, z: 0.65, width: 8.3, height: 6.4, yaw: 0.06, elevation: 1.28 },
};

const station = [
  { x: -1.05, y: 1.45, z: 0.38, width: 2.8, height: 2.22, yaw: 0.02, elevation: 1.37 },
  { x: -0.7,  y: 1.48, z: 0.42, width: 1.78, height: 1.52, yaw: 0.12, elevation: 1.34 },
  { x: 0.48,  y: 1.47, z: 0.22, width: 1.84, height: 1.45, yaw: -0.1, elevation: 1.33 },
  { x: -0.48, y: 1.38, z: 0.51, width: 2.05, height: 1.6, yaw: -0.1, elevation: 1.36 },
  { x: -0.78, y: 1.26, z: 0.66, width: 2.4, height: 1.65, yaw: 0.02, elevation: 1.38 },
  { x: 2.62,  y: 1.39, z: 0.58, width: 3.45, height: 3.0, yaw: -0.47, elevation: 1.02 },
  { x: -2.88, y: 1.29, z: 0.27, width: 2.0, height: 1.58, yaw: 0.12, elevation: 1.2 },
];

export function locationFor(tab, step) {
  if (tab === 'Bancada' && station[step]) {
    return { room: step === 5 ? 'workshop' : 'bench', station: step, framing: station[step] };
  }
  const room = ({ Oficina: 'workshop', Horta: 'garden', Mercado: 'market' })[tab] ?? 'bench';
  return { room, station: null, framing: overview[room] };
}

export function resetCamera() {
  const location = G.location ?? locationFor(G.tab, G.S?.step);
  G.cameraTarget = location.framing;
  G.targetYaw = location.framing.yaw;
  G.targetZoom = 1;
}

export function syncLocation() {
  const next = locationFor(G.tab, G.S?.step);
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
  if (!previous || !roomChanged || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const canvas of world.querySelectorAll('canvas')) {
    canvas.getAnimations?.().forEach((animation) => animation.cancel());
    canvas.animate?.([{ opacity: 0 }, { opacity: getComputedStyle(canvas).opacity }], { duration: 190, easing: 'ease-out' });
  }
}

/** Share the orthographic camera with WebGL, Canvas and plane picking. */
export function cameraProjection(state) {
  const framing = state.camera ?? state.cameraTarget ?? overview.bench;
  const yaw = state.yaw ?? framing.yaw;
  const zoom = state.zoom ?? 1;
  const cssWidth = Math.max(1, state.W);
  const cssHeight = Math.max(1, state.H);
  const bounds = state.sceneBounds ?? { left: 0, top: 0, right: cssWidth, bottom: cssHeight };
  const centerX = (bounds.right + bounds.left) / 2;
  const centerY = (bounds.bottom + bounds.top) / 2;
  return {
    x: framing.x, y: framing.y, z: framing.z,
    sinYaw: Math.sin(yaw), cosYaw: Math.cos(yaw),
    sinElevation: Math.sin(framing.elevation), cosElevation: Math.cos(framing.elevation),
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
