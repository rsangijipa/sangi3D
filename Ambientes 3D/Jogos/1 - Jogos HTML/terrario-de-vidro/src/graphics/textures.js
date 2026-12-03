import * as THREE from 'three';

/**
 * Local RoundedBoxGeometry builder (zero external addon dependency).
 */
export function createRoundedBoxGeometry(width, height, depth, radius = 0.05, segments = 3) {
  const shape = new THREE.Shape();
  const eps = 0.00001;
  const r = Math.min(radius, width * 0.45, depth * 0.45) - eps;
  const x = -width * 0.5;
  const z = -depth * 0.5;

  shape.moveTo(x, z + r);
  shape.lineTo(x, z + depth - r);
  shape.quadraticCurveTo(x, z + depth, x + r, z + depth);
  shape.lineTo(x + width - r, z + depth);
  shape.quadraticCurveTo(x + width, z + depth, x + width, z + depth - r);
  shape.lineTo(x + width, z + r);
  shape.quadraticCurveTo(x + width, z, x + width - r, z);
  shape.lineTo(x + r, z);
  shape.quadraticCurveTo(x, z, x, z + r);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, height - r * 2),
    bevelEnabled: true,
    bevelSegments: segments,
    steps: 1,
    bevelSize: r,
    bevelThickness: r
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Local Studio PMREM Environment (zero external RoomEnvironment dependency).
 */
export function createStudioEnvironment(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#EAE4D8');

  const panelMat1 = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const panelMat2 = new THREE.MeshBasicMaterial({ color: 0xffe8c8 });
  const panelMat3 = new THREE.MeshBasicMaterial({ color: 0xd8eaf5 });

  const topLight = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), panelMat1);
  topLight.position.set(0, 6, 0);
  topLight.rotation.x = Math.PI / 2;
  envScene.add(topLight);

  const winLeft = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), panelMat2);
  winLeft.position.set(-6, 2.5, 2);
  winLeft.rotation.y = Math.PI / 2;
  envScene.add(winLeft);

  const fillRight = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), panelMat3);
  fillRight.position.set(6, 2.5, -1);
  fillRight.rotation.y = -Math.PI / 2;
  envScene.add(fillRight);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  return envTex;
}

export function createWoodTextures() {
  const w = 1024;
  const h = 512;
  const cCol = document.createElement('canvas');
  cCol.width = w;
  cCol.height = h;
  const ctx = cCol.getContext('2d');
  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const bCtx = cBump.getContext('2d');

  ctx.fillStyle = '#D9C3A3';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  const planks = 4;
  for (let p = 0; p < planks; p++) {
    const y0 = (p / planks) * h;
    const ph = h / planks;
    const shade = (p % 2 === 0 ? 4 : -5) + (Math.random() * 6 - 3);
    ctx.fillStyle = `rgb(${216 + shade}, ${194 + shade}, ${162 + shade})`;
    ctx.fillRect(0, y0, w, ph);

    for (let i = 0; i < 160; i++) {
      const gy = y0 + Math.random() * ph;
      const alpha = 0.04 + Math.random() * 0.08;
      const dark = Math.random() > 0.35;
      ctx.strokeStyle = dark ? `rgba(126, 94, 62, ${alpha})` : `rgba(245, 232, 210, ${alpha * 0.8})`;
      ctx.lineWidth = 0.7 + Math.random() * 2.1;
      ctx.beginPath();
      const amp = 1.5 + Math.random() * 4;
      const freq = 0.004 + Math.random() * 0.008;
      const phase = Math.random() * Math.PI * 2;
      for (let x = 0; x <= w; x += 24) {
        const y = gy + Math.sin(x * freq + phase) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      bCtx.strokeStyle = dark ? 'rgba(40,40,40,0.16)' : 'rgba(210,210,210,0.12)';
      bCtx.lineWidth = ctx.lineWidth;
      bCtx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y = gy + Math.sin(x * freq + phase) * amp;
        if (x === 0) bCtx.moveTo(x, y);
        else bCtx.lineTo(x, y);
      }
      bCtx.stroke();
    }

    ctx.fillStyle = 'rgba(105, 78, 52, 0.24)';
    ctx.fillRect(0, y0, w, 1.5);
    bCtx.fillStyle = '#2a2a2a';
    bCtx.fillRect(0, y0, w, 2);
  }

  const map = new THREE.CanvasTexture(cCol);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.2, 1.6);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.2, 1.6);
  return { map, bumpMap };
}

export function createGranularTexture(palette, count, minR, maxR, baseColor) {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#555';
  bCtx.fillRect(0, 0, s, s);

  for (let i = 0; i < count; i++) {
    const x = Math.random() * s;
    const y = Math.random() * s;
    const rx = minR + Math.random() * (maxR - minR);
    const ry = rx * (0.65 + Math.random() * 0.55);
    const rot = Math.random() * Math.PI;
    const col = palette[Math.floor(Math.random() * palette.length)];

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();

    bCtx.save();
    bCtx.translate(x, y);
    bCtx.rotate(rot);
    const lum = 135 + Math.floor(Math.random() * 110);
    bCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
    bCtx.beginPath();
    bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.5, 2.5);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.5, 2.5);
  return { map, bumpMap };
}

