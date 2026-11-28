/**
 * MaterialLibrary.js — Procedural PBR textures (Albedo, Bump/Normal, Roughness)
 * and shared physical/standard materials for the macro documentary aesthetic.
 */
import * as THREE from 'three';

export class MaterialLibrary {
  constructor(renderer) {
    this.renderer = renderer;
    this._textures = [];
    this._materials = [];
    this._sr = 8123;
    this._initTextures();
    this._initMaterials();
  }

  _rand() {
    this._sr = (Math.imul(this._sr, 1664525) + 1013904223) >>> 0;
    return this._sr / 4294967296;
  }

  _makeCanvasTex(size, drawFn, repeat = [1, 1], srgb = true) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.anisotropy = Math.min(4, this.renderer?.capabilities?.getMaxAnisotropy?.() || 2);
    this._textures.push(tex);
    return tex;
  }

  _initTextures() {
    // Aged wood albedo + bump
    this.woodTex = this._makeCanvasTex(256, (ctx, s) => {
      const im = ctx.createImageData(s, s);
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const i = (y * s + x) * 4;
          const n = (this._rand() - 0.5) * 20;
          const knot = Math.exp(-((x - 90) ** 2 + (y - 140) ** 2) / 380) * -28;
          const grain = Math.sin(y * 0.19 + Math.sin(x * 0.03) * 3.5) * 14 + Math.sin(y * 0.65) * 6;
          im.data[i]     = Math.max(0, Math.min(255, 148 + grain + knot + n));
          im.data[i + 1] = Math.max(0, Math.min(255, 104 + grain * 0.8 + knot + n));
          im.data[i + 2] = Math.max(0, Math.min(255, 62 + grain * 0.5 + knot + n));
          im.data[i + 3] = 255;
        }
      }
      ctx.putImageData(im, 0, 0);
    }, [1, 1], true);

    // Soil & meadow grass
    this.soilTex = this._makeCanvasTex(256, (ctx, s) => {
      const im = ctx.createImageData(s, s);
      for (let i = 0; i < s * s * 4; i += 4) {
        const n = (this._rand() - 0.5) * 32;
        im.data[i] = 84 + n; im.data[i + 1] = 66 + n * 0.85; im.data[i + 2] = 44 + n * 0.6; im.data[i + 3] = 255;
      }
      ctx.putImageData(im, 0, 0);
    }, [3, 3], true);

    this.grassTex = this._makeCanvasTex(256, (ctx, s) => {
      const im = ctx.createImageData(s, s);
      for (let i = 0; i < s * s * 4; i += 4) {
        const n = (this._rand() - 0.5) * 26;
        im.data[i] = 92 + n; im.data[i + 1] = 122 + n; im.data[i + 2] = 64 + n * 0.7; im.data[i + 3] = 255;
      }
      ctx.putImageData(im, 0, 0);
    }, [14, 14], true);

    this.stoneTex = this._makeCanvasTex(128, (ctx, s) => {
      const im = ctx.createImageData(s, s);
      for (let i = 0; i < s * s * 4; i += 4) {
        const n = (this._rand() - 0.5) * 34;
        im.data[i] = 122 + n; im.data[i + 1] = 120 + n; im.data[i + 2] = 112 + n; im.data[i + 3] = 255;
      }
      ctx.putImageData(im, 0, 0);
    }, [2, 2], true);

    // Veined translucent bee wing texture
    this.wingTex = this._makeCanvasTex(128, (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(240, 248, 255, 0.28)';
      ctx.beginPath();
      ctx.ellipse(s * 0.5, s * 0.5, s * 0.46, s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70, 52, 32, 0.65)';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      // Wing venation
      ctx.lineWidth = 1.2;
      const veins = [
        [[10, 64], [55, 42], [114, 48]],
        [[12, 64], [62, 64], [116, 66]],
        [[14, 66], [55, 84], [105, 88]],
        [[55, 42], [75, 64], [65, 84]],
      ];
      for (const v of veins) {
        ctx.beginPath();
        ctx.moveTo(v[0][0], v[0][1]);
        ctx.quadraticCurveTo(v[1][0], v[1][1], v[2][0], v[2][1]);
        ctx.stroke();
      }
    }, [1, 1], true);

    // Faceted compound eye texture
    this.eyeTex = this._makeCanvasTex(64, (ctx, s) => {
      ctx.fillStyle = '#1b1410';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#33261d';
      for (let y = 2; y < s; y += 4) {
        for (let x = (y % 8 === 2 ? 2 : 4); x < s; x += 4) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }, [1, 1], true);
  }

  _reg(m) {
    this._materials.push(m);
    return m;
  }

  _initMaterials() {
    this.wood = this._reg(new THREE.MeshStandardMaterial({
      color: 0xffffff, map: this.woodTex, bumpMap: this.woodTex, bumpScale: 0.015, roughness: 0.78, metalness: 0.02,
    }));
    this.darkWood = this._reg(new THREE.MeshStandardMaterial({
      color: 0x7c5433, map: this.woodTex, bumpMap: this.woodTex, bumpScale: 0.012, roughness: 0.74, metalness: 0.03,
    }));
    this.brass = this._reg(new THREE.MeshStandardMaterial({
      color: 0xc89e4c, roughness: 0.34, metalness: 0.85,
    }));
    this.iron = this._reg(new THREE.MeshStandardMaterial({
      color: 0x3f4347, roughness: 0.45, metalness: 0.82,
    }));
    this.glass = this._reg(new THREE.MeshPhysicalMaterial({
      color: 0xdff2ea, transparent: true, opacity: 0.14, roughness: 0.08, metalness: 0.02, clearcoat: 1.0, clearcoatRoughness: 0.06, depthWrite: false,
    }));
    this.wax = this._reg(new THREE.MeshPhysicalMaterial({
      color: 0xe6be68, roughness: 0.52, sheen: 0.65, sheenColor: new THREE.Color(0xffe7ab), clearcoat: 0.2,
    }));
    this.waxOld = this._reg(new THREE.MeshStandardMaterial({
      color: 0xa87c32, roughness: 0.82,
    }));
    this.honey = this._reg(new THREE.MeshPhysicalMaterial({
      color: 0xdf8f18, roughness: 0.06, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.04,
      transmission: 0.35, thickness: 0.25, ior: 1.49, envMapIntensity: 1.6,
    }));
    this.soil = this._reg(new THREE.MeshStandardMaterial({
      color: 0xffffff, map: this.soilTex, bumpMap: this.soilTex, bumpScale: 0.02, roughness: 0.96,
    }));
    this.grass = this._reg(new THREE.MeshStandardMaterial({
      color: 0xffffff, map: this.grassTex, roughness: 0.95,
    }));
    this.stone = this._reg(new THREE.MeshStandardMaterial({
      color: 0xffffff, map: this.stoneTex, bumpMap: this.stoneTex, bumpScale: 0.02, roughness: 0.9,
    }));
    this.moss = this._reg(new THREE.MeshStandardMaterial({
      color: 0x4b6e32, roughness: 0.95,
    }));
    this.water = this._reg(new THREE.MeshPhysicalMaterial({
      color: 0x4d8fa3, roughness: 0.08, metalness: 0.05, clearcoat: 1.0, transparent: true, opacity: 0.82,
    }));
    this.chitinDark = this._reg(new THREE.MeshPhysicalMaterial({
      color: 0x261a12, roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.25,
    }));
    this.chitinAmber = this._reg(new THREE.MeshPhysicalMaterial({
      color: 0xd99226, roughness: 0.38, clearcoat: 0.35,
    }));
    this.beeEye = this._reg(new THREE.MeshPhysicalMaterial({
      color: 0xffffff, map: this.eyeTex, roughness: 0.22, clearcoat: 0.7,
    }));
    this.beeHair = this._reg(new THREE.MeshStandardMaterial({
      color: 0xc89b4b, roughness: 0.92,
    }));
    this.wing = this._reg(new THREE.MeshPhysicalMaterial({
      color: 0xffffff, map: this.wingTex, transparent: true, opacity: 0.78, roughness: 0.16,
      iridescence: 0.55, iridescenceIOR: 1.35, side: THREE.DoubleSide, depthWrite: false,
    }));
    this.pollenMat = this._reg(new THREE.MeshStandardMaterial({
      color: 0xf4b928, roughness: 0.88,
    }));
  }

  dispose() {
    for (const t of this._textures) t.dispose();
    for (const m of this._materials) m.dispose();
  }
}
