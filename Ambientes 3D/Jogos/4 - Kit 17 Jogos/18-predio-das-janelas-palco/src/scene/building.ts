/**
 * Prédio das Janelas-Palco — casca arquitetônica.
 *
 * Constrói a base de madeira (plinto) sobre o piso de estúdio, a fachada de
 * madeira pintada com 3 níveis × 2 janelas, cornija, peitoris/caixilhos com spill
 * quente, as cortinas de tecido com pregas reais e os proxies de clique de cada
 * palco. O alpendre do gato é construído em `cat.ts`.
 *
 * Sistema de coordenadas local do grupo:
 *   y = 0 no piso do estúdio, sobe para os níveis; x para os lados; z para frente (+z = fachada).
 */
import * as THREE from 'three';
import { addMesh } from '../../../shared/geometry.ts';
import type { PalcoDef, PalcoId } from '../game/types.ts';
import { PALCOS } from '../game/content.ts';
import { madeiraPintada, madeiraBase, tecidoCortina, destacavel } from './materials.ts';
import type { Materiais } from './materials.ts';

export interface PredioMetrics {
  windowW: number;
  windowH: number;
  mullion: number;
  sideMargin: number;
  floorBand: number;
  corniceH: number;
  plinthH: number;
  levelPitch: number;
  bodyH: number;
  buildingWidth: number;
  buildingDepth: number;
  plinthWidth: number;
  plinthDepth: number;
  bodyTopY: number;
  /** Altura total da silhueta acima do piso do estúdio (topo da cornija). */
  topY: number;
}

const windowW = 1.15;
const windowH = 1.02;
const mullion = 0.3;
const sideMargin = 0.3;
const floorBand = 0.36;
const corniceH = 0.26;
const plinthH = 0.32;
const levelPitch = windowH + floorBand; // 1.38
const bodyH = 3 * levelPitch; // 4.14
const buildingWidth = 2 * windowW + mullion + 2 * sideMargin; // 3.20
const buildingDepth = 1.0;
const plinthWidth = 4.6;
const plinthDepth = 2.0;
const bodyTopY = plinthH + bodyH; // 4.46
const topY = bodyTopY + corniceH; // 4.72

export const METRICS: PredioMetrics = {
  windowW,
  windowH,
  mullion,
  sideMargin,
  floorBand,
  corniceH,
  plinthH,
  levelPitch,
  bodyH,
  buildingWidth,
  buildingDepth,
  plinthWidth,
  plinthDepth,
  bodyTopY,
  topY,
};

/** X central (local) de uma coluna de janela. coluna 0 = esquerda na câmera padrão. */
export function colunaX(coluna: 0 | 1): number {
  const off = windowW / 2 + mullion / 2; // 0.725
  return coluna === 0 ? -off : off;
}

/** Y local da base (peitoril) da janela de um nível. */
export function windowBottom(nivel: 0 | 1 | 2): number {
  return plinthH + nivel * levelPitch + floorBand / 2; // 0.50 + n*1.38
}

/** Y local do centro da janela de um nível. */
export function windowCenterY(nivel: 0 | 1 | 2): number {
  return windowBottom(nivel) + windowH / 2;
}

export interface Abertura {
  palcoId: PalcoId;
  /** Centro do vão (coordenadas locais do grupo do prédio). */
  centro: THREE.Vector3;
  largura: number;
  altura: number;
}

export interface CortinaController {
  setAberta(a: boolean): void;
  setCor(hex: string): void;
  atualizar(dt: number): void;
}

export interface Predio {
  grupo: THREE.Group;
  aberturas: Record<PalcoId, Abertura>;
  /** Proxies invisíveis de clique (raycast acontece só contra estes). */
  alvos: Map<PalcoId, THREE.Object3D>;
  destaques: Map<PalcoId, THREE.Object3D>;
  cortinas: Map<PalcoId, CortinaController>;
}

/** Geometria de cortina com pregas reais (deslocamento senoidal em z). */
export function criarCortinaGeometria(w: number, h: number, folds = 5, amp = 0.035): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, h, folds * 2, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = x / w; // -0.5..0.5
    const altura = y / h + 0.5; // 0 base, 1 topo
    const dobra = Math.sin(u * Math.PI * folds * 2) * amp * (0.55 + altura * 0.45);
    pos.setZ(i, dobra);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function painel(
  parent: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  return addMesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, true, true);
}

