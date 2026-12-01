/**
 * Cena 3D do Prédio das Janelas-Palco — API pública.
 *
 * Contrato (CONTRATO.md): `createScene(container, { atributos })` devolve a
 * `SceneHandle` com alvos clicáveis, cortinas, foco de câmera, destaque,
 * animação determinística e descarte. O renderer é o `WebGPURenderer` do kit
 * (`shared/webgpu-tsl.ts`); sem WebGPU a criação **falha** para que o `main.ts`
 * mostre a tela explicativa (fallback WebGL2 nunca é silencioso).
 */
import * as THREE from 'three';
import { createStudioRenderer, type StudioRendererHandle } from '../../../shared/webgpu-tsl.ts';
import { disposeObject3D } from '../../../shared/geometry.ts';
import type { AlvoId, MapaAtributos, PalcoId } from '../game/types.ts';
import { PALCOS, PALCO_BY_ID } from '../game/content.ts';
import { criarMateriais, type Materiais } from './materials.ts';
import { construirPredio, type Predio } from './building.ts';
import { construirSalas, type SalasHandle } from './rooms.ts';
import { criarIluminacao, type Iluminacao } from './lighting.ts';

export interface SceneHandle {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly alvos: Map<AlvoId, THREE.Object3D>;
  aplicarAtributos(mapa: MapaAtributos): void;
  setCortinas(abertas: boolean): void;
  setCortina(palcoId: PalcoId, aberta: boolean): void;
  estaFocando(): boolean;
  focar(alvo: AlvoId | null, animado?: boolean): void;
  destacar(alvo: AlvoId | null): void;
  atualizar(dt: number): void;
  redimensionar(w: number, h: number): void;
  alvoEm(x: number, y: number): AlvoId | null;
  /** Renderiza um quadro (chamado pelo loop único do main.ts). */
  render(): void;
  dispose(): void;
}

export interface SceneOptions {
  atributos: MapaAtributos;
  /** Disparado quando o dispositivo WebGPU é perdido. */
  aoPerderDispositivo?: () => void;
  movimentoReduzido?: boolean;
}

const FOV = 22;
const DIR_CAMERA = new THREE.Vector3(0.32, 0.28, 1).normalize();
const CENTRO_CENA = new THREE.Vector3(0, 2.34, 0);
const MARGEM = 1.26; // folga para a silhueta inteira caber no quadro

