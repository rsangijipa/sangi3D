import * as THREE from 'three';

// Biblioteca de materiais e texturas procedurais com cache e descarte controlado.
export class MaterialLibrary {
  constructor() {
    this.textures = new Map();
    this.materials = new Map();
  }

  _getOrCreateTexture(key, size, drawFn, repeat = [1, 1]) {
    if (this.textures.has(key)) return this.textures.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.textures.set(key, tex);
    return tex;
  }

  woodTexture(tone = '#8e6443', repeat = [2, 2]) {
    return this._getOrCreateTexture(`wood:${tone}`, 512, (ctx, s) => {
      ctx.fillStyle = tone;
      ctx.fillRect(0, 0, s, s);
      // Veios longitudinais e nós sutis
      for (let i = 0; i < 160; i++) {
        const y = (i / 160) * s;
        ctx.strokeStyle = i % 7 === 0 ? 'rgba(42,24,12,0.16)' : 'rgba(255,235,205,0.06)';
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= s; x += 32) {
          ctx.lineTo(x, y + Math.sin(x * 0.02 + i * 0.4) * 3.2);
        }
        ctx.stroke();
      }
      // Pequenos nós e marcas de uso
      for (let k = 0; k < 6; k++) {
        const kx = ((k * 137) % s);
        const ky = ((k * 211) % s);
        const grad = ctx.createRadialGradient(kx, ky, 2, kx, ky, 18);
        grad.addColorStop(0, 'rgba(38,20,10,0.32)');
        grad.addColorStop(1, 'rgba(38,20,10,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(kx, ky, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      // Riscos discretos de bancada
      ctx.strokeStyle = 'rgba(240,220,190,0.09)';
      ctx.lineWidth = 1;
      for (let r = 0; r < 14; r++) {
        const rx = (r * 73) % s;
        const ry = (r * 97) % s;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + 28, ry + (r % 2 ? 6 : -5));
        ctx.stroke();
      }
    }, repeat);
  }