/** Monta toda a casca do prédio e devolve os handles de cena. */
export function construirPredio(mats: Materiais): Predio {
  const grupo = new THREE.Group();
  grupo.name = 'predio';

  const zFront = buildingDepth / 2; // 0.5
  const t = 0.1; // espessura dos painéis de fachada
  const zPainel = zFront - t / 2; // 0.45

  // Paleta de madeira pintada (fixa, sRGB).
  const corTerracota = '#c2603f';
  const corPetroleo = '#2f5d63';
  const corMostarda = '#d8a33c';
  const corOliva = '#7d8a4a';

  const matFachada = madeiraPintada(corTerracota, { half: [buildingWidth / 2, 0.6, t / 2], wear: 0.14 });
  const matMullion = madeiraPintada(corPetroleo, { wear: 0.1 });
  const matCornija = madeiraPintada(corMostarda, { half: [(buildingWidth + 0.16) / 2, corniceH / 2, (buildingDepth + 0.16) / 2], wear: 0.18 });
  const matLateral = madeiraPintada(corOliva, { wear: 0.1 });

  // Caixilho/peitoril: madeira pintada + spill quente (emissivo).
  const matCaixilho = madeiraPintada(corMostarda, { wear: 0.12 });
  matCaixilho.emissive = new THREE.Color('#ffb066');
  matCaixilho.emissiveIntensity = 0.22;

  // ---- Plinto (base de madeira) ----
  painel(grupo, mats.base, plinthWidth, plinthH, plinthDepth, 0, plinthH / 2, 0);
  // Moldura superior do plinto (lambril).
  painel(grupo, mats.base, plinthWidth + 0.02, 0.05, plinthDepth + 0.02, 0, plinthH - 0.02, 0);

  // ---- Piso de estúdio ----
  const estudio = addMesh(
    grupo,
    new THREE.PlaneGeometry(40, 26),
    mats.estudio,
    0,
    0,
    0,
    false,
    true,
  );
  estudio.rotation.x = -Math.PI / 2;
  estudio.name = 'piso-estudio';

  // ---- Fachada frontal (painéis deixando os vãos abertos) ----
  const fy = plinthH + bodyH / 2; // centro vertical do corpo
  // Margens laterais
  painel(grupo, matFachada, sideMargin, bodyH, t, -(buildingWidth / 2 - sideMargin / 2), fy, zPainel);
  painel(grupo, matFachada, sideMargin, bodyH, t, buildingWidth / 2 - sideMargin / 2, fy, zPainel);
  // Pilar central
  painel(grupo, matMullion, mullion, bodyH, t, 0, fy, zPainel);

  // Faixas horizontais (abaixo, entre e acima dos vãos)
  const faixas: Array<[number, number]> = [
    [plinthH, windowBottom(0)],
    [windowBottom(0) + windowH, windowBottom(1)],
    [windowBottom(1) + windowH, windowBottom(2)],
    [windowBottom(2) + windowH, bodyTopY],
  ];
  for (const [y0, y1] of faixas) {
    painel(grupo, matFachada, buildingWidth, y1 - y0, t, 0, (y0 + y1) / 2, zPainel);
  }

  // ---- Paredes laterais e fundo ----
  painel(grupo, matLateral, 0.12, bodyH, buildingDepth, -(buildingWidth / 2 - 0.06), fy, 0);
  painel(grupo, matLateral, 0.12, bodyH, buildingDepth, buildingWidth / 2 - 0.06, fy, 0);
  painel(grupo, matLateral, buildingWidth, bodyH, 0.1, 0, fy, -buildingDepth / 2 + 0.05);

  // ---- Cornija (topo) ----
  painel(grupo, matCornija, buildingWidth + 0.16, corniceH, buildingDepth + 0.16, 0, bodyTopY + corniceH / 2, 0);
  painel(grupo, matCornija, buildingWidth + 0.26, 0.06, buildingDepth + 0.26, 0, bodyTopY + 0.03, 0);

  // ---- Vãos: peitoris, caixilhos, cortinas, proxies, destaques ----
  const aberturas = {} as Record<PalcoId, Abertura>;
  const alvos = new Map<PalcoId, THREE.Object3D>();
  const destaques = new Map<PalcoId, THREE.Object3D>();
  const cortinas = new Map<PalcoId, CortinaController>();

  for (const palco of PALCOS) {
    const cx = colunaX(palco.coluna);
    const cy = windowCenterY(palco.nivel);
    const yB = windowBottom(palco.nivel);

    aberturas[palco.id] = {
      palcoId: palco.id,
      centro: new THREE.Vector3(cx, cy, zFront),
      largura: windowW,
      altura: windowH,
    };

    // Peitoril espesso (degrau sob o vão), com spill quente.
    painel(grupo, matCaixilho, windowW + 0.18, 0.1, 0.26, cx, yB - 0.05, zFront + 0.05);
    // Lintel e ombreiras (caixilho).
    painel(grupo, matCaixilho, windowW + 0.18, 0.08, 0.16, cx, yB + windowH + 0.04, zFront + 0.02);
    painel(grupo, matCaixilho, 0.08, windowH + 0.16, 0.16, cx - windowW / 2 - 0.04, cy, zFront + 0.02);
    painel(grupo, matCaixilho, 0.08, windowH + 0.16, 0.16, cx + windowW / 2 + 0.04, cy, zFront + 0.02);

    // Cortinas (duas folhas com pregas reais).
    const cort = criarCortinas(grupo, palco, cx, cy, zFront - 0.06);
    cortinas.set(palco.id, cort);

    // Destaque: quadro aditivo logo atrás da cortina.
    const destaque = addMesh(
      grupo,
      new THREE.PlaneGeometry(windowW + 0.12, windowH + 0.12),
      destacavel(),
      cx,
      cy,
      zFront - 0.12,
      false,
      false,
    );
    destaques.set(palco.id, destaque);

    // Proxy invisível de clique cobrindo todo o vão.
    const proxy = addMesh(
      grupo,
      new THREE.PlaneGeometry(windowW, windowH),
      new THREE.MeshBasicMaterial(),
      cx,
      cy,
      zFront + 0.006,
      false,
      false,
    );
    proxy.visible = false;
    proxy.name = `proxy-${palco.id}`;
    proxy.userData.alvo = palco.id;
    alvos.set(palco.id, proxy);
  }

  return { grupo, aberturas, alvos, destaques, cortinas };
}

