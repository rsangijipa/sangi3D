import * as THREE from 'three';

/**
 * MaterialLibrary — Procedural PBR urban & architectural materials
 * with smooth interpolation between current deteriorated state (t=0)
 * and historical 1924 reconstruction (t=1).
 */
export class MaterialLibrary {
  constructor() {
    this.textures = [];
    this.materials = {};
    this.pairs = [];
    this._initTextures();
    this._initMaterials();
  }

  _makeCanvas(w, h, drawFn, { repeat = [1, 1], srgb = true } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    this.textures.push(tex);
    return tex;
  }

  _noise(ctx, w, h, alpha = 0.08, dark = true) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < d.length; i += 4) {
      const n = (rand() - 0.5) * 255 * alpha;
      const delta = dark ? -Math.abs(n) : n;
      d[i] = Math.max(0, Math.min(255, d[i] + delta));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + delta));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + delta));
    }
    ctx.putImageData(img, 0, 0);
  }

  _initTextures() {
    // 1. Peeling plaster over aged brick (decay)
    this.texPlasterDecay = this._makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#c5b89e';
      ctx.fillRect(0, 0, w, h);

      // Moisture & soot stains
      for (let i = 0; i < 18; i++) {
        const x = (i * 97) % w;
        const y = (i * 173) % h;
        const r = 40 + (i % 5) * 28;
        const g = ctx.createRadialGradient(x, y, 4, x, y, r);
        g.addColorStop(0, 'rgba(72, 64, 52, 0.34)');
        g.addColorStop(1, 'rgba(72, 64, 52, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }

      // Exposed brick patches
      const patches = [
        [60, 120, 140, 110],
        [290, 310, 160, 130],
        [340, 40, 120, 95],
      ];
      for (const [px, py, pw, ph] of patches) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(px + pw / 2, py + ph / 2, pw / 2, ph / 2, 0.2, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = '#7e6a5a';
        ctx.fillRect(px, py, pw, ph);
        const bh = 18;
        const bw = 38;
        for (let row = 0; row < ph / bh + 1; row++) {
          const offset = (row % 2) * (bw / 2);
          for (let col = -1; col < pw / bw + 1; col++) {
            const bx = px + col * bw + offset;
            const by = py + row * bh;
            ctx.fillStyle = (row + col) % 3 === 0 ? '#8c4432' : '#7b3928';
            ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
          }
        }
        ctx.restore();
        ctx.strokeStyle = 'rgba(235, 226, 206, 0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px + pw / 2, py + ph / 2, pw / 2, ph / 2, 0.2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Fine cracks
      ctx.strokeStyle = 'rgba(55, 45, 38, 0.45)';
      ctx.lineWidth = 1.5;
      for (let c = 0; c < 10; c++) {
        let cx = (c * 53) % w;
        let cy = (c * 89) % h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 6; s++) {
          cx += ((c + s) % 2 === 0 ? 18 : -14);
          cy += 22;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
      this._noise(ctx, w, h, 0.1, false);
    }, { repeat: [2, 2], srgb: true });

    this.texPlasterBump = this._makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#9a9a9a';
      ctx.fillRect(0, 0, w, h);
      this._noise(ctx, w, h, 0.25, false);
    }, { repeat: [2, 2], srgb: false });

    // 2. Clean 1924 Brazilian ochre/cream lime plaster
    this.texPlasterClean = this._makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#e7d6b3';
      ctx.fillRect(0, 0, w, h);
      this._noise(ctx, w, h, 0.04, false);
    }, { repeat: [2, 2], srgb: true });

    // 3. Hydraulic tile floor (Ladrilho Hidráulico)
    this.texTile = this._makeCanvas(512, 512, (ctx, w, h) => {
      const cells = 4;
      const sz = w / cells;
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const px = x * sz;
          const py = y * sz;
          const even = (x + y) % 2 === 0;
          ctx.fillStyle = even ? '#d9d2c2' : '#35403d';
          ctx.fillRect(px, py, sz, sz);
          ctx.strokeStyle = even ? '#8d4c36' : '#c7b899';
          ctx.lineWidth = 4;
          ctx.strokeRect(px + 10, py + 10, sz - 20, sz - 20);
          ctx.fillStyle = even ? '#8d4c36' : '#c7b899';
          ctx.beginPath();
          ctx.arc(px + sz / 2, py + sz / 2, sz * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(25,25,25,0.35)';
          ctx.lineWidth = 2;
          ctx.strokeRect(px, py, sz, sz);
        }
      }
      this._noise(ctx, w, h, 0.05, false);
    }, { repeat: [6, 6], srgb: true });

    // 4. Aged wood planks
    this.texWood = this._makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#5c402c';
      ctx.fillRect(0, 0, w, h);
      const planks = 6;
      const pw = w / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#684932' : '#533826';
        ctx.fillRect(i * pw + 1, 0, pw - 2, h);
        ctx.strokeStyle = 'rgba(30, 18, 10, 0.35)';
        ctx.lineWidth = 1;
        for (let g = 0; g < 12; g++) {
          const gx = i * pw + 4 + (g * 3.2);
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx + ((g % 3) - 1) * 4, h);
          ctx.stroke();
        }
      }
      this._noise(ctx, w, h, 0.08, false);
    }, { repeat: [3, 3], srgb: true });

    // 5. Cobblestone & Portuguese sidewalk
    this.texCobble = this._makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#2d2d2b';
      ctx.fillRect(0, 0, w, h);
      const rows = 10;
      const cols = 8;
      const rh = h / rows;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const tone = 68 + ((r * 7 + c * 13) % 28);
          ctx.fillStyle = `rgb(${tone}, ${tone - 2}, ${tone - 6})`;
          ctx.beginPath();
          ctx.roundRect(c * cw + off + 3, r * rh + 3, cw - 6, rh - 6, 8);
          ctx.fill();
        }
      }
      this._noise(ctx, w, h, 0.09, false);
    }, { repeat: [6, 6], srgb: true });

    // 6. Rusted iron texture
    this.texRust = this._makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#3c3734';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 28; i++) {
        const x = (i * 47) % w;
        const y = (i * 83) % h;
        const r = 16 + (i % 4) * 14;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, 'rgba(138, 62, 28, 0.72)');
        g.addColorStop(1, 'rgba(138, 62, 28, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      this._noise(ctx, w, h, 0.12, false);
    }, { repeat: [1, 1], srgb: true });
  }

  _registerPair(key, decayMat, histColorHex, histRoughness, histMetalness = null) {
    this.materials[key] = decayMat;
    this.pairs.push({
      mat: decayMat,
      decayColor: decayMat.color.clone(),
      histColor: new THREE.Color(histColorHex),
      decayRough: decayMat.roughness,
      histRough: histRoughness,
      decayMetal: decayMat.metalness,
      histMetal: histMetalness !== null ? histMetalness : decayMat.metalness,
      decayMap: decayMat.map,
    });
    return decayMat;
  }

  _initMaterials() {
    this.plasterExt = this._registerPair(
      'plasterExt',
      new THREE.MeshStandardMaterial({
        map: this.texPlasterDecay,
        bumpMap: this.texPlasterBump,
        bumpScale: 0.04,
        color: 0xd4cbb8,
        roughness: 0.92,
        metalness: 0.0,
      }),
      0xebd9b5,
      0.72,
      0.0
    );

    this.plasterInt = this._registerPair(
      'plasterInt',
      new THREE.MeshStandardMaterial({
        map: this.texPlasterDecay,
        bumpMap: this.texPlasterBump,
        bumpScale: 0.03,
        color: 0xc2b8a3,
        roughness: 0.9,
        metalness: 0.0,
      }),
      0xf1e8d6,
      0.68,
      0.0
    );

    this.stone = this._registerPair(
      'stone',
      new THREE.MeshStandardMaterial({
        bumpMap: this.texPlasterBump,
        bumpScale: 0.025,
        color: 0x7c786e,
        roughness: 0.88,
        metalness: 0.02,
      }),
      0xb6ae9c,
      0.65,
      0.02
    );

    this.hydraulicTile = this._registerPair(
      'hydraulicTile',
      new THREE.MeshStandardMaterial({
        map: this.texTile,
        bumpMap: this.texPlasterBump,
        bumpScale: 0.015,
        color: 0x9c9588,
        roughness: 0.82,
        metalness: 0.02,
      }),
      0xffffff,
      0.34,
      0.04
    );

    this.wood = this._registerPair(
      'wood',
      new THREE.MeshStandardMaterial({
        map: this.texWood,
        bumpMap: this.texPlasterBump,
        bumpScale: 0.02,
        color: 0x8a7968,
        roughness: 0.86,
        metalness: 0.0,
      }),
      0xb88656,
      0.42,
      0.0
    );

    this.iron = this._registerPair(
      'iron',
      new THREE.MeshStandardMaterial({
        map: this.texRust,
        color: 0x825542,
        roughness: 0.84,
        metalness: 0.55,
      }),
      0x263d34,
      0.38,
      0.72
    );

    this.brass = this._registerPair(
      'brass',
      new THREE.MeshStandardMaterial({
        color: 0x6f6549,
        roughness: 0.72,
        metalness: 0.65,
      }),
      0xd9b15f,
      0.22,
      0.92
    );

    this.cobble = this._registerPair(
      'cobble',
      new THREE.MeshStandardMaterial({
        map: this.texCobble,
        bumpMap: this.texPlasterBump,
        bumpScale: 0.035,
        color: 0x949087,
        roughness: 0.88,
        metalness: 0.02,
      }),
      0xbab5aa,
      0.72,
      0.02
    );

    this.glass = new THREE.MeshPhysicalMaterial({
      color: 0xcfe0de,
      roughness: 0.35,
      metalness: 0.05,
      transmission: 0.55,
      transparent: true,
      opacity: 0.55,
      ior: 1.5,
      side: THREE.DoubleSide,
    });

    this.foliage = new THREE.MeshStandardMaterial({
      color: 0x456b38,
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    this.moss = new THREE.MeshStandardMaterial({
      color: 0x3b542b,
      roughness: 0.95,
      metalness: 0.0,
    });

    this.fabric = this._registerPair(
      'fabric',
      new THREE.MeshStandardMaterial({
        color: 0x9b9282,
        roughness: 0.94,
        metalness: 0.0,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      }),
      0x8b2e2e,
      0.78,
      0.0
    );

    this.roofTile = this._registerPair(
      'roofTile',
      new THREE.MeshStandardMaterial({
        color: 0x764536,
        roughness: 0.88,
        metalness: 0.0,
      }),
      0xb65236,
      0.66,
      0.0
    );
  }

  /**
   * Interpolate all registered material pairs by timeline factor t in [0, 1].
   * 0 = Estado Atual (deteriorated), 1 = Reconstrução Histórica (1924).
   */
  setTimeline(t) {
    const k = Math.max(0, Math.min(1, t));
    for (const p of this.pairs) {
      p.mat.color.copy(p.decayColor).lerp(p.histColor, k);
      p.mat.roughness = THREE.MathUtils.lerp(p.decayRough, p.histRough, k);
      p.mat.metalness = THREE.MathUtils.lerp(p.decayMetal, p.histMetal, k);
    }
    // Swap plaster map cleanly at midpoint for crisp historical finish
    const useClean = k >= 0.55;
    if (this.plasterExt.map !== (useClean ? this.texPlasterClean : this.texPlasterDecay)) {
      this.plasterExt.map = useClean ? this.texPlasterClean : this.texPlasterDecay;
      this.plasterInt.map = useClean ? this.texPlasterClean : this.texPlasterDecay;
      this.plasterExt.needsUpdate = true;
      this.plasterInt.needsUpdate = true;
    }
    this.glass.roughness = THREE.MathUtils.lerp(0.38, 0.06, k);
    this.glass.opacity = THREE.MathUtils.lerp(0.55, 0.34, k);
  }

  dispose() {
    for (const t of this.textures) t.dispose();
    for (const key of Object.keys(this.materials)) this.materials[key].dispose();
    this.glass.dispose();
    this.foliage.dispose();
    this.moss.dispose();
  }
}