  plasterTexture(tone = '#ebe3d5') {
    return this._getOrCreateTexture(`plaster:${tone}`, 256, (ctx, s) => {
      ctx.fillStyle = tone;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const x = (i * 53) % s;
        const y = (i * 97) % s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(110,95,78,0.045)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, y, 3, 3);
      }
    }, [4, 2]);
  }

  galvanizedTexture() {
    return this._getOrCreateTexture('galvanized', 256, (ctx, s) => {
      ctx.fillStyle = '#9aa2a0';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 220; i++) {
        const x = (i * 41) % s;
        const y = (i * 67) % s;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(55,62,64,0.12)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 14, y + 4);
        ctx.lineTo(x + 6, y + 16);
        ctx.closePath();
        ctx.fill();
      }
    }, [2, 2]);
  }

  petalTexture(baseHex, versoHex, seed = 1) {
    const key = `petal:${baseHex}:${versoHex || baseHex}`;
    return this._getOrCreateTexture(key, 256, (ctx, s) => {
      const grad = ctx.createLinearGradient(0, s, 0, 0);
      grad.addColorStop(0, versoHex || baseHex);
      grad.addColorStop(0.35, baseHex);
      grad.addColorStop(1, this._lighten(baseHex, 0.14));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      // Nervuras radiais sutis
      ctx.strokeStyle = 'rgba(255,255,255,0.11)';
      ctx.lineWidth = 1.1;
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(s * 0.5, s);
        ctx.quadraticCurveTo(s * 0.5 + i * 16, s * 0.55, s * 0.5 + i * 24, 0);
        ctx.stroke();
      }
      // Microtextura aveludada
      for (let i = 0; i < 350; i++) {
        const x = ((i * 89 + seed * 17) % s);
        const y = ((i * 131 + seed * 23) % s);
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.025)';
        ctx.fillRect(x, y, 2, 2);
      }
    }, [1, 1]);
  }

  paperTexture(pattern, hex) {
    return this._getOrCreateTexture(`paper:${pattern}:${hex}`, 256, (ctx, s) => {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, s, s);
      if (pattern === 'kraft' || pattern === 'recycled' || pattern === 'handmade') {
        for (let i = 0; i < 500; i++) {
          ctx.fillStyle = i % 3 === 0 ? 'rgba(70,45,20,0.08)' : 'rgba(255,245,225,0.06)';
          ctx.fillRect((i * 47) % s, (i * 83) % s, 2 + (i % 4), 1);
        }
      } else if (pattern === 'jute' || pattern === 'linen' || pattern === 'textured' || pattern === 'tulle') {
        ctx.strokeStyle = 'rgba(60,45,28,0.14)';
        ctx.lineWidth = 1;
        const step = pattern === 'jute' ? 8 : 6;
        for (let i = 0; i < s; i += step) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
        }
      } else if (pattern === 'botanical') {
        ctx.strokeStyle = 'rgba(53,82,68,0.28)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 14; i++) {
          const x = (i * 61) % s;
          const y = (i * 97) % s;
          ctx.beginPath();
          ctx.ellipse(x, y, 10, 4, (i * 0.7), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }, [2, 2]);
  }

  cuttingMatTexture() {
    return this._getOrCreateTexture('cuttingMat', 512, (ctx, s) => {
      ctx.fillStyle = '#385447';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(245,237,223,0.22)';
      ctx.lineWidth = 1;
      const step = s / 16;
      for (let i = 0; i <= 16; i++) {
        ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(s, i * step); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(245,237,223,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 8, s - 16, s - 16);
      ctx.fillStyle = 'rgba(245,237,223,0.65)';
      ctx.font = '14px monospace';
      for (let i = 1; i < 16; i += 2) {
        ctx.fillText(`${i * 5}`, i * step - 6, 26);
      }
    }, [1, 1]);
  }

  getWoodMaterial(tone = '#8e6443', roughness = 0.68) {
    const key = `mat:wood:${tone}:${roughness}`;
    if (this.materials.has(key)) return this.materials.get(key);
    const mat = new THREE.MeshStandardMaterial({
      map: this.woodTexture(tone),
      roughness,
      metalness: 0.04,
    });
    this.materials.set(key, mat);
    return mat;
  }

  getPetalMaterial(hex, versoHex, isFoliage = false) {
    const key = `mat:petal:${hex}:${versoHex || ''}:${isFoliage}`;
    if (this.materials.has(key)) return this.materials.get(key);
    const mat = new THREE.MeshPhysicalMaterial({
      map: this.petalTexture(hex, versoHex),
      roughness: isFoliage ? 0.52 : 0.44,
      metalness: 0.0,
      sheen: isFoliage ? 0.18 : 0.48,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color(this._lighten(hex, 0.25)),
      transmission: isFoliage ? 0.04 : 0.10,
      thickness: 0.015,
      side: THREE.DoubleSide,
    });
    this.materials.set(key, mat);
    return mat;
  }

  getPaperMaterial(paperDef) {
    const key = `mat:paper:${paperDef.id}`;
    if (this.materials.has(key)) return this.materials.get(key);
    const mat = new THREE.MeshPhysicalMaterial({
      map: this.paperTexture(paperDef.pattern, paperDef.cor),
      roughness: paperDef.roughness,
      metalness: paperDef.pattern === 'metallic' ? 0.65 : 0.02,
      transparent: paperDef.opacity < 0.99,
      opacity: paperDef.opacity,
      transmission: paperDef.pattern === 'cellophane' ? 0.72 : (paperDef.pattern === 'vellum' ? 0.25 : 0),
      ior: 1.46,
      sheen: paperDef.pattern === 'silk' || paperDef.pattern === 'linen' ? 0.45 : 0.08,
      side: THREE.DoubleSide,
    });
    this.materials.set(key, mat);
    return mat;
  }

  getRibbonMaterial(ribbonDef) {
    const key = `mat:ribbon:${ribbonDef.id}`;
    if (this.materials.has(key)) return this.materials.get(key);
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(ribbonDef.cor),
      roughness: ribbonDef.roughness,
      metalness: ribbonDef.material === 'satin' ? 0.08 : 0.0,
      sheen: ribbonDef.sheen || 0.3,
      sheenRoughness: ribbonDef.material === 'velvet' ? 0.85 : 0.35,
      sheenColor: new THREE.Color(this._lighten(ribbonDef.cor, 0.3)),
      transparent: (ribbonDef.opacity || 1) < 0.99,
      opacity: ribbonDef.opacity || 1,
      side: THREE.DoubleSide,
    });
    this.materials.set(key, mat);
    return mat;
  }

  getContainerMaterial(containerDef, customColor = null) {
    const col = customColor || containerDef.cor;
    const key = `mat:container:${containerDef.id}:${col}`;
    if (this.materials.has(key)) return this.materials.get(key);

    let mat;
    if (containerDef.material === 'glass' || containerDef.material === 'tinted_glass') {
      mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(col),
        roughness: 0.08,
        metalness: 0.0,
        transmission: 0.86,
        thickness: 0.08,
        ior: 1.5,
        transparent: true,
        opacity: containerDef.material === 'glass' ? 0.42 : 0.68,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
    } else if (containerDef.material === 'glazed_ceramic' || containerDef.material === 'porcelain') {
      mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(col),
        roughness: 0.22,
        metalness: 0.02,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
        side: THREE.DoubleSide,
      });
    } else if (containerDef.material === 'metal') {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(col),
        roughness: 0.34,
        metalness: 0.85,
        side: THREE.DoubleSide,
      });
    } else if (containerDef.material === 'wood') {
      mat = new THREE.MeshStandardMaterial({
        map: this.woodTexture(col, [1, 1]),
        roughness: 0.72,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(col),
        roughness: 0.86,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
    }
    this.materials.set(key, mat);
    return mat;
  }

  _lighten(hex, amount) {
    const c = new THREE.Color(hex);
    c.lerp(new THREE.Color('#ffffff'), amount);
    return '#' + c.getHexString();
  }

  dispose() {
    for (const tex of this.textures.values()) tex.dispose();
    for (const mat of this.materials.values()) mat.dispose();
    this.textures.clear();
    this.materials.clear();
  }
}
