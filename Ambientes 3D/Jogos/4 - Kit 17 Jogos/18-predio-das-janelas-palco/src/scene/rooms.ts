/**
 * As seis salas (palcos) do Prédio das Janelas-Palco.
 *
 * Cada sala é uma caixa atrás do vão: piso de tábuas, parede de fundo com
 * vinheta (mais escura nos cantos), poça de luz quente no piso, mobiliário da
 * ação e o boneco articulado executando a pose-chave.
 *
 * O interior é iluminado por emissivo + poça de luz + uma luz pontual **sem
 * sombra** por sala (6 luzes sem shadow map — não custam shadow maps).
 */
import * as THREE from 'three';
import type { MapaAtributos, PalcoDef, PalcoId } from '../game/types.ts';
import { PALCOS } from '../game/content.ts';
import { colunaX, windowBottom } from './building.ts';
import { criarBoneco, type BonecoHandle } from './dolls.ts';
import { paredeInterna, pisoInterno, luzQuentePool, type Materiais } from './materials.ts';
import {
  criarAlpendre,
  criarGato,
  type GatoHandle,
} from './cat.ts';
import {
  criarBaqueta,
  criarCadeira,
  criarCama,
  criarCachorro,
  criarColher,
  criarEscova,
  criarFogao,
  criarLivro,
  criarPanela,
  criarRegador,
  criarTambor,
  criarTapete,
  criarVaso,
} from './props.ts';

const JANELA_L = 1.15;
const PROF = 0.8; // profundidade da sala (do fundo até o peitoril)
const Z_FUNDO = -0.42;

export interface SalaHandle {
  palcoId: PalcoId;
  grupo: THREE.Group;
  boneco: BonecoHandle;
  luz: THREE.PointLight;
  parede: THREE.Mesh;
  pool: THREE.Mesh;
  atualizar(dt: number): void;
}

export interface SalasHandle {
  grupo: THREE.Group;
  salas: Record<PalcoId, SalaHandle>;
  gato: GatoHandle;
  alpendre: THREE.Group;
  setAtributos(mapa: MapaAtributos): void;
  atualizar(dt: number): void;
}

function caixa(
  p: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = false;
  m.receiveShadow = true;
  p.add(m);
  return m;
}

/** Constrói a casca da sala (piso, paredes, poça de luz). */
function construirCasca(
  parent: THREE.Object3D,
  palco: PalcoDef,
  mats: Materiais,
): { parede: THREE.Mesh; pool: THREE.Mesh; luz: THREE.PointLight } {
  const pisoMat = pisoInterno(palco.piso);
  const paredeMat = paredeInterna(palco.parede);

  // Piso de tábuas.
  caixa(parent, pisoMat, JANELA_L + 0.06, 0.04, PROF, 0, -0.02, Z_FUNDO + PROF / 2 + 0.02);
  // Parede de fundo.
  const parede = caixa(parent, paredeMat, JANELA_L + 0.06, 1.2, 0.06, 0, 0.56, Z_FUNDO);
  parede.receiveShadow = true;
  // Paredes laterais (dá profundidade ao recorte).
  for (const x of [-(JANELA_L / 2 + 0.03), JANELA_L / 2 + 0.03]) {
    caixa(parent, paredeMat, 0.06, 1.2, PROF, x, 0.56, Z_FUNDO + PROF / 2 + 0.02);
  }
  // Rodapé de madeira.
  caixa(parent, mats.madeiraClara, JANELA_L + 0.06, 0.05, 0.03, 0, 0.02, Z_FUNDO + 0.05);

  // Poça de luz quente no piso.
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.72), luzQuentePool());
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.006, Z_FUNDO + PROF / 2 + 0.02);
  pool.renderOrder = 2;
  parent.add(pool);

  // Luz pontual interna (sem sombra).
  const luz = new THREE.PointLight(new THREE.Color('#ffc27a'), 0.55, 1.6, 2);
  luz.position.set(0, 0.62, Z_FUNDO + 0.42);
  parent.add(luz);

  return { parede, pool, luz };
}

