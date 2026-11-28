import * as THREE from 'three';
import { WORKBENCH_Y } from '../world/FloristWorld.js';
import { CATALOG } from '../data/catalog.js';

// Sistema de composição floral com 11 modos, guias visuais 3D opcionais e assistente de harmonia cromática.
export class BouquetComposer {
  constructor(scene) {
    this.scene = scene;
    this.mode = 'espiral';
    this.assisted = true;
    this.showGuides = false;

    this.guideGroup = new THREE.Group();
    this.guideGroup.visible = false;
    this._buildGuides();
    this.scene.add(this.guideGroup);
  }

  _buildGuides() {
    const mat = new THREE.LineBasicMaterial({ color: '#d4ad55', transparent: true, opacity: 0.55 });
    const ringGeo = new THREE.RingGeometry(0.14, 0.144, 36);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#d4ad55', side: THREE.DoubleSide, transparent: true, opacity: 0.35 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, WORKBENCH_Y + 0.42, 0.22);

    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, WORKBENCH_Y + 0.05, 0.22),
      new THREE.Vector3(0, WORKBENCH_Y + 0.68, 0.22),
    ]);
    const axis = new THREE.Line(axisGeo, mat);
    this.guideGroup.add(ring, axis);
  }

  setMode(mode) {
    this.mode = mode;
  }

  setGuidesVisible(visible) {
    this.showGuides = Boolean(visible);
    this.guideGroup.visible = this.showGuides;
  }

  // Calcula posição e inclinação sugeridas para uma nova haste sem alterar as existentes
  suggestTransform(speciesId, existingCount) {
    const def = CATALOG.find((c) => c.id === speciesId) || CATALOG[0];
    const idx = existingCount;
    const goldenAngle = 2.3999632; // Ângulo áureo para distribuição orgânica
    const baseCenter = [0, WORKBENCH_Y + 0.03, 0.22];
    const ang = idx * goldenAngle;

    if (!this.assisted || this.mode === 'livre') {
      const spread = Math.min(0.06, idx * 0.004);
      return {
        position: [baseCenter[0] + Math.cos(ang) * spread, baseCenter[1], baseCenter[2] + Math.sin(ang) * spread],
        rotation: [(Math.random() - 0.5) * 0.25, ang, (Math.random() - 0.5) * 0.25],
        stemLength: def.defaultLength,
      };
    }

    switch (this.mode) {
      case 'espiral': {
        const ring = Math.min(0.045, 0.012 + Math.sqrt(idx) * 0.011);
        const tilt = Math.min(0.55, 0.08 + Math.sqrt(idx) * 0.11);
        return {
          position: [baseCenter[0] + Math.cos(ang) * ring, baseCenter[1], baseCenter[2] + Math.sin(ang) * ring],
          rotation: [tilt * Math.sin(ang), ang + 0.45, -tilt * Math.cos(ang)],
          stemLength: def.defaultLength * (0.94 + (idx % 3) * 0.04),
        };
      }
      case 'radial': {
        const tilt = 0.12 + (idx % 4) * 0.11;
        return {
          position: [baseCenter[0], baseCenter[1], baseCenter[2]],
          rotation: [Math.sin(ang) * tilt, ang, Math.cos(ang) * tilt],
          stemLength: def.defaultLength,
        };
      }
      case 'paralela': {
        const col = (idx % 5) - 2;
        const row = Math.floor(idx / 5) - 1;
        return {
          position: [baseCenter[0] + col * 0.032, baseCenter[1], baseCenter[2] + row * 0.032],
          rotation: [0.02, ang * 0.2, 0.02],
          stemLength: def.defaultLength * (0.88 + (idx % 3) * 0.08),
        };
      }
      case 'assimetrica': {
        const side = idx % 3 === 0 ? -0.18 : 0.34;
        return {
          position: [baseCenter[0] + Math.cos(ang) * 0.03, baseCenter[1], baseCenter[2] + Math.sin(ang) * 0.02],
          rotation: [0.14 * Math.sin(ang), ang, side],
          stemLength: def.defaultLength * (idx % 3 === 0 ? 1.12 : 0.84),
        };
      }
      case 'cascata': {
        const drop = idx > 2 ? 0.55 + (idx % 3) * 0.16 : 0.18;
        return {
          position: [baseCenter[0] + Math.cos(ang) * 0.025, baseCenter[1], baseCenter[2] + 0.02],
          rotation: [drop, ang * 0.3, Math.cos(ang) * 0.22],
          stemLength: def.defaultLength * 1.05,
        };
      }
      case 'circular': {
        const layer = Math.floor(idx / 6);
        const a = (idx % 6) * (Math.PI / 3) + layer * 0.4;
        const tilt = 0.12 + layer * 0.16;
        return {
          position: [baseCenter[0] + Math.cos(a) * 0.02, baseCenter[1], baseCenter[2] + Math.sin(a) * 0.02],
          rotation: [Math.sin(a) * tilt, a, Math.cos(a) * tilt],
          stemLength: def.defaultLength * (1.0 - layer * 0.06),
        };
      }
      case 'vertical':
        return {
          position: [baseCenter[0] + Math.cos(ang) * 0.018, baseCenter[1], baseCenter[2] + Math.sin(ang) * 0.018],
          rotation: [0.06 * Math.sin(ang), ang, 0.06 * Math.cos(ang)],
          stemLength: def.defaultLength * (1.14 - (idx % 4) * 0.08),
        };
      case 'horizontal':
        return {
          position: [baseCenter[0] + Math.cos(ang) * 0.04, baseCenter[1], baseCenter[2] + Math.sin(ang) * 0.02],
          rotation: [0.35 * Math.sin(ang), ang, 0.68 * Math.cos(ang)],
          stemLength: def.defaultLength * 0.72,
        };
      case 'escultural':
        return {
          position: [baseCenter[0] + Math.cos(ang) * 0.035, baseCenter[1], baseCenter[2] + Math.sin(ang) * 0.03],
          rotation: [0.22 * Math.sin(ang), ang, 0.38 * Math.cos(ang)],
          stemLength: def.defaultLength * (idx % 2 === 0 ? 1.15 : 0.78),
        };
      case 'ikebana': {
        // Shin (céu), Soe (homem), Hikae (terra)
        const presets = [
          { rot: [0.08, 0, 0.18], len: 1.28 },
          { rot: [0.15, 0.6, -0.45], len: 0.92 },
          { rot: [0.35, -0.4, 0.72], len: 0.62 },
        ];
        const p = presets[idx % 3];
        return {
          position: [baseCenter[0] + (idx % 3 - 1) * 0.02, baseCenter[1], baseCenter[2]],
          rotation: [...p.rot],
          stemLength: def.defaultLength * p.len,
        };
      }
      default:
        return { position: baseCenter, rotation: [0, ang, 0], stemLength: def.defaultLength };
    }
  }

  // Analisa harmonia cromática e equilíbrio visual das hastes atuais
  analyzeHarmony(entities) {
    if (!entities.length) {
      return {
        scheme: 'Aguardando flores',
        hues: [],
        balance: 'Adicione algumas hastes para receber sugestões de harmonia e equilíbrio.',
        suggestion: 'Experimente iniciar com 1 ponto focal e 2 hastes de folhagem.',
      };
    }

    const hues = entities.map((e) => {
      const hsl = {};
      new THREE.Color(e.color).getHSL(hsl);
      return { hue: Math.round(hsl.h * 360), sat: hsl.s, light: hsl.l, hex: e.color, name: e.def.nome };
    });

    const floralHues = hues.filter((_, i) => entities[i].def.grupo === 'flores').map((h) => h.hue);
    let scheme = 'Harmonia orgânica';
    let suggestion = 'A proporção entre folhagem e flores está agradável.';

    if (floralHues.length >= 2) {
      const minH = Math.min(...floralHues);
      const maxH = Math.max(...floralHues);
      const span = Math.min(maxH - minH, 360 - (maxH - minH));
      if (span < 28) {
        scheme = 'Monocromática';
        suggestion = 'Variações de abertura (botão e flor madura) reforçam a profundidade monocromática.';
      } else if (span < 75) {
        scheme = 'Cores análogas';
        suggestion = 'Transição cromática suave; folhagens prateadas (Eucalipto/Oliveira) equilibram o conjunto.';
      } else if (span > 140 && span < 210) {
        scheme = 'Cores complementares';
        suggestion = 'Contraste vibrante! Use uma flor neutra (Lisianthus ou Mosquitinho) para suavizar a transição.';
      } else {
        scheme = 'Tríade / Policromática';
        suggestion = 'Agrupe cores semelhantes em pequenas massas para criar um ponto focal claro.';
      }
    }

    const foliageCount = entities.filter((e) => e.def.grupo === 'folhas').length;
    const balance = foliageCount === 0
      ? 'Sem folhagem de base: considere adicionar Eucalipto ou Ruscus para dar respiro.'
      : `${entities.length} elementos (${foliageCount} folhagens).`;

    return { scheme, hues, balance, suggestion };
  }
}
