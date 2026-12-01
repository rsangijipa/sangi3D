export type QualityName = 'desktop' | 'mobile';

export interface QualityProfile {
  name: QualityName;
  /** Nós de junção ativos mantidos pela rede. */
  maxNodes: number;
  /** Vasos (arestas) simultâneos renderizados e simulados. */
  maxEdges: number;
  /** Frequência (Hz) com que a topologia do grafo é recalculada. */
  topologyHz: number;
  /** Frequência (Hz) com que a malha de tubos é reconstruída. */
  geometryHz: number;
  /** Amostras por vaso ao longo da curva. */
  tubeSamples: number;
  /** Segmentos radiais do tubo. */
  tubeRing: number;
  /** Teto de device pixel ratio. */
  dprCap: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Passes de pós-processamento além do render (0 = nenhum). */
  bloom: boolean;
  droplets: number;
  flakes: number;
  /** Semente determinística para reproduzir a mesma rede em cada captura. */
  seed: number;
}

const DESKTOP: QualityProfile = {
  name: 'desktop',
  maxNodes: 150,
  maxEdges: 150,
  topologyHz: 20,
  geometryHz: 10,
  tubeSamples: 13,
  tubeRing: 7,
  dprCap: 2,
  shadows: true,
  shadowMapSize: 2048,
  bloom: true,
  droplets: 110,
  flakes: 70,
  seed: 20261201,
};

const MOBILE: QualityProfile = {
  name: 'mobile',
  maxNodes: 60,
  maxEdges: 66,
  topologyHz: 6,
  geometryHz: 4,
  tubeSamples: 9,
  tubeRing: 5,
  dprCap: 1.5,
  shadows: true,
  shadowMapSize: 1024,
  bloom: false,
  droplets: 34,
  flakes: 26,
  seed: 20261201,
};

export function detectQuality(): QualityProfile {
  const coarse = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(pointer: coarse)').matches
    : false;
  const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1;
  const narrow = typeof window !== 'undefined' ? Math.min(window.innerWidth, window.innerHeight) < 640 : false;
  const uaMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const mobile = coarse || uaMobile || (touch && narrow);
  return mobile ? MOBILE : DESKTOP;
}

export { DESKTOP, MOBILE };