/** Monta o conteúdo de cada palco (mobiliário + boneco + objeto da ação). */
function construirConteudo(
  sala: THREE.Group,
  palco: PalcoDef,
  mats: Materiais,
  boneco: BonecoHandle,
  extras: { gotas?: THREE.Object3D[] },
): void {
  const b = boneco;
  switch (palco.acao.id) {
    case 'dormir': {
      const cama = criarCama(mats);
      cama.position.set(0.02, 0, -0.06);
      sala.add(cama);
      b.root.position.set(0.02, 0.2, -0.04);
      b.root.rotation.x = -Math.PI / 2; // deitado, cabeça para o fundo
      b.root.rotation.y = Math.PI / 2;
      break;
    }
    case 'ler': {
      const cadeira = criarCadeira(mats);
      cadeira.position.set(0.0, 0, -0.14);
      sala.add(cadeira);
      b.root.position.set(0.0, 0.17, -0.1);
      const livro = criarLivro(mats);
      livro.position.set(0.055, -0.035, 0.045);
      livro.rotation.set(-1.15, 0.15, -0.18);
      b.maoE.add(livro);
      break;
    }
    case 'tambor': {
      const tambor = criarTambor(mats);
      tambor.position.set(0.02, 0, 0.16);
      sala.add(tambor);
      b.root.position.set(0.0, 0, 0.0);
      const baquetaE = criarBaqueta(mats);
      baquetaE.position.set(-0.02, -0.02, 0.05);
      baquetaE.rotation.set(0, 0, 0.2);
      b.maoE.add(baquetaE);
      const baquetaD = criarBaqueta(mats);
      baquetaD.position.set(-0.02, -0.02, 0.05);
      baquetaD.rotation.set(0, 0, -0.2);
      b.maoD.add(baquetaD);
      break;
    }
    case 'regar': {
      const vaso = criarVaso(mats);
      vaso.position.set(0.24, 0, 0.02);
      sala.add(vaso);
      b.root.position.set(-0.12, 0, 0.02);
      const regador = criarRegador(mats);
      regador.position.set(0.04, -0.05, 0.05);
      regador.rotation.set(0, 0.2, -0.5);
      b.maoD.add(regador);
      // Gotas de água (ciclo determinístico).
      const gotas: THREE.Object3D[] = [];
      for (let i = 0; i < 5; i += 1) {
        const g = new THREE.Mesh(
          new THREE.SphereGeometry(0.008, 6, 5),
          new THREE.MeshBasicMaterial({ color: 0x9fd8ef, transparent: true, opacity: 0.75 }),
        );
        g.castShadow = false;
        sala.add(g);
        gotas.push(g);
      }
      extras.gotas = gotas;
      break;
    }
    case 'cozinhar': {
      const fogao = criarFogao(mats);
      fogao.position.set(0.16, 0, -0.06);
      fogao.rotation.y = -0.12;
      sala.add(fogao);
      const panela = criarPanela(mats);
      panela.position.set(0.095, 0.175, -0.05);
      sala.add(panela);
      b.root.position.set(-0.2, 0, 0.04);
      const colher = criarColher(mats);
      colher.position.set(0.03, -0.05, 0.03);
      colher.rotation.set(0, 0, -0.25);
      b.maoD.add(colher);
      break;
    }
    case 'escovar': {
      const tapete = criarTapete(mats);
      tapete.position.set(0.16, 0, 0.08);
      sala.add(tapete);
      const cachorro = criarCachorro(mats);
      cachorro.position.set(0.2, 0.01, 0.04);
      cachorro.rotation.y = -0.35;
      sala.add(cachorro);
      b.root.position.set(-0.16, 0, 0.08);
      b.root.rotation.y = 0.5;
      const escova = criarEscova(mats);
      escova.position.set(0.05, -0.06, 0.04);
      escova.rotation.set(0, 0, -0.6);
      b.maoD.add(escova);
      break;
    }
  }
}

/** Monta as seis salas + o gato da base. */
export function construirSalas(mats: Materiais, atributos: MapaAtributos): SalasHandle {
  const grupo = new THREE.Group();
  grupo.name = 'salas';

  const salas = {} as Record<PalcoId, SalaHandle>;
  const extrasPorPalco: Record<string, { gotas?: THREE.Object3D[] }> = {};

  for (const palco of PALCOS) {
    const sala = new THREE.Group();
    sala.name = `sala-${palco.id}`;
    sala.position.set(colunaX(palco.coluna), windowBottom(palco.nivel) - 0.03, 0);
    grupo.add(sala);

    const casca = construirCasca(sala, palco, mats);
    const boneco = criarBoneco(palco.acao.id, atributos[palco.id].camisa);
    sala.add(boneco.root);

    const extras: { gotas?: THREE.Object3D[] } = {};
    construirConteudo(sala, palco, mats, boneco, extras);
    extrasPorPalco[palco.id] = extras;

    salas[palco.id] = {
      palcoId: palco.id,
      grupo: sala,
      boneco,
      luz: casca.luz,
      parede: casca.parede,
      pool: casca.pool,
      atualizar: (dt: number) => {
        const ciclo = Math.max(0.5, palco.ciclo);
        const fase = (performance.now() / 1000 / ciclo) % 1;
        boneco.atualizar(fase);
        // Gotas de água do regador.
        if (extras.gotas) {
          extras.gotas.forEach((g, i) => {
            const t = (fase * 2 + i / extras.gotas!.length) % 1;
            g.position.set(0.06 + i * 0.004, 0.42 - t * 0.32, 0.1);
            g.scale.setScalar(0.6 + (1 - t) * 0.8);
          });
        }
        void dt;
      },
    };
  }

  // Gato + alpendre na base, à esquerda do prédio.
  const alpendre = criarAlpendre(mats);
  alpendre.position.set(-1.98, 0.32, 0.42);
  alpendre.rotation.y = 0.22;
  grupo.add(alpendre);

  const gato = criarGato(mats);
  gato.grupo.position.set(-1.93, 0.34, 0.3);
  gato.grupo.rotation.y = 0.6;
  grupo.add(gato.grupo);

  return {
    grupo,
    salas,
    gato,
    alpendre,
    setAtributos(mapa: MapaAtributos) {
      for (const palco of PALCOS) {
        const attrs = mapa[palco.id];
        salas[palco.id].boneco.setCamisa(attrs.camisa);
        salas[palco.id].luz.intensity = 0.45 * attrs.luzInterna;
        const paredeMat = salas[palco.id].parede.material as unknown as { emissiveIntensity: number };
        paredeMat.emissiveIntensity = 0.06 + 0.1 * attrs.luzInterna;
        const poolMat = salas[palco.id].pool.material as unknown as { opacity: number };
        poolMat.opacity = 0.3 + 0.22 * attrs.luzInterna;
      }
    },
    atualizar(dt: number) {
      for (const palco of PALCOS) salas[palco.id].atualizar(dt);
      gato.atualizar((performance.now() / 1000 / 5) % 1);
    },
  };
}
