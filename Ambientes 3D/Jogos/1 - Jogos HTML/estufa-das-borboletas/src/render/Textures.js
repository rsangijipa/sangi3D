/**
 * Gerador procedural reproduzível de texturas PBR e padrões anatômicos de asas.
 * Todas as texturas são registradas para descarte limpo ao encerrar.
 */

import * as THREE from 'three';
import { createRng } from '../sim/EcosystemSimulation.js';
import { BUTTERFLY_SPECIES } from '../data/species.js';

const NIVEL = (typeof window !== 'undefined' && window.S3D && window.S3D.nivel) || 'alto';
// Fator de resolução das texturas; o desenho usa coordenadas lógicas fixas
const SURFACE_SCALE = { leve: 0.5, ultra: 2 }[NIVEL] ?? 1;
const WING_SCALE = { leve: 0.5, ultra: 2 }[NIVEL] ?? 1;

export class TextureLibrary {
  constructor(renderer) {
    this.maxAnisotropy = renderer ? Math.min(NIVEL === 'ultra' ? 16 : 4, renderer.capabilities.getMaxAnisotropy()) : 1;
    this.cache = new Map();
    this.textures = [];
  }

  track(tex) {
    this.textures.push(tex);
    return tex;
  }

  getSurface(kind) {
    if (this.cache.has(kind)) return this.cache.get(kind);
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size * SURFACE_SCALE;
    const ctx = c.getContext('2d');
    ctx.scale(SURFACE_SCALE, SURFACE_SCALE);
    const r = createRng(9921 + kind.length * 137);

    const bases = {
      soil: '#3d3126',
      wood: '#8b6946',
      stone: '#8f8d7d',
      moss: '#466439',
      metal: '#3b4e45',
      bark: '#4f3d2e'
    };
    ctx.fillStyle = bases[kind] || '#777777';
    ctx.fillRect(0, 0, size, size);

    const count = kind === 'wood' ? 4500 : 9000;
    for (let i = 0; i < count; i++) {
      const x = r() * size;
      const y = r() * size;
      const light = r() > 0.48;
      if (kind === 'wood') {
        ctx.fillStyle = light ? `rgba(218,185,142,${r() * 0.14})` : `rgba(38,24,14,${r() * 0.18})`;
        ctx.fillRect(x, y, r() * 34 + 4, r() * 1.6 + 0.5);
      } else if (kind === 'moss') {
        ctx.fillStyle = light ? `rgba(128,176,84,${r() * 0.25})` : `rgba(28,48,22,${r() * 0.28})`;
        ctx.beginPath();
        ctx.arc(x, y, r() * 3.5 + 0.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'metal') {
        ctx.fillStyle = light ? `rgba(140,165,152,${r() * 0.08})` : `rgba(92,58,38,${r() * 0.12})`; // leve oxidação
        ctx.fillRect(x, y, r() * 5 + 1, r() * 5 + 1);
      } else if (kind === 'bark') {
        ctx.fillStyle = light ? `rgba(130,108,85,${r() * 0.2})` : `rgba(22,16,12,${r() * 0.3})`;
        ctx.fillRect(x, y, r() * 3 + 1, r() * 24 + 4);
      } else {
        ctx.fillStyle = light ? `rgba(225,210,180,${r() * 0.16})` : `rgba(22,20,16,${r() * 0.22})`;
        ctx.fillRect(x, y, r() * 4 + 1, r() * 4 + 1);
      }
    }

    if (kind === 'wood') {
      for (let i = 0; i < 42; i++) {
        ctx.strokeStyle = 'rgba(65,42,24,0.22)';
        ctx.lineWidth = 1 + r() * 1.4;
        ctx.beginPath();
        const y = r() * size;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(85, y + (r() - 0.5) * 14, 170, y + (r() - 0.5) * 14, size, y);
        ctx.stroke();
      }
    } else if (kind === 'stone') {
      ctx.strokeStyle = 'rgba(42,46,38,0.22)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        const sx = r() * size;
        const sy = r() * size;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (r() - 0.5) * 60, sy + (r() - 0.5) * 60);
        ctx.stroke();
      }
    }