function criarCortinas(
  parent: THREE.Object3D,
  palco: PalcoDef,
  cx: number,
  cy: number,
  z: number,
): CortinaController {
  const root = new THREE.Group();
  root.position.set(cx, cy, z);
  parent.add(root);

  const mat = tecidoCortina(palco.cortina);
  const painelW = windowW * 0.58;
  const geo = criarCortinaGeometria(painelW, windowH * 1.02, 5, 0.035);

  const esquerda = new THREE.Mesh(geo, mat);
  const direita = new THREE.Mesh(geo, mat);
  for (const m of [esquerda, direita]) {
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  }

  let alvoAberta = 0; // 0 fechada, 1 aberta
  let atual = 0;

  const aplicar = () => {
    // Fechada: cobre metade cada; aberta: recolhida para fora do vão.
    const base = windowW * 0.24;
    const curso = windowW * 0.38;
    esquerda.position.x = -(base + atual * curso);
    direita.position.x = base + atual * curso;
    const s = 1 - atual * 0.06;
    esquerda.scale.set(1, s, 1);
    direita.scale.set(1, s, 1);
  };
  aplicar();

  return {
    setAberta(a: boolean) {
      alvoAberta = a ? 1 : 0;
    },
    setCor(hex: string) {
      mat.color.set(hex);
    },
    atualizar(dt: number) {
      if (Math.abs(alvoAberta - atual) < 0.0005) {
        if (atual !== alvoAberta) {
          atual = alvoAberta;
          aplicar();
        }
        return;
      }
      const vel = 2.4; // por segundo (determinístico)
      const passo = Math.sign(alvoAberta - atual) * Math.min(Math.abs(alvoAberta - atual), vel * dt);
      atual += passo;
      aplicar();
    },
  };
}