export async function createScene(
  container: HTMLElement,
  opts: SceneOptions,
): Promise<SceneHandle> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
    throw new Error('SEM_WEBGPU: este navegador não expõe WebGPU.');
  }

  const studio: StudioRendererHandle = await createStudioRenderer(container, {
    toneMappingExposure: 1.06,
    initialQuality: 'AUTO',
  });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e2d7c3');
  scene.fog = new THREE.Fog(new THREE.Color('#e2d7c3'), 16, 34);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);

  const mats: Materiais = criarMateriais();
  const predio: Predio = construirPredio(mats);
  scene.add(predio.grupo);

  const salas: SalasHandle = construirSalas(mats, opts.atributos);
  scene.add(salas.grupo);

  const luz: Iluminacao = criarIluminacao(scene, studio.renderer);

  // --- Enquadramento padrão (silhueta inteira com folga) ---
  const lookAtual = new THREE.Vector3();
  const lookAlvo = new THREE.Vector3();
  const posAlvo = new THREE.Vector3();
  let focando = false;

  const distanciaPadrao = (aspect: number): number => {
    const altura = 4.78;
    const largura = 4.9;
    const t = Math.tan((FOV * Math.PI) / 360);
    const dH = altura / 2 / t;
    const dW = largura / 2 / (t * Math.max(0.4, aspect));
    return Math.max(dH, dW) * MARGEM;
  };

  const aplicarEnquadramentoPadrao = (aspect: number, imediato = false): void => {
    const d = distanciaPadrao(aspect);
    lookAlvo.copy(CENTRO_CENA);
    posAlvo.copy(CENTRO_CENA).addScaledVector(DIR_CAMERA, d);
    if (imediato) {
      lookAtual.copy(lookAlvo);
      camera.position.copy(posAlvo);
      camera.lookAt(lookAtual);
    }
  };

  const tamanho = () => ({
    w: Math.max(1, container.clientWidth),
    h: Math.max(1, container.clientHeight),
  });

  const { w, h } = tamanho();
  let larguraAtual = w;
  let alturaAtual = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  aplicarEnquadramentoPadrao(camera.aspect, true);
  studio.setSize(w, h);

  // --- Alvos clicáveis ---
  const alvos = new Map<AlvoId, THREE.Object3D>();
  for (const palco of PALCOS) {
    const proxy = predio.alvos.get(palco.id);
    if (proxy) alvos.set(palco.id, proxy);
  }
  alvos.set('gato', salas.gato.proxy);

  // --- Destaques ---
  let destacado: AlvoId | null = null;
  const opacidadeDestaque = new Map<AlvoId, number>();
  const setarOpacidade = (alvo: AlvoId, valor: number): void => {
    opacidadeDestaque.set(alvo, valor);
    if (alvo === 'gato') return;
    const mesh = predio.destaques.get(alvo as PalcoId) as THREE.Mesh | undefined;
    if (mesh) (mesh.material as unknown as { opacity: number }).opacity = valor;
  };
  for (const palco of PALCOS) setarOpacidade(palco.id, 0);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  const handle: SceneHandle = {
    scene,
    camera,
    alvos,

    aplicarAtributos(mapa: MapaAtributos) {
      salas.setAtributos(mapa);
      for (const palco of PALCOS) {
        const attrs = mapa[palco.id];
        predio.cortinas.get(palco.id)?.setCor(attrs.cortina);
      }
    },

    setCortinas(abertas: boolean) {
      for (const controlador of predio.cortinas.values()) controlador.setAberta(abertas);
    },

    setCortina(palcoId: PalcoId, aberta: boolean) {
      predio.cortinas.get(palcoId)?.setAberta(aberta);
    },

    estaFocando() {
      return focando;
    },

    focar(alvo: AlvoId | null, animado = true) {
      focando = alvo !== null;
      if (alvo === null) {
        const aspect = camera.aspect;
        const d = distanciaPadrao(aspect);
        lookAlvo.copy(CENTRO_CENA);
        posAlvo.copy(CENTRO_CENA).addScaledVector(DIR_CAMERA, d);
        if (!animado) {
          lookAtual.copy(lookAlvo);
          camera.position.copy(posAlvo);
          camera.lookAt(lookAtual);
        }
        return;
      }
      if (alvo === 'gato') {
        lookAlvo.copy(salas.gato.grupo.position).add(new THREE.Vector3(0, 0.16, 0));
        posAlvo.copy(lookAlvo).addScaledVector(DIR_CAMERA, 1.9).add(new THREE.Vector3(0, 0.35, 0));
        return;
      }
      const palco = PALCO_BY_ID[alvo];
      const x = (palco.coluna === 0 ? -1 : 1) * 0.725;
      const y = 0.47 + palco.nivel * 1.38 + 0.51;
      lookAlvo.set(x, y, 0.45);
      posAlvo.copy(lookAlvo).addScaledVector(DIR_CAMERA, 2.35).add(new THREE.Vector3(0, 0.12, 0));
    },

    destacar(alvo: AlvoId | null) {
      destacado = alvo;
    },

    atualizar(dt: number) {
      // Cortinas.
      for (const controlador of predio.cortinas.values()) controlador.atualizar(dt);
      // Salas (bonecos, gotas, luz).
      salas.atualizar(dt);
      // Destaques com suavização.
      for (const palco of PALCOS) {
        const atual = opacidadeDestaque.get(palco.id) ?? 0;
        const alvoValor = destacado === palco.id ? 0.32 : 0;
        const novo = atual + (alvoValor - atual) * Math.min(1, dt * 8);
        setarOpacidade(palco.id, novo);
      }
      // Câmera: interpolação suave até o destino.
      const k = Math.min(1, dt * 4.5);
      camera.position.lerp(posAlvo, k);
      lookAtual.lerp(lookAlvo, k);
      camera.lookAt(lookAtual);
    },

    redimensionar(novaW: number, novaH: number) {
      const w = Math.max(1, Math.round(novaW));
      const h = Math.max(1, Math.round(novaH));
      if (w === larguraAtual && h === alturaAtual) return;
      larguraAtual = w;
      alturaAtual = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      studio.setSize(w, h);
      if (!focando) aplicarEnquadramentoPadrao(camera.aspect);
    },

    alvoEm(x: number, y: number): AlvoId | null {
      const canvas = studio.canvas;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      ndc.x = ((x - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((y - rect.top) / rect.height) * 2 + 1;
      scene.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      const candidatos = [...alvos.values()].filter((o) => o.visible);
      const hits = raycaster.intersectObjects(candidatos, false);
      for (const hit of hits) {
        const alvo = hit.object.userData.alvo as AlvoId | undefined;
        if (alvo) return alvo;
      }
      return null;
    },

    render() {
      studio.render(scene, camera);
    },

    dispose() {
      luz.dispose();
      disposeObject3D(scene);
      studio.dispose();
    },
  };

  // Perda de dispositivo: pausa + aviso (tratado pelo main.ts).
  studio.renderer.onDeviceLost = () => {
    opts.aoPerderDispositivo?.();
  };

  // Compila os shaders antes do primeiro quadro.
  await studio.renderer.compileAsync(scene, camera);

  return handle;
}