    // Grão fino extra em ultra (gerador próprio: não altera o desenho base)
    if (NIVEL === 'ultra') {
      const fine = createRng(5501 + kind.length * 31);
      for (let i = 0; i < 16000; i++) {
        ctx.fillStyle = fine() > 0.5 ? 'rgba(255,245,220,0.07)' : 'rgba(10,8,6,0.09)';
        ctx.fillRect(fine() * size, fine() * size, 0.5 + fine(), 0.5 + fine());
      }
    }

    const tex = this.track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = this.maxAnisotropy;
    this.cache.set(kind, tex);
    return tex;
  }

  getGlassCondensationTexture() {
    if (this.cache.has('glassCond')) return this.cache.get('glassCond');
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const r = createRng(7712);

    ctx.clearRect(0, 0, size, size);
    // Condensação suave nas bordas + gotículas esparsas
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.25, size / 2, size / 2, size * 0.65);
    grad.addColorStop(0, 'rgba(220,240,235,0.04)');
    grad.addColorStop(1, 'rgba(220,240,235,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 240; i++) {
      const x = r() * size;
      const y = r() * size;
      ctx.fillStyle = `rgba(235,248,245,${0.08 + r() * 0.18})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.7 + r() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = this.track(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    this.cache.set('glassCond', tex);
    return tex;
  }

  getLeafTexture() {
    if (this.cache.has('leaf')) return this.cache.get('leaf');
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size * SURFACE_SCALE;
    const ctx = c.getContext('2d');
    ctx.scale(SURFACE_SCALE, SURFACE_SCALE);
    ctx.fillStyle = '#c8d6bc';
    ctx.fillRect(0, 0, size, size);

    // Nervura central e nervuras secundárias pinadas
    ctx.strokeStyle = 'rgba(235,244,210,0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(size / 2, size);
    ctx.lineTo(size / 2, 6);
    ctx.stroke();

    ctx.lineWidth = 1.8;
    for (let i = 1; i <= 8; i++) {
      const y = size - i * 28;
      ctx.beginPath();
      ctx.moveTo(size / 2, y);
      ctx.quadraticCurveTo(size * 0.25, y - 10, 14, y - 28);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(size / 2, y);
      ctx.quadraticCurveTo(size * 0.75, y - 10, size - 14, y - 28);
      ctx.stroke();
    }

    const tex = this.track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.cache.set('leaf', tex);
    return tex;
  }

  /**
   * Gera textura de asa anterior + posterior (metade esquerda/direita) para cada uma das 8 espécies.
   * Inclui nervuras, célula discal, máculas e microtextura simulada de escamas.
   */
  getWingTexture(speciesId, part = 'fore') {
    const key = `wing_${speciesId}_${part}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const sp = BUTTERFLY_SPECIES[speciesId] || BUTTERFLY_SPECIES.monarch;
    const pal = sp.palette;
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size * WING_SCALE;
    const ctx = c.getContext('2d');
    ctx.scale(WING_SCALE, WING_SCALE);
    const r = createRng(speciesId.length * 997 + (part === 'fore' ? 11 : 37));

    ctx.clearRect(0, 0, size, size);
    ctx.save();

    // Silhueta anatômica separada para asa anterior (fore) e posterior (hind)
    ctx.beginPath();
    if (part === 'fore') {
      ctx.moveTo(20, 420);
      ctx.bezierCurveTo(60, 140, 240, 28, 468, 52);
      ctx.bezierCurveTo(506, 120, 475, 290, 405, 385);
      ctx.bezierCurveTo(280, 435, 130, 445, 20, 420);
    } else {
      ctx.moveTo(22, 110);
      ctx.bezierCurveTo(180, 75, 390, 95, 430, 210);
      if (speciesId === 'papilio') {
        // Cauda característica de Papilio thoas
        ctx.bezierCurveTo(445, 300, 395, 385, 370, 420);
        ctx.lineTo(420, 492);
        ctx.lineTo(355, 488);
        ctx.lineTo(325, 422);
      } else {
        ctx.bezierCurveTo(435, 330, 345, 440, 225, 455);
      }
      ctx.bezierCurveTo(115, 455, 36, 330, 22, 110);
    }
    ctx.closePath();
    ctx.clip();

    // Fundo da asa (ou membrana translúcida para Greta oto)
    if (pal.transparency > 0.5) {
      ctx.fillStyle = 'rgba(235, 244, 242, 0.18)';
      ctx.fillRect(0, 0, size, size);
      // Borda âmbar-marrom característica de Greta oto
      ctx.lineWidth = 46;
      ctx.strokeStyle = pal.base;
      ctx.stroke();
      ctx.lineWidth = 22;
      ctx.strokeStyle = pal.vein;
      ctx.stroke();
    } else {
      const grad = ctx.createRadialGradient(80, part === 'fore' ? 350 : 180, 25, 260, 250, 380);
      grad.addColorStop(0, pal.accent);
      grad.addColorStop(0.62, pal.base);
      grad.addColorStop(1, pal.vein);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    // Padrões específicos por espécie
    if (speciesId === 'heliconius') {
      if (part === 'fore') {
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.ellipse(275, 225, 130, 56, -0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pal.spots;
        ctx.beginPath();
        ctx.rect(30, 175, 360, 48);
        ctx.fill();
      }
    } else if (speciesId === 'papilio') {
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      if (part === 'fore') {
        ctx.moveTo(60, 390);
        ctx.lineTo(445, 95);
        ctx.lineTo(470, 155);
        ctx.lineTo(135, 425);
      } else {
        ctx.rect(40, 145, 360, 72);
      }
      ctx.fill();
    } else if (speciesId === 'morpho') {
      // Faixa escura submarginal
      ctx.lineWidth = 48;
      ctx.strokeStyle = pal.vein;
      ctx.stroke();
    } else if (speciesId === 'caligo') {
      // Ocelo discreto + faixa azul-acinzentada
      ctx.fillStyle = 'rgba(115, 138, 185, 0.55)';
      ctx.beginPath();
      ctx.ellipse(240, 240, 150, 110, 0.2, 0, Math.PI * 2);
      ctx.fill();
      if (part === 'hind') {
        ctx.fillStyle = '#1b1713';
        ctx.beginPath();
        ctx.arc(250, 275, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = pal.spots;
        ctx.lineWidth = 10;
        ctx.stroke();
      }
    }

    // Nervuras anatômicas irradiando da base da asa
    ctx.strokeStyle = pal.vein;
    ctx.lineWidth = pal.transparency > 0.5 ? 6 : 8;
    const originY = part === 'fore' ? 395 : 145;
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      ctx.beginPath();
      ctx.moveTo(24, originY);
      const endX = 240 + Math.sin(t * Math.PI) * 230;
      const endY = part === 'fore' ? 60 + t * 340 : 100 + t * 340;
      ctx.quadraticCurveTo(180, originY * 0.6 + endY * 0.4, endX, endY);
      ctx.stroke();
    }

    // Máculas marginais
    if (pal.spots && speciesId !== 'dryas') {
      ctx.fillStyle = pal.spots;
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.5) / 9;
        const sx = part === 'fore' ? 425 + Math.sin(t * 2) * 35 : 350 - t * 140;
        const sy = part === 'fore' ? 75 + t * 290 : 165 + t * 240;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 8.5, 6.5, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Microtextura simulada de escamas (pontilhado fino)
    if (pal.transparency < 0.5) {
      for (let i = 0; i < 3200; i++) {
        const x = r() * size;
        const y = r() * size;
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
        ctx.fillRect(x, y, 2, 3);
      }
    }

    ctx.restore();
    const tex = this.track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.cache.set(key, tex);
    return tex;
  }

  dispose() {
    for (const t of this.textures) t.dispose();
    this.textures.length = 0;
    this.cache.clear();
  }
}
