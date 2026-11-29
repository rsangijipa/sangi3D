import { $ } from './Utils.js';

export async function loadThreeEngine() {
  const local = async () => {
    const el = $('offlineEngine');
    if (!el || !el.textContent.trim()) throw new Error('Motor offline ausente');
    const encoded = el.textContent.trim();
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Navegador sem suporte a DecompressionStream');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const source = await new Response(stream).text();
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    try {
      return await import(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  if (location.protocol === 'file:') return local();

  const cdn = () =>
    Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/environments/RoomEnvironment.js'),
    ]).then(([THREE, { OrbitControls }, { RoomEnvironment }]) => ({
      THREE,
      OrbitControls,
      RoomEnvironment,
    }));

  let deadline;
  try {
    return await Promise.race([
      cdn(),
      new Promise((_, reject) => {
        deadline = setTimeout(() => reject(new Error('CDN indisponível')), 4500);
      }),
    ]);
  } catch {
    return local();
  } finally {
    clearTimeout(deadline);
  }
}

export function createRenderer(THREE) {
  const canvasTest = document.createElement('canvas');
  const gl = canvasTest.getContext('webgl2') || canvasTest.getContext('webgl');
  if (!gl) throw new Error('WebGL indisponível neste dispositivo');

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  return renderer;
}
