import * as THREE from 'three';
import { fbm2D, hash2D } from '../core/prng.js';

/**
 * Procedural PBR Texture Factory using offscreen canvases.
 * Zero external image dependencies.
 */
export const TextureFactory = {
  createStoneMaps(size = 512) {
    const colCanvas = document.createElement('canvas');
    const bumpCanvas = document.createElement('canvas');
    const roughCanvas = document.createElement('canvas');
    colCanvas.width = bumpCanvas.width = roughCanvas.width = size;
    colCanvas.height = bumpCanvas.height = roughCanvas.height = size;

    const cCtx = colCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');
    const rCtx = roughCanvas.getContext('2d');

    const cImg = cCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const n1 = fbm2D(u * 7.5, v * 7.5, 4);
        const n2 = fbm2D(u * 28.0 + 4.1, v * 28.0 + 1.9, 3);
        const grain = hash2D(x, y) * 0.09;

        // Microcracks & natural wear
        const crackWave = Math.abs(fbm2D(u * 12 + 8, v * 12 + 3, 3) - 0.5);
        const crack = crackWave < 0.019 ? (0.019 - crackWave) / 0.019 : 0;

        // Lichen & moss patches along damp edges
        const edgeFactor = Math.max(0, 1 - Math.min(u, 1 - u, v, 1 - v) * 6.0);
        const mossNoise = fbm2D(u * 10.2 + 15, v * 10.2 + 22, 3);
        const mossMask = Math.max(0, Math.min(1, (mossNoise - 0.50 + edgeFactor * 0.28) * 3.8));

        let r = 154 + n1 * 46 + n2 * 18 - crack * 58 - grain * 30;
        let g = 138 + n1 * 40 + n2 * 14 - crack * 52 - grain * 26;
        let b = 116 + n1 * 32 + n2 * 10 - crack * 46 - grain * 22;

        if (mossMask > 0.02) {
          const mr = 58 + n2 * 24;
          const mg = 94 + n1 * 36;
          const mb = 42 + n2 * 14;
          r = r * (1 - mossMask) + mr * mossMask;
          g = g * (1 - mossMask) + mg * mossMask;
          b = b * (1 - mossMask) + mb * mossMask;
        }

        const idx = (y * size + x) * 4;
        cImg.data[idx] = Math.max(0, Math.min(255, r));
        cImg.data[idx + 1] = Math.max(0, Math.min(255, g));
        cImg.data[idx + 2] = Math.max(0, Math.min(255, b));
        cImg.data[idx + 3] = 255;

        const hVal = Math.max(0, Math.min(255, (n1 * 0.55 + n2 * 0.35 + grain - crack * 0.45 + mossMask * 0.12) * 255));
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = hVal;
        bImg.data[idx + 3] = 255;

        const roughVal = Math.max(122, Math.min(248, (0.72 + (1 - n1) * 0.2 + mossMask * 0.14 + crack * 0.1) * 255));
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = roughVal;
        rImg.data[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const map = new THREE.CanvasTexture(colCanvas);
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    [map, bumpMap, roughnessMap].forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
    });
    return { map, bumpMap, roughnessMap };
  },

  createTerrainMap(size = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const n1 = fbm2D(u * 12, v * 12, 4);
        const n2 = fbm2D(u * 36 + 7, v * 36 + 3, 2);
        const clover = Math.max(0, fbm2D(u * 18 + 20, v * 18 + 11, 3) - 0.56) * 2.2;

        const r = 46 + n1 * 28 + n2 * 12 - clover * 10;
        const g = 74 + n1 * 38 + n2 * 16 + clover * 24;
        const b = 40 + n1 * 18 + n2 * 8 - clover * 6;

        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, r));
        img.data[idx + 1] = Math.max(0, Math.min(255, g));
        img.data[idx + 2] = Math.max(0, Math.min(255, b));
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    return tex;
  },

  createWoodMaps(size = 512) {
    const colCanvas = document.createElement('canvas');
    const bumpCanvas = document.createElement('canvas');
    colCanvas.width = bumpCanvas.width = size;
    colCanvas.height = bumpCanvas.height = size;
    const cCtx = colCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');
    const cImg = cCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const warp = fbm2D(u * 4, v * 12, 3) * 0.16;
        const rings = Math.sin((u * 24 + warp * 18) * Math.PI) * 0.5 + 0.5;
        const fine = fbm2D(u * 40, v * 6, 3);
        const weather = fbm2D(u * 8 + 3, v * 8 + 9, 3);

        const r = 92 + rings * 36 + fine * 18 - weather * 18;
        const g = 64 + rings * 26 + fine * 13 - weather * 12;
        const b = 42 + rings * 16 + fine * 8 - weather * 8;

        const idx = (y * size + x) * 4;
        cImg.data[idx] = Math.max(0, Math.min(255, r));
        cImg.data[idx + 1] = Math.max(0, Math.min(255, g));
        cImg.data[idx + 2] = Math.max(0, Math.min(255, b));
        cImg.data[idx + 3] = 255;

        const h = Math.max(0, Math.min(255, (rings * 0.5 + fine * 0.5) * 255));
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = h;
        bImg.data[idx + 3] = 255;
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    const map = new THREE.CanvasTexture(colCanvas);
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    [map, bumpMap].forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
    });
    return { map, bumpMap };
  },

  createTerracottaMap(size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const n = fbm2D(u * 10, v * 10, 3);
        const patina = fbm2D(u * 6 + 9, v * 6 + 2, 3);
        const dampBottom = Math.max(0, (v - 0.65) * 2.2);
        const r = 178 + n * 28 - dampBottom * 45 + (patina > 0.68 ? 22 : 0);
        const g = 96 + n * 20 - dampBottom * 24 + (patina > 0.68 ? 24 : 0);
        const b = 64 + n * 14 - dampBottom * 16 + (patina > 0.68 ? 22 : 0);
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, r));
        img.data[idx + 1] = Math.max(0, Math.min(255, g));
        img.data[idx + 2] = Math.max(0, Math.min(255, b));
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createMedallionTexture(num) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;

    const grad = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, 124);
    grad.addColorStop(0, '#8f6a38');
    grad.addColorStop(0.55, '#593e1e');
    grad.addColorStop(0.86, '#3a2712');
    grad.addColorStop(1, '#26180a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.lineWidth = 14;
    const rimGrad = ctx.createLinearGradient(0, 0, size, size);
    rimGrad.addColorStop(0, '#f8dc98');
    rimGrad.addColorStop(0.5, '#b8883e');
    rimGrad.addColorStop(1, '#6f4c1f');
    ctx.strokeStyle = rimGrad;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 224, 152, 0.55)';
    ctx.stroke();

    ctx.font = '700 132px "Playfair Display", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(18, 10, 4, 0.65)';
    ctx.fillText(String(num), cx + 4, cy + 10);

    const numGrad = ctx.createLinearGradient(cx, cy - 60, cx, cy + 60);
    numGrad.addColorStop(0, '#fff3cd');
    numGrad.addColorStop(0.5, '#f2c872');
    numGrad.addColorStop(1, '#b88435');
    ctx.fillStyle = numGrad;
    ctx.fillText(String(num), cx, cy + 5);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  },

  createLeafTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.beginPath();
    ctx.moveTo(0, -56);
    ctx.bezierCurveTo(38, -32, 42, 24, 0, 56);
    ctx.bezierCurveTo(-42, 24, -38, -32, 0, -56);
    ctx.closePath();

    const g = ctx.createLinearGradient(0, -56, 0, 56);
    g.addColorStop(0, '#a8c966');
    g.addColorStop(0.55, '#59823c');
    g.addColorStop(1, '#365826');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle = 'rgba(218, 240, 156, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(0, 50);
    ctx.stroke();
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createButterflyWingTexture(palette = ['#f6d38b', '#5eead4']) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    ctx.beginPath();
    ctx.moveTo(6, 68);
    ctx.bezierCurveTo(28, 12, 108, 10, 118, 48);
    ctx.bezierCurveTo(122, 74, 86, 86, 54, 78);
    ctx.bezierCurveTo(96, 86, 106, 114, 72, 120);
    ctx.bezierCurveTo(38, 124, 14, 96, 6, 68);
    ctx.closePath();

    const g = ctx.createLinearGradient(6, 20, 116, 114);
    g.addColorStop(0, palette[0]);
    g.addColorStop(0.65, palette[1]);
    g.addColorStop(1, 'rgba(20, 42, 38, 0.85)');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(22, 28, 26, 0.6)';
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createSoftGlowTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 248, 220, 1)');
    g.addColorStop(0.35, 'rgba(255, 224, 150, 0.55)');
    g.addColorStop(1, 'rgba(255, 210, 120, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
  }
};
