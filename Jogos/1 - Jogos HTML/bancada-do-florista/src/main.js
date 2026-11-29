import { SceneManager } from './core/SceneManager.js';
import { UIController } from './ui/UIController.js';

// Ponto de entrada principal da Bancada do Florista 3.0.
// Integra ciclo de vida Sangi3D, comunicação segura por postMessage e API window.__florista.

const canvas = document.getElementById('world');
const fallbackCanvas = document.getElementById('fallback');

let ui = null;
const sm = new SceneManager({
  canvas,
  fallbackCanvas,
  onStatus: (msg) => ui?.setStatus(msg),
  onStateChange: () => ui?.refreshAll(),
});
ui = new UIController(sm);

if (sm.params.get('embed') === '1') {
  document.body.classList.add('embed');
}

window.addEventListener('resize', () => sm.resize());
window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  sm.cameraController?.handleKey(e.code, true);
  if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('hidden-ui');
  else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    sm.undoRedo.undo();
    ui.refreshAll();
  }
});
window.addEventListener('keyup', (e) => sm.cameraController?.handleKey(e.code, false));

// Integração Sangi3D (pausa, retomada, mudo e descarte limpo de recursos WebGL)
window.addEventListener('sangi:pause', () => { sm.paused = true; });
window.addEventListener('sangi:resume', () => { sm.paused = false; });
window.addEventListener('sangi:mute', (e) => sm.audio.setMuted(Boolean(e.detail?.muted)));
window.addEventListener('sangi:dispose', () => sm.dispose());

// Comunicação segura em modo iframe (evita destino curinga quando origem pai é conhecida)
function postSafeToParent(payload) {
  if (window.parent === window) return;
  let targetOrigin = window.location.origin;
  try {
    if (document.referrer) targetOrigin = new URL(document.referrer).origin;
  } catch {}
  if (targetOrigin && targetOrigin !== 'null') {
    window.parent.postMessage(payload, targetOrigin);
  }
}

// Camada de compatibilidade window.__florista preservada para testes e launcher
window.__florista = {
  getState: () => sm.getState(),
  action: (a, id) => {
    if (a === 'order') postSafeToParent({ tipo: 'cta', acao: 'abrir' });
    ui.handleAction(a, id);
  },
  render: () => sm.renderNow(),
  metrics: () => sm.getMetrics(),
  selectEntity: (uid) => sm.selectEntity(uid),
  getEntities: () => sm.entities.map((e) => e.toJSON()),
  getWorldManifest: () => sm.world?.manifest || [],
  dispose: () => sm.dispose(),
};
