// src/entrada.js — ponteiro (mouse/toque) e teclado sobre a cena 3D.

export function criarEntrada({ THREE, renderer, camera, cena, callbacks = {} }) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const ponteiros = new Map();
  let arrastando = false;
  let movido = 0;
  let ultimoX = 0;
  let ultimoY = 0;
  let pinchAnterior = 0;

  const alvo = renderer.domElement;
  alvo.tabIndex = 0;
  alvo.setAttribute('aria-label', 'Vila tridimensional. Use as setas para escolher envelopes e casas, Enter para confirmar.');

  function normalizar(evento) {
    const rect = alvo.getBoundingClientRect();
    ndc.x = ((evento.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((evento.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function objetosEscolhiveis() {
    const lista = [];
    for (const mb of cena.mailboxes.values()) {
      mb.grupo.traverse((o) => {
        if (o.isMesh) {
          o.userData.mailboxId = mb.id;
          lista.push(o);
        }
      });
    }
    return lista;
  }

  function caixaNoPonto(evento) {
    normalizar(evento);
    raycaster.setFromCamera(ndc, camera);
    const acertos = raycaster.intersectObjects(objetosEscolhiveis(), false);
    return acertos.length ? acertos[0].object.userData.mailboxId : null;
  }

  alvo.addEventListener('pointerdown', (evento) => {
    ponteiros.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    alvo.setPointerCapture?.(evento.pointerId);
    arrastando = true;
    movido = 0;
    ultimoX = evento.clientX;
    ultimoY = evento.clientY;
    pinchAnterior = 0;
    callbacks.aoToque?.();
  });

  alvo.addEventListener('pointermove', (evento) => {
    const anterior = ponteiros.get(evento.pointerId);
    if (!anterior) return;
    const dx = evento.clientX - anterior.x;
    const dy = evento.clientY - anterior.y;
    ponteiros.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    movido += Math.abs(dx) + Math.abs(dy);

    if (ponteiros.size === 2) {
      const [a, b] = [...ponteiros.values()];
      const distancia = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchAnterior) cena.aproximarCamera((pinchAnterior - distancia) * 0.02);
      pinchAnterior = distancia;
      return;
    }
    if (arrastando) cena.girarCamera(evento.clientX - ultimoX, evento.clientY - ultimoY);
    ultimoX = evento.clientX;
    ultimoY = evento.clientY;
  });

  function soltar(evento) {
    ponteiros.delete(evento.pointerId);
    if (ponteiros.size === 0) arrastando = false;
    if (movido < 10) {
      const id = caixaNoPonto(evento);
      if (id) callbacks.aoEscolherCaixa?.(id);
    }
  }

  alvo.addEventListener('pointerup', soltar);
  alvo.addEventListener('pointercancel', soltar);
  alvo.addEventListener('contextmenu', (e) => e.preventDefault());
  alvo.addEventListener('wheel', (e) => {
    e.preventDefault();
    cena.aproximarCamera(e.deltaY * 0.01);
  }, { passive: false });

  function aoTeclar(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        callbacks.aoNavegarCasas?.(e.key === 'ArrowRight' ? 1 : -1);
        e.preventDefault();
        break;
      case 'ArrowUp':
      case 'ArrowDown':
        callbacks.aoNavegarEnvelopes?.(e.key === 'ArrowDown' ? 1 : -1);
        e.preventDefault();
        break;
      case 'Enter':
      case ' ':
        callbacks.aoConfirmar?.();
        e.preventDefault();
        break;
      default:
        break;
    }
  }

  window.addEventListener('keydown', aoTeclar);

  return {
    destruir() {
      window.removeEventListener('keydown', aoTeclar);
    },
  };
}
