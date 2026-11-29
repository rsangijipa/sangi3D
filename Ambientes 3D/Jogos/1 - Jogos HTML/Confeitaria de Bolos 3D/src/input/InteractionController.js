import { clamp } from '../core/Utils.js';

export function createInteractionController(THREE, world, cameraCtrl, creamSim, decorFactory, audio, onCommit, wake) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const el = cameraCtrl.controls.domElement;

  let gesture = null;
  let activeTool = 'layers';
  let panelOpen = true;
  let getState = null;
  let setState = null;
  let getSettings = null;
  let getSurfaceHeight = null;
  let getCakeHeight = null;
  let selectedDecorId = null;

  function init(accessors) {
    getState = accessors.getState;
    setState = accessors.setState;
    getSettings = accessors.getSettings;
    getSurfaceHeight = accessors.getSurfaceHeight;
    getCakeHeight = accessors.getCakeHeight;
  }

  function setContext(tool, open) {
    activeTool = tool;
    panelOpen = open;
    const interactiveTools = ['decor', 'coat'];
    el.style.cursor =
      interactiveTools.includes(tool) && panelOpen && !document.body.classList.contains('hide') ? 'crosshair' : '';
  }

  function getHit(event) {
    const bounds = el.getBoundingClientRect();
    ndc.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      1 - ((event.clientY - bounds.top) / bounds.height) * 2,
    );
    world.cakeGroup.updateMatrixWorld(true);
    ray.setFromCamera(ndc, cameraCtrl.camera);
    return ray.intersectObjects(world.hitMeshes, false)[0] || null;
  }

  function handleDecorPoint(hit) {
    const st = getState();
    const cfg = getSettings();
    const pt = world.cakeGroup.worldToLocal(hit.point.clone());
    if (gesture.last && pt.distanceTo(gesture.last) < cfg.size * 1.45) return;
    gesture.last = pt;

    if (cfg.pipingMode === 'Contínuo') {
      if (!gesture.stroke) {
        gesture.stroke = {
          id: st.nextID++,
          tip: cfg.kind,
          color: cfg.color,
          size: cfg.size,
          pressure: cfg.pressure ?? 0.9,
          points: [],
        };
        st.strokes.push(gesture.stroke);
      }
      gesture.stroke.points.push({ x: pt.x, y: pt.y + 0.02, z: pt.z });
      world.syncCake(st, null, true);
      audio.play('decor', 0.8);
      wake();
      return;
    }

    const r = Math.hypot(pt.x, pt.z);
    const totalH = getCakeHeight(st);
    const surfH = getSurfaceHeight(st);
    const side = pt.y < surfH - 0.055 && r > 0.94;
    if (!side && r > 0.94) {
      pt.x *= 0.94 / r;
      pt.z *= 0.94 / r;
    }
    const added = decorFactory.addDecorationItem(
      st,
      { kind: cfg.kind, color: cfg.color, size: cfg.size },
      {
        x: pt.x,
        z: pt.z,
        u: side ? clamp(pt.y / Math.max(0.01, totalH), 0, 1) : 1,
        side,
        rotY: Math.random() * Math.PI * 2,
      },
    );
    if (added) {
      world.syncCake(st, null);
      audio.play('decor', 1);
      wake();
    }
  }

  function handleSpatulaPoint(hit) {
    const st = getState();
    const cfg = getSettings();
    if (!st.coat) return;
    const pt = world.cakeGroup.worldToLocal(hit.point.clone());
    const surfH = getSurfaceHeight(st);
    const isTop = pt.y >= surfH - 0.06;
    const angle = Math.atan2(pt.z, pt.x);
    const u = (angle + Math.PI) / (Math.PI * 2);
    const v = isTop ? clamp(Math.hypot(pt.x, pt.z) / 1.05, 0, 1) : clamp(pt.y / Math.max(0.01, surfH), 0, 1);

    creamSim.applySpatula(isTop, u, v, cfg.spatulaMode || 'Alisar', null, angle);
    world.syncCake(st, null, true);
    audio.play('spatula', 0.85);
    wake();
  }

  el.addEventListener(
    'pointerdown',
    (event) => {
      if (
        !panelOpen ||
        document.body.classList.contains('hide') ||
        event.button !== 0 ||
        !event.isPrimary
      ) {
        return;
      }
      const st = getState();
      if (!st.layers.length) return;

      if (activeTool === 'decor' || activeTool === 'coat') {
        const hit = getHit(event);
        if (!hit) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        cameraCtrl.controls.enabled = false;
        el.setPointerCapture(event.pointerId);
        const before = structuredClone(st);
        gesture = { before, pointerId: event.pointerId, last: null, stroke: null, tool: activeTool };
        if (activeTool === 'decor') handleDecorPoint(hit);
        else handleSpatulaPoint(hit);
      }
    },
    { capture: true },
  );

  el.addEventListener('pointermove', (event) => {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const hit = getHit(event);
    if (!hit) return;
    if (gesture.tool === 'decor') handleDecorPoint(hit);
    else if (gesture.tool === 'coat') handleSpatulaPoint(hit);
  });

  function finishGesture(event) {
    if (!gesture || (event && gesture.pointerId !== event.pointerId)) return;
    const before = gesture.before;
    const toolUsed = gesture.tool;
    gesture = null;
    cameraCtrl.controls.enabled = true;
    const current = getState();
    if (toolUsed === 'decor') {
      if (JSON.stringify(before) === JSON.stringify(current)) {
        setState(before);
      } else {
        onCommit(before, 'Decoração aplicada ao bolo.');
      }
    } else if (toolUsed === 'coat') {
      onCommit(before, 'Cobertura trabalhada com a espátula.');
    }
    wake();
  }

  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    el.addEventListener(ev, finishGesture);
  }

  return {
    init,
    setContext,
    finishGesture,
    get selectedDecorId() {
      return selectedDecorId;
    },
    set selectedDecorId(v) {
      selectedDecorId = v;
    },
  };
}
