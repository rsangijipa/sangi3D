import * as THREE from 'three';

/**
 * MaterialLibrary — Procedural PBR urban night materials:
 * wet/dry asphalt, sidewalk stone, brick, concrete, corrugated awnings,
 * reflective storefront glass, and crisp neon sign textures.
 */
export class MaterialLibrary {
  constructor() {
    this.textures = [];
    this.materials = [];
    this._initTextures();
    this._initMaterials();
  }

  _makeCanvas(w, h, drawFn, { repeat = [1, 1], srgb = true } = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    this.textures.push(tex);
    return tex;
  }

  _initTextures() {
    // Asphalt albedo + roughness (puddles)
    this.texAsphalt = this._makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#1b1d21';
      ctx.fillRect(0, 0, w, h);
      // Tire track bands
      ctx.fillStyle = 'rgba(10, 12, 15, 0.45)';
      ctx.fillRect(110, 0, 58, h);
      ctx.fillRect(344, 0, 58, h);
      // Dashed center line
      ctx.fillStyle = '#c89e45';
      for (let y = 20; y < h; y += 96) ctx.fillRect(w / 2 - 4, y, 8, 48);
      // Aggregate speckle
      for (let i = 0; i < 4500; i++) {
        const x = (i * 197) % w;
        const y = (i * 313) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(x, y, 2, 2);
      }
    }, { repeat: [1, 6], srgb: true });

    this.texAsphaltRough = this._makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#b0b0b0';
      ctx.fillRect(0, 0, w, h);
      // Smooth dark puddles
      for (let i = 0; i < 14; i++) {
        const x = (i * 89 + 40) % w;
        const y = (i * 147 + 30) % h;
        const rx = 36 + (i % 4) * 20;
        const ry = 55 + (i % 3) * 28;
        const g = ctx.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
        g.addColorStop(0, '#181818');
        g.addColorStop(0.7, '#343434');
        g.addColorStop(1, 'rgba(176,176,176,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }, { repeat: [1, 6], srgb: false });

    // Concrete sidewalk tiles
    this.texSidewalk = this._makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#383b40';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#242629';
      ctx.lineWidth = 3;
      const step = 64;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          ctx.strokeRect(x, y, step, step);
        }
      }
    }, { repeat: [2, 18], srgb: true });

    // Aged urban brick
    this.texBrick = this._makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#3c3734';
      ctx.fillRect(0, 0, w, h);
      const bh = 16;
      const bw = 36;
      for (let r = 0; r < h / bh; r++) {
        const off = (r % 2) * (bw / 2);
        for (let c = -1; c <= w / bw; c++) {
          const shade = (r * 5 + c * 11) % 3;
          ctx.fillStyle = shade === 0 ? '#5c3128' : shade === 1 ? '#4e2922' : '#68392e';
          ctx.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
        }
      }
    }, { repeat: [3, 3], srgb: true });
  }

  _reg(mat) {
    this.materials.push(mat);
    return mat;
  }

  _initMaterials() {
    this.asphalt = this._reg(new THREE.MeshStandardMaterial({
      map: this.texAsphalt,
      roughnessMap: this.texAsphaltRough,
      roughness: 0.28,
      metalness: 0.14,
    }));

    this.sidewalk = this._reg(new THREE.MeshStandardMaterial({
      map: this.texSidewalk,
      roughness: 0.55,
      metalness: 0.08,
    }));

    this.brick = this._reg(new THREE.MeshStandardMaterial({
      map: this.texBrick,
      roughness: 0.86,
      metalness: 0.02,
    }));

    this.concreteDark = this._reg(new THREE.MeshStandardMaterial({
      color: 0x3b3f45,
      roughness: 0.84,
      metalness: 0.04,
    }));

    this.plasterWarm = this._reg(new THREE.MeshStandardMaterial({
      color: 0x5c5349,
      roughness: 0.82,
      metalness: 0.02,
    }));

    this.darkMetal = this._reg(new THREE.MeshStandardMaterial({
      color: 0x22262b,
      roughness: 0.42,
      metalness: 0.78,
    }));

    this.awningRed = this._reg(new THREE.MeshStandardMaterial({
      color: 0x7c2626,
      roughness: 0.76,
      metalness: 0.05,
    }));

    this.awningTeal = this._reg(new THREE.MeshStandardMaterial({
      color: 0x1e5a5e,
      roughness: 0.76,
      metalness: 0.05,
    }));

    this.glass = this._reg(new THREE.MeshPhysicalMaterial({
      color: 0x99b8c4,
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0.45,
      transparent: true,
      opacity: 0.52,
      ior: 1.5,
    }));
  }

  /**
   * Generates a crisp emissive neon sign material.
   */
  createNeonSignMaterial(text, colorHex, bgHex = '#101218') {
    const tex = this._makeCanvas(512, 160, (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.font = 'bold 48px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = colorHex;
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, w / 2, h / 2);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 1.5;
      ctx.strokeText(text, w / 2, h / 2);
    }, { repeat: [1, 1], srgb: true });

    return this._reg(new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 1.35,
      roughness: 0.3,
      metalness: 0.2,
    }));
  }

  setWetness(wet) {
    const k = Math.max(0, Math.min(1, wet));
    this.asphalt.roughness = THREE.MathUtils.lerp(0.86, 0.18, k);
    this.asphalt.metalness = THREE.MathUtils.lerp(0.02, 0.24, k);
    this.sidewalk.roughness = THREE.MathUtils.lerp(0.88, 0.34, k);
  }

  dispose() {
    for (const t of this.textures) t.dispose();
    for (const m of this.materials) m.dispose();
  }
}
