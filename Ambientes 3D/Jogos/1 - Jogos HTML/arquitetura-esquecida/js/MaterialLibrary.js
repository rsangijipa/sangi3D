import * as THREE from 'three';

/**
 * MaterialLibrary 2.0 — Procedural PBR historic & urban materials
 * with organic weathering (fractal peeling plaster, moisture gradients,
 * brick revelation, verdigris, rust, wear paths) and continuous
 * 6-era timeline blending:
 * 1924 (Preservado) -> 1940 -> 1960 -> 1980 -> 2000 -> 2026 (Esquecido).
 */
export class MaterialLibrary {
  constructor() {
    this.textures = [];
    this.materials = {};
    this.timelinePairs = [];
    this.timeline = 1.0; // 0.0 = 1924, 1.0 = Atual (esquecido)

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

  // Multi-octave pseudo-random fractal noise for organic weathering
  _fractalNoise(x, y, octaves = 4) {
    let val = 0;
    let freq = 1;
    let amp = 0.5;
    for (let o = 0; o < octaves; o++) {
      const sx = x * freq;
      const sy = y * freq;
      const n = Math.sin(sx * 12.9898 + sy * 78.233) * 43758.5453;
      const noise = (n - Math.floor(n));
      val += noise * amp;
      freq *= 2.0;
      amp *= 0.5;
    }
    return val;
  }

  _initTextures() {
    // 1. Organic Peeling Plaster & Brick (Decay)
    this.texPlasterDecay = this._makeCanvas(512, 512, (ctx, w, h) => {
      // Base degraded lime plaster
      ctx.fillStyle = '#b8aa90';
      ctx.fillRect(0, 0, w, h);

      // Organic rising moisture & mildew wash at bottom/edges
      for (let y = 0; y < h; y += 4) {
        for (let x = 0; x < w; x += 4) {
          const n = this._fractalNoise(x / w, y / h, 4);
          if (n > 0.42) {
            ctx.fillStyle = `rgba(58, 52, 42, ${(n - 0.42) * 0.45})`;
            ctx.fillRect(x, y, 4, 4);
          }
        }
      }

      // Organic ragged plaster detachment islands revealing rough bricks
      const islands = [
        { cx: 120, cy: 380, rx: 90, ry: 60, seed: 1.2 },
        { cx: 390, cy: 190, rx: 110, ry: 75, seed: 3.4 },
        { cx: 260, cy: 430, rx: 70, ry: 45, seed: 5.6 },
      ];

      for (const isl of islands) {
        ctx.save();
        ctx.beginPath();
        const steps = 36;
        for (let s = 0; s <= steps; s++) {
          const a = (s / steps) * Math.PI * 2;
          const wobble = 1 + (this._fractalNoise(Math.cos(a) + isl.seed, Math.sin(a) + isl.seed, 3) - 0.5) * 0.55;
          const px = isl.cx + Math.cos(a) * isl.rx * wobble;
          const py = isl.cy + Math.sin(a) * isl.ry * wobble;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.clip();

        // Brick mortar background
        ctx.fillStyle = '#6e5e50';
        ctx.fillRect(isl.cx - isl.rx - 40, isl.cy - isl.ry - 40, isl.rx * 2 + 80, isl.ry * 2 + 80);

        // Brick bond
        const bh = 18;
        const bw = 38;
        for (let row = -6; row < 12; row++) {
          const by = isl.cy + row * bh;
          const offset = (row % 2) * (bw * 0.5);
          for (let col = -6; col < 12; col++) {
            const bx = isl.cx + col * bw + offset;
            const brickTone = (row * 7 + col * 13) % 4;
            const tones = ['#873926', '#752d1d', '#964330', '#632517'];
            ctx.fillStyle = tones[brickTone];
            ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);

            // Brick erosion speckle
            ctx.fillStyle = 'rgba(30, 15, 10, 0.25)';
            ctx.fillRect(bx + 4, by + 4, 6, 4);
          }
        }
        ctx.restore();

        // Peeling crumbly edge highlight
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(235, 226, 208, 0.75)';
        ctx.stroke();
      }

      // Micro cracks
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(45, 38, 30, 0.55)';
      for (let c = 0; c < 8; c++) {
        let cx = (c * 71 + 30) % w;
        let cy = (c * 103 + 20) % h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 8; s++) {
          cx += (Math.sin(s * 1.7 + c) * 16);
          cy += 14;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    }, { repeat: [2, 2], srgb: true });

    // 2. Crisp 1924 Eclectic Lime Plaster (Ochre Cream)
    this.texPlasterClean = this._makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#ecdcb9';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(215, 195, 155, 0.25)';
      for (let i = 0; i < 400; i++) {
        const x = (i * 37) % w;
        const y = (i * 97) % h;
        ctx.fillRect(x, y, 2, 2);
      }
    }, { repeat: [2, 2], srgb: true });

    // Plaster Bump / Normal heightmap
    this.texPlasterBump = this._makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) {
        for (let x = 0; x < w; x += 4) {
          const n = Math.floor(this._fractalNoise(x / w, y / h, 3) * 255);
          ctx.fillStyle = `rgb(${n},${n},${n})`;
          ctx.fillRect(x, y, 4, 4);
        }
      }
    }, { repeat: [2, 2], srgb: false });

    // 3. Brazilian Historic Hydraulic Tile (Ladrilho Hidráulico com caminho de desgaste)
    this.texTile = this._makeCanvas(512, 512, (ctx, w, h) => {
      const cells = 4;
      const sz = w / cells;
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const px = x * sz;
          const py = y * sz;
          const alt = (x + y) % 2 === 0;

          // Geometric floral Victorian/Art Nouveau rosette tile
          ctx.fillStyle = alt ? '#dad3c3' : '#33403c';
          ctx.fillRect(px, py, sz, sz);

          // Inner star & quadrant bands
          ctx.fillStyle = alt ? '#8e4532' : '#c9ba98';
          ctx.beginPath();
          ctx.arc(px + sz * 0.5, py + sz * 0.5, sz * 0.28, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = alt ? '#dad3c3' : '#33403c';
          ctx.beginPath();
          ctx.arc(px + sz * 0.5, py + sz * 0.5, sz * 0.14, 0, Math.PI * 2);
          ctx.fill();

          // Border framing
          ctx.strokeStyle = alt ? '#5b281b' : '#a89874';
          ctx.lineWidth = 3;
          ctx.strokeRect(px + 6, py + 6, sz - 12, sz - 12);

          // Grout joint
          ctx.strokeStyle = '#232624';
          ctx.lineWidth = 2;
          ctx.strokeRect(px, py, sz, sz);
        }
      }

      // Foot-traffic wear pathway in center
      const wearGrad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.45);
      wearGrad.addColorStop(0, 'rgba(80, 72, 60, 0.42)');
      wearGrad.addColorStop(0.7, 'rgba(80, 72, 60, 0.18)');
      wearGrad.addColorStop(1, 'rgba(80, 72, 60, 0)');
      ctx.fillStyle = wearGrad;
      ctx.fillRect(0, 0, w, h);
    }, { repeat: [6, 6], srgb: true });

    // 4. Aged Native Hardwood (Jacarandá / Peroba do Campo)
    this.texWood = this._makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#503825';
      ctx.fillRect(0, 0, w, h);
      const planks = 6;
      const pw = w / planks;
      for (let p = 0; p < planks; p++) {
        const px = p * pw;
        ctx.fillStyle = p % 2 === 0 ? '#5a3f2b' : '#49321e';
        ctx.fillRect(px + 1, 0, pw - 2, h);

        // Wood grain rings
        ctx.strokeStyle = 'rgba(26, 16, 9, 0.35)';
        for (let g = 0; g < 18; g++) {
          const gx = px + 4 + g * (pw / 19);
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          for (let s = 0; s < 10; s++) {
            const gy = (s / 9) * h;
            const off = Math.sin(s * 0.8 + p * 2) * 3;
            ctx.lineTo(gx + off, gy);
          }
          ctx.stroke();
        }
      }
      // Gaps between planks
      ctx.fillStyle = '#1e1108';
      for (let p = 0; p <= planks; p++) ctx.fillRect(p * pw - 1, 0, 2, h);
    }, { repeat: [3, 3], srgb: true });

    // 5. Wrought Iron with rust & paint blisters
    this.texIron = this._makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#26292b';
      ctx.fillRect(0, 0, w, h);
      // Rust spots
      for (let i = 0; i < 32; i++) {
        const x = (i * 43) % w;
        const y = (i * 89) % h;
        const r = 8 + (i % 5) * 8;
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        g.addColorStop(0, 'rgba(156, 62, 28, 0.85)');
        g.addColorStop(0.6, 'rgba(102, 38, 16, 0.5)');
        g.addColorStop(1, 'rgba(102, 38, 16, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }, { repeat: [1, 1], srgb: true });

    // 6. Polished Italian Carrara Marble with Grey Veins (Grand Staircase & Counters)
    this.texMarble = this._makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#edece8';
      ctx.fillRect(0, 0, w, h);
      // Delicate branching grey veins
      ctx.strokeStyle = 'rgba(128, 132, 138, 0.38)';
      ctx.lineWidth = 2.5;
      for (let v = 0; v < 7; v++) {
        let vx = (v * 83 + 20) % w;
        let vy = 0;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        while (vy < h) {
          vx += (Math.sin(vy * 0.05 + v) * 18);
          vy += 24;
          ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }
    }, { repeat: [2, 2], srgb: true });
  }

  _registerTimeline(key, decayMat, erasConfig) {
    this.materials[key] = decayMat;
    this.timelinePairs.push({
      mat: decayMat,
      key,
      // 6 keyframes: [1924, 1940, 1960, 1980, 2000, 2026]
      eras: erasConfig,
    });
    return decayMat;
  }

  _initMaterials() {
    // 1. Exterior Plaster
    this.plasterExt = this._registerTimeline(
      'plasterExt',
      new THREE.MeshStandardMaterial({
        map: this.texPlasterDecay,
        bumpMap: this.texPlasterBump,
        bumpScale: 0.045,
        color: 0xcdbeaa,
        roughness: 0.92,
        metalness: 0.0,
      }),
      {
        colors: [0xebd8b2, 0xe4cfab, 0xd8c29e, 0xc7af8a, 0xb89f78, 0xcdbeaa],
        roughness: [0.65, 0.70, 0.76, 0.84, 0.90, 0.94],
        bumpScale: [0.015, 0.02, 0.028, 0.038, 0.045, 0.05],
      }
    );

    // 2. Interior Wall Plaster
    this.plasterInt = this._registerTimeline(
      'plasterInt',
      new THREE.MeshStandardMaterial({
        map: this.texPlasterDecay,
        bumpMap: this.texPlasterBump,
        bumpScale: 0.035,
        color: 0xbeb29a,
        roughness: 0.9,
        metalness: 0.0,
      }),
      {
        colors: [0xf2e8d4, 0xeee2cc, 0xe0d2b8, 0xd0c0a4, 0xc4b294, 0xbeb29a],
        roughness: [0.62, 0.66, 0.72, 0.80, 0.88, 0.92],
        bumpScale: [0.01, 0.015, 0.022, 0.03, 0.038, 0.04],
      }
    );

    // 3. Hydraulic Tile Floor
    this.hydraulicTile = this._registerTimeline(
      'hydraulicTile',
      new THREE.MeshStandardMaterial({
        map: this.texTile,
        bumpMap: this.texPlasterBump,
        bumpScale: 0.018,
        color: 0x9e978a,
        roughness: 0.82,
        metalness: 0.02,
      }),
      {
        colors: [0xffffff, 0xf6f3ea, 0xded8cb, 0xc3bbae, 0xada598, 0x9e978a],
        roughness: [0.28, 0.35, 0.46, 0.62, 0.74, 0.85],
        bumpScale: [0.008, 0.01, 0.014, 0.018, 0.022, 0.025],
      }
    );

    // 4. Hardwood (Jacarandá)
    this.wood = this._registerTimeline(
      'wood',
      new THREE.MeshStandardMaterial({
        map: this.texWood,
        bumpMap: this.texPlasterBump,
        bumpScale: 0.022,
        color: 0x826f5d,
        roughness: 0.86,
        metalness: 0.0,
      }),
      {
        colors: [0xb88350, 0xaa7848, 0x99673a, 0x885930, 0x764b26, 0x826f5d],
        roughness: [0.38, 0.46, 0.58, 0.72, 0.82, 0.88],
        bumpScale: [0.01, 0.012, 0.016, 0.02, 0.024, 0.026],
      }
    );

    // 5. Wrought Iron (Balaustradas e portões)
    this.iron = this._registerTimeline(
      'iron',
      new THREE.MeshStandardMaterial({
        map: this.texIron,
        color: 0x7d513e,
        roughness: 0.85,
        metalness: 0.52,
      }),
      {
        colors: [0x22362e, 0x273b32, 0x3d433b, 0x5a483e, 0x6e4e3e, 0x7d513e],
        roughness: [0.36, 0.42, 0.55, 0.68, 0.80, 0.88],
        metalness: [0.75, 0.72, 0.65, 0.58, 0.52, 0.48],
      }
    );

    // 6. Polished & Patinated Brass
    this.brass = this._registerTimeline(
      'brass',
      new THREE.MeshStandardMaterial({
        color: 0x726647,
        roughness: 0.72,
        metalness: 0.65,
      }),
      {
        colors: [0xdeb860, 0xd0aa52, 0xb89240, 0x9c7936, 0x82653a, 0x726647],
        roughness: [0.22, 0.28, 0.38, 0.52, 0.66, 0.76],
        metalness: [0.92, 0.88, 0.80, 0.72, 0.65, 0.58],
      }
    );

    // 7. Carrara Marble
    this.marble = this._registerTimeline(
      'marble',
      new THREE.MeshStandardMaterial({
        map: this.texMarble,
        roughness: 0.74,
        metalness: 0.02,
      }),
      {
        colors: [0xffffff, 0xf7f5f0, 0xeeeae0, 0xdcd5c6, 0xc8c0af, 0xbab2a2],
        roughness: [0.18, 0.26, 0.38, 0.52, 0.65, 0.76],
        bumpScale: [0.004, 0.008, 0.012, 0.018, 0.024, 0.028],
      }
    );

    // 8. Molded Stone Trim & Columns
    this.stone = this._registerTimeline(
      'stone',
      new THREE.MeshStandardMaterial({
        bumpMap: this.texPlasterBump,
        bumpScale: 0.03,
        color: 0x7e796e,
        roughness: 0.88,
        metalness: 0.02,
      }),
      {
        colors: [0xc2b7a4, 0xb8ac98, 0xa99c88, 0x978a76, 0x887b68, 0x7e796e],
        roughness: [0.65, 0.70, 0.76, 0.82, 0.88, 0.92],
      }
    );

    // 9. Historic Velvet / Curtain Fabric
    this.fabric = this._registerTimeline(
      'fabric',
      new THREE.MeshStandardMaterial({
        color: 0x8b8274,
        roughness: 0.94,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      }),
      {
        colors: [0x922a2a, 0x8a2f2f, 0x823b3b, 0x7b4a45, 0x7e685c, 0x8b8274],
        roughness: [0.72, 0.76, 0.82, 0.88, 0.92, 0.96],
      }
    );

    // 10. Glazing (Stained & Translucent Glass)
    this.glass = new THREE.MeshPhysicalMaterial({
      color: 0xd8e4e2,
      roughness: 0.38,
      metalness: 0.04,
      transmission: 0.6,
      transparent: true,
      opacity: 0.52,
      ior: 1.5,
      side: THREE.DoubleSide,
    });

    // 11. Spontaneous Foliage & Moss
    this.foliage = new THREE.MeshStandardMaterial({
      color: 0x48703a,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    this.moss = new THREE.MeshStandardMaterial({
      color: 0x3d542b,
      roughness: 0.95,
    });
  }

  /**
   * Set continuous timeline factor t in [0.0, 1.0].
   * 0.0 = 1924, 0.2 = 1940, 0.4 = 1960, 0.6 = 1980, 0.8 = 2000, 1.0 = Atual.
   */
  setTimeline(t) {
    this.timeline = Math.max(0, Math.min(1, t));
    const normalized = this.timeline * 5; // 5 intervals across 6 keyframes
    const idx = Math.min(4, Math.floor(normalized));
    const frac = normalized - idx;

    for (const p of this.timelinePairs) {
      const cfg = p.eras;
      if (cfg.colors) {
        const cA = new THREE.Color(cfg.colors[idx]);
        const cB = new THREE.Color(cfg.colors[idx + 1]);
        p.mat.color.copy(cA).lerp(cB, frac);
      }
      if (cfg.roughness) {
        p.mat.roughness = THREE.MathUtils.lerp(cfg.roughness[idx], cfg.roughness[idx + 1], frac);
      }
      if (cfg.metalness) {
        p.mat.metalness = THREE.MathUtils.lerp(cfg.metalness[idx], cfg.metalness[idx + 1], frac);
      }
      if (cfg.bumpScale && p.mat.bumpScale !== undefined) {
        p.mat.bumpScale = THREE.MathUtils.lerp(cfg.bumpScale[idx], cfg.bumpScale[idx + 1], frac);
      }
    }

    // Switch plaster map cleanly between clean ochre and organic decay
    const useClean = this.timeline < 0.45;
    const targetMap = useClean ? this.texPlasterClean : this.texPlasterDecay;
    if (this.plasterExt.map !== targetMap) {
      this.plasterExt.map = targetMap;
      this.plasterInt.map = targetMap;
      this.plasterExt.needsUpdate = true;
      this.plasterInt.needsUpdate = true;
    }

    // Glass weathering
    this.glass.roughness = THREE.MathUtils.lerp(0.06, 0.42, this.timeline);
    this.glass.opacity = THREE.MathUtils.lerp(0.35, 0.65, this.timeline);
  }

  dispose() {
    for (const t of this.textures) t.dispose();
    for (const k of Object.keys(this.materials)) this.materials[k].dispose();
    this.glass.dispose();
    this.foliage.dispose();
    this.moss.dispose();
  }
}
