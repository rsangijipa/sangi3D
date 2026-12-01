// Interação: órbita por arrasto, zoom por roda/pinça, teclado central.
// Gestos de câmera ficam separados dos gestos de ferramenta (mostrador tem o seu próprio canvas).

export function createInteraction({ canvas, sim, ui, hooks = {} }) {
  const pointers = new Map();
  let pinchDist = 0;
  const modalOpen = () => !!document.querySelector('dialog[open]');

  function adoptCamera() {
    // arrasto devolve o controle para a vista geral e escreve a posição no estado do modelo
    hooks.onUserCamera?.();
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (modalOpen()) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.classList.add('dragging');
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev || modalOpen()) return;
    if (pointers.size === 1) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 0) {
        sim.set({
          obsAz: sim.state.obsAz + dx * 0.22,
          obsElev: sim.state.obsElev + dy * 0.16,
        });
        adoptCamera();
      }
      prev.x = e.clientX; prev.y = e.clientY;
    } else if (pointers.size === 2) {
      prev.x = e.clientX; prev.y = e.clientY;
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0) {
        const factor = pinchDist / Math.max(1, d);
        sim.set({ obsDist: sim.state.obsDist * Math.pow(factor, 0.9) });
        adoptCamera();
      }
      pinchDist = d;
    }
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (pointers.size === 0) canvas.classList.remove('dragging');
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    if (modalOpen()) return;
    e.preventDefault();
    sim.set({ obsDist: sim.state.obsDist * Math.pow(1.0016, e.deltaY) });
    adoptCamera();
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const target = e.target;
    if (modalOpen() || (target && target.closest?.('input,textarea,select,button,summary,[contenteditable],a'))) return;
    const step = e.shiftKey ? 10 : 2;
    switch (e.key) {
      case 'ArrowLeft': ui.setAnalyzer(sim.state.analyzer - step, { fromDrag: true }); e.preventDefault(); break;
      case 'ArrowRight': ui.setAnalyzer(sim.state.analyzer + step, { fromDrag: true }); e.preventDefault(); break;
      case ' ': ui.setPaused(!ui.paused); e.preventDefault(); break;
      case 'c': case 'C': ui.setFieldOn(sim.state.fieldOn === false); break;
      case 'a': case 'A': ui.setAnalytic(!sceneAnalytic()); break;
      case 'b': case 'B': document.getElementById('tool-compare').click(); break;
      case 'f': case 'F': document.getElementById('tool-free').click(); break;
      case 'd': case 'D': document.getElementById('tool-diag').click(); break;
      case 'h': case 'H': ui.setHudHidden(!document.body.classList.contains('hud-hidden')); break;
      case 'r': case 'R': hooks.onHomeCamera?.(); break;
      case 'v': case 'V': hooks.onCycleView?.(); break;
      case '1': ui.applyPreset('inicial'); break;
      case '2': ui.applyPreset('contraste'); break;
      case '3': ui.applyPreset('extremo'); break;
      default: return;
    }
    hooks.onAnyCommand?.();
  }, { passive: false });

  // a tecla A precisa do estado atual da cena
  let sceneAnalyticRef = () => false;
  function sceneAnalytic() { return sceneAnalyticRef(); }

  return {
    bindAnalyticRef(fn) { sceneAnalyticRef = fn; },
  };
}