export function createVeinedLeafTexture(baseHex = '#3D764B', veinHex = '#C8E6B8') {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.bezierCurveTo(42, -30, 44, 28, 0, 56);
  ctx.bezierCurveTo(-44, 28, -42, -30, 0, -56);
  ctx.closePath();
  ctx.fillStyle = baseHex;
  ctx.fill();

  ctx.strokeStyle = veinHex;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(0, 50);
  for (let v = -32; v <= 32; v += 16) {
    ctx.moveTo(0, v);
    ctx.quadraticCurveTo(16, v - 6, 26, v - 14);
    ctx.moveTo(0, v);
    ctx.quadraticCurveTo(-16, v - 6, -26, v - 14);
  }
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLinenTexture(baseHex, stripeHex) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < s; i += 4) {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(i, 0, 1, s);
    ctx.fillStyle = 'rgba(40,30,20,0.05)';
    ctx.fillRect(0, i, s, 1);
  }
  ctx.fillStyle = stripeHex;
  ctx.globalAlpha = 0.22;
  ctx.fillRect(0, s * 0.42, s, s * 0.16);
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createCorkTexture() {
  return createGranularTexture(['#B89368', '#A67F54', '#C7A67B', '#8E6942', '#D1B38A'], 900, 2, 7, '#B28C60');
}

export function createContactShadowTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.48);
  g.addColorStop(0, 'rgba(34, 28, 22, 0.46)');
  g.addColorStop(0.55, 'rgba(34, 28, 22, 0.18)');
  g.addColorStop(1, 'rgba(34, 28, 22, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

export function createCausticsTexture() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.1, s * 0.5, s * 0.5, s * 0.46);
  g.addColorStop(0, 'rgba(255, 250, 232, 0.05)');
  g.addColorStop(0.62, 'rgba(255, 248, 220, 0.34)');
  g.addColorStop(0.78, 'rgba(220, 245, 228, 0.24)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(s * 0.5, s * 0.5, s * 0.44, s * 0.32, 0.15, 0, Math.PI * 2);
  ctx.fill();
  return new THREE.CanvasTexture(c);
}

export function createBackdropTexture() {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#F5F1E7');
  g.addColorStop(0.55, '#EAE3D5');
  g.addColorStop(1, '#DCD3C3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w * 0.36, h * 0.18);
  ctx.rotate(0.18);
  ctx.fillStyle = 'rgba(255, 250, 236, 0.42)';
  ctx.fillRect(0, 0, 170, 260);
  ctx.fillRect(195, 0, 170, 260);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dynamic condensation droplets with coalescence & gravity runoff trails.
 */
export class CondensationManager {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;

    this.drops = Array.from({ length: 180 }, () => ({
      x: Math.random() * 512,
      y: 50 + Math.random() * 340,
      r: 1.5 + Math.random() * 4.2,
      speed: 0.15 + Math.random() * 0.55,
      threshold: Math.random() * 0.78
    }));
  }

  update(level, dt = 0, onDropRunoff = null) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, 512, 512);
    if (level < 0.04) {
      this.texture.needsUpdate = true;
      return;
    }

    // Mist only builds noticeably above 0.28 and stays in the upper wall so soil & plants remain legible
    const mistStrength = Math.max(0, (level - 0.28) / 0.72);
    if (mistStrength > 0.01) {
      const fogGrad = ctx.createLinearGradient(0, 0, 0, 320);
      fogGrad.addColorStop(0, `rgba(244, 250, 248, ${mistStrength * 0.16})`);
      fogGrad.addColorStop(0.5, `rgba(244, 250, 248, ${mistStrength * 0.22})`);
      fogGrad.addColorStop(0.85, `rgba(244, 250, 248, ${mistStrength * 0.05})`);
      fogGrad.addColorStop(1, 'rgba(244, 250, 248, 0)');
      ctx.fillStyle = fogGrad;
      ctx.fillRect(0, 0, 512, 320);
    }

    for (const d of this.drops) {
      if (level < d.threshold) continue;
      const growth = Math.min(1, (level - d.threshold) / 0.35);
      if (dt > 0 && growth > 0.72 && level > 0.42) {
        d.y += d.speed * dt * 24 * level;
        if (d.y > 410) {
          d.y = 48 + Math.random() * 60;
          if (onDropRunoff && Math.random() < 0.06) onDropRunoff();
        }
      }
      const rr = d.r * (0.45 + growth * 0.75);
      ctx.fillStyle = `rgba(180, 200, 194, ${0.28 * growth})`;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + 1, rr, rr * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 255, 255, ${0.68 * growth})`;
      ctx.beginPath();
      ctx.arc(d.x - rr * 0.28, d.y - rr * 0.28, rr * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    this.texture.needsUpdate = true;
  }
}
