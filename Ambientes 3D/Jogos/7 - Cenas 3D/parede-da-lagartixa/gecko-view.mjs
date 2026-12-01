// gecko-view.mjs — camada de renderização da Parede da Lagartixa.
// Geometria procedural, materiais PBR, luz rasante, lagartixa articulada,
// trilha de contato e visualização abstrata das forças de aderência.

import * as T from '../../../Sistema/shared/vendor/three.module.js';
import {
  BRICK_RECT,
  CORNICE_Y,
  MATERIALS,
  REGIONS,
  WINDOW_RECT,
  add,
  clamp,
  cross,
  dot,
  len,
  mul,
  norm,
  sub,
} from './gecko-state.mjs';

const WALL_X0 = -4;
const WALL_X1 = 2.6;
const WALL_Y0 = 0;
const WALL_Y1 = 4;
const CORNER_Z1 = 2.6;
const SILL_Y = WINDOW_RECT[1];
const SILL_DEPTH = 0.5;
const TILE = 0.36;

const QUALITY = {
  low: { pixelRatio: 1, shadow: 0, texture: 256, trail: 40, contacts: false },
  medium: { pixelRatio: 1.35, shadow: 1024, texture: 512, trail: 70, contacts: true },
  high: { pixelRatio: 2, shadow: 2048, texture: 1024, trail: 90, contacts: true },
};

function seeded(seed) {
  let value = seed % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
}

function hexToRgb(hex) {
  const value = parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function noiseTexture(size, { base, spread = 18, grain = 0.5, seed = 7, blotch = 0 }) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const random = seeded(seed);
  const [r0, g0, b0] = hexToRgb(base);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const broad = Math.sin(x * 0.021 + seed * 0.7) * Math.cos(y * 0.017 - seed * 0.3) * spread * 0.35;
      const patch = blotch
        ? Math.sin(x * 0.009 + seed) * Math.cos(y * 0.011 - seed) * blotch * 6
        : 0;
      const fine = (random() - 0.5) * spread * grain;
      const speck = random() > 0.985 ? -(8 + random() * 14) : 0;
      image.data[i] = clamp(r0 + broad + patch + fine + speck, 0, 255);
      image.data[i + 1] = clamp(g0 + broad * 0.92 + patch * 0.7 + fine + speck, 0, 255);
      image.data[i + 2] = clamp(b0 + broad * 0.78 + patch * 0.5 + fine + speck, 0, 255);
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function brickTexture(size, seed = 11) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = seeded(seed);
  ctx.fillStyle = '#6d6058';
  ctx.fillRect(0, 0, size, size);
  const rows = 10;
  const height = size / rows;
  for (let row = 0; row < rows; row++) {
    const offset = (row % 2) * (size / 8);
    for (let col = -1; col < 5; col++) {
      const x = col * (size / 4) + offset + 3;
      const y = row * height + 3;
      const w = size / 4 - 6;
      const h = height - 6;
      const tone = 0.55 + random() * 0.35;
      ctx.fillStyle = `rgb(${Math.round(150 * tone)},${Math.round(88 * tone)},${Math.round(66 * tone)})`;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = `rgba(255,235,215,${0.05 + random() * 0.08})`;
      ctx.fillRect(x, y, w, h * 0.35);
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  return texture;
}

function lamellaTexture(size = 256) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c9b08a';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(90,66,45,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 46; i++) {
    const angle = (i / 46) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2);
    ctx.lineTo(size / 2 + Math.cos(angle) * size * 0.48, size / 2 + Math.sin(angle) * size * 0.48);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,245,225,0.35)';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.12, 0, Math.PI * 2);
  ctx.fill();
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function shadowTexture(size = 128) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(24,14,8,0.55)');
  gradient.addColorStop(0.55, 'rgba(24,14,8,0.22)');
  gradient.addColorStop(1, 'rgba(24,14,8,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new T.CanvasTexture(canvas);
}

function segmentMesh(material, radius = 0.006) {
  const geometry = new T.CylinderGeometry(radius * 0.8, radius, 1, 8, 1, false);
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = true;
  return mesh;
}

function orientSegment(mesh, from, to) {
  const direction = sub(to, from);
  const length = len(direction) || 0.0001;
  const mid = add(from, mul(direction, 0.5));
  mesh.position.set(mid[0], mid[1], mid[2]);
  const up = new T.Vector3(direction[0] / length, direction[1] / length, direction[2] / length);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), up);
  mesh.scale.set(1, length, 1);
}

export class WallView {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.quality = options.quality ?? 'medium';
    this.profile = QUALITY[this.quality] ?? QUALITY.medium;
    this.disposables = [];
    this.pads = new Map();
    this.zones = new Map();
    this.showForces = false;
    this.macro = false;
    this.orbit = { yaw: 0.18, pitch: 0.12 };
    this.zoom = 1;
    this.cameraTarget = new T.Vector3(0, 1.6, 0);
    this.smoothTarget = new T.Vector3(0, 1.6, 0);
    this.frame = 0;
    this.stats = { drawCalls: 0, triangles: 0 };

    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: this.quality !== 'low',
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;

    this.scene = new T.Scene();
    this.scene.background = new T.Color('#241a14');
    this.scene.fog = new T.Fog('#241a14', 7, 18);

    this.camera = new T.PerspectiveCamera(46, 1, 0.02, 60);
    this.camera.position.set(0, 1.8, 3.2);

    this.buildLights();
    this.buildRoom();
    this.buildGecko();
    this.buildOverlays();
    this.resize();
  }

  track(...objects) {
    this.disposables.push(...objects);
    return objects[0];
  }

  buildLights() {
    this.scene.add(new T.HemisphereLight('#ffd9b0', '#2a1b12', 0.38));
    const key = new T.DirectionalLight('#ffcf9a', 1.45);
    key.position.set(-3.4, 2.4, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(this.profile.shadow || 512, this.profile.shadow || 512);
    key.shadow.camera.near = 0.4;
    key.shadow.camera.far = 14;
    key.shadow.camera.left = -5;
    key.shadow.camera.right = 5;
    key.shadow.camera.top = 5;
    key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0012;
    key.shadow.normalBias = 0.012;
    this.scene.add(key);
    this.keyLight = key;

    const rim = new T.DirectionalLight('#9fc4ff', 0.42);
    rim.position.set(4.2, 1.6, -2.4);
    this.scene.add(rim);

    const bounce = new T.PointLight('#ff9a5c', 0.38, 9, 2);
    bounce.position.set(0.6, 0.7, 1.8);
    this.scene.add(bounce);
  }

  buildRoom() {
    const size = this.profile.texture;
    this.textures = {
      plaster: noiseTexture(size, { base: '#d8c4a5', spread: 26, seed: 3, blotch: 0.05 }),
      smooth: noiseTexture(Math.min(size, 512), { base: '#b9c6c9', spread: 8, seed: 21, grain: 0.3 }),
      rough: noiseTexture(size, { base: '#b89a7c', spread: 34, seed: 44, blotch: 0.09 }),
      brick: brickTexture(size),
      lamella: lamellaTexture(256),
      shadow: shadowTexture(128),
      floor: noiseTexture(Math.min(size, 512), { base: '#6b5342', spread: 22, seed: 9 }),
    };

    const regionMaterials = {};
    const makeRegionMaterial = (region, texture, repeat) => {
      const material = new T.MeshStandardMaterial({
        map: texture,
        bumpMap: texture,
        bumpScale: 0.02,
        roughness: 0.92,
        metalness: 0,
        color: '#ffffff',
      });
      material.map = texture.clone();
      material.map.needsUpdate = true;
      material.map.repeat.set(repeat[0], repeat[1]);
      material.bumpMap = material.map;
      regionMaterials[region] = material;
      this.track(material, material.map);
      return material;
    };

    this.regionMaterials = regionMaterials;
    const plasterMat = makeRegionMaterial('parede', this.textures.plaster, [3.2, 2]);
    this.textures.brick.repeat.set(2, 2);
    const brickMat = new T.MeshStandardMaterial({
      map: this.textures.brick,
      bumpMap: this.textures.brick,
      bumpScale: 0.035,
      roughness: 0.96,
    });
    this.track(brickMat);
    const cornerMat = makeRegionMaterial('canto', this.textures.plaster, [1.4, 2]);
    const corniceMat = makeRegionMaterial('cunca', this.textures.smooth, [6, 0.9]);
    const ceilingMat = makeRegionMaterial('teto', this.textures.plaster, [3, 1.4]);
    const sillMat = makeRegionMaterial('peitoril', this.textures.plaster, [0.6, 0.3]);
    regionMaterials.tijolo = brickMat;

    const wallGroup = new T.Group();
    const addQuad = (material, w, h, position, rotationY = 0) => {
      const geometry = new T.PlaneGeometry(w, h, 1, 1);
      const mesh = new T.Mesh(geometry, material);
      mesh.position.set(position[0], position[1], position[2]);
      mesh.rotation.y = rotationY;
      mesh.receiveShadow = true;
      this.track(geometry);
      wallGroup.add(mesh);
      return mesh;
    };

    const [bx0, by0, bx1, by1] = BRICK_RECT;
    // Trecho decorativo à esquerda: mantém o ambiente fechado sem alargar o navmesh.
    addQuad(plasterMat, 3, WALL_Y1 - WALL_Y0, [WALL_X0 - 1.5, 2, 0]);
    addQuad(plasterMat, bx0 - WALL_X0, WALL_Y1 - WALL_Y0, [(WALL_X0 + bx0) / 2, 2, 0]);
    addQuad(plasterMat, WALL_X1 - bx1, WALL_Y1 - WALL_Y0, [(bx1 + WALL_X1) / 2, 2, 0]);
    addQuad(plasterMat, bx1 - bx0, by0 - WALL_Y0, [(bx0 + bx1) / 2, by0 / 2, 0]);
    addQuad(plasterMat, bx1 - bx0, WALL_Y1 - by1, [(bx0 + bx1) / 2, (by1 + WALL_Y1) / 2, 0]);
    addQuad(brickMat, bx1 - bx0, by1 - by0, [(bx0 + bx1) / 2, (by0 + by1) / 2, -0.022]);

    // Faixa lisa no topo da parede e do canto.
    const cornice = new T.Mesh(new T.PlaneGeometry(WALL_X1 - WALL_X0 + 3, WALL_Y1 - CORNICE_Y), corniceMat);
    cornice.position.set((WALL_X0 + WALL_X1) / 2 - 1.5, (CORNICE_Y + WALL_Y1) / 2, 0.004);
    cornice.receiveShadow = true;
    this.track(cornice.geometry);
    wallGroup.add(cornice);

    // Canto da janela.
    const [wz0, wy0, wz1, wy1] = WINDOW_RECT;
    const cornerFace = (z0, z1, y0, y1) => {
      const geometry = new T.PlaneGeometry(z1 - z0, y1 - y0);
      const mesh = new T.Mesh(geometry, cornerMat);
      mesh.position.set(WALL_X1, (y0 + y1) / 2, (z0 + z1) / 2);
      mesh.rotation.y = -Math.PI / 2;
      mesh.receiveShadow = true;
      this.track(geometry);
      wallGroup.add(mesh);
      return mesh;
    };
    cornerFace(0, wz0, 0, WALL_Y1);
    cornerFace(wz1, CORNER_Z1, 0, WALL_Y1);
    cornerFace(wz0, wz1, 0, wy0);
    cornerFace(wz0, wz1, wy1, WALL_Y1);

    const corniceCorner = new T.Mesh(new T.PlaneGeometry(CORNER_Z1, WALL_Y1 - CORNICE_Y), corniceMat);
    corniceCorner.position.set(WALL_X1 - 0.004, (CORNICE_Y + WALL_Y1) / 2, CORNER_Z1 / 2);
    corniceCorner.rotation.y = -Math.PI / 2;
    corniceCorner.receiveShadow = true;
    this.track(corniceCorner.geometry);
    wallGroup.add(corniceCorner);

    // Peitoril e moldura da janela.
    const frameMat = new T.MeshStandardMaterial({ color: '#7c5a3c', roughness: 0.62, metalness: 0.04 });
    this.track(frameMat);
    const frameParts = [
      [SILL_DEPTH, 0.06, wz1 - wz0, WALL_X1 - SILL_DEPTH / 2, SILL_Y, (wz0 + wz1) / 2],
      [0.06, wy1 - wy0, 0.06, WALL_X1 - 0.03, (wy0 + wy1) / 2, wz0],
      [0.06, wy1 - wy0, 0.06, WALL_X1 - 0.03, (wy0 + wy1) / 2, wz1],
      [0.06, 0.06, wz1 - wz0, WALL_X1 - 0.03, wy1, (wz0 + wz1) / 2],
    ];
    for (const [w, h, d, px, py, pz] of frameParts) {
      const geometry = new T.BoxGeometry(w, h, d);
      const mesh = new T.Mesh(geometry, frameMat);
      mesh.position.set(px, py, pz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.track(geometry);
      wallGroup.add(mesh);
    }
    const sill = new T.Mesh(new T.BoxGeometry(SILL_DEPTH, 0.035, wz1 - wz0), sillMat);
    sill.position.set(WALL_X1 - SILL_DEPTH / 2, SILL_Y - 0.017, (wz0 + wz1) / 2);
    sill.castShadow = true;
    sill.receiveShadow = true;
    this.track(sill.geometry);
    wallGroup.add(sill);

    // Teto.
    const ceiling = new T.Mesh(new T.PlaneGeometry(WALL_X1 - WALL_X0 + 3, CORNER_Z1), ceilingMat);
    ceiling.position.set((WALL_X0 + WALL_X1) / 2 - 1.5, WALL_Y1, CORNER_Z1 / 2);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.receiveShadow = true;
    this.track(ceiling.geometry);
    wallGroup.add(ceiling);

    // Piso e fundo da sala.
    const floorMat = new T.MeshStandardMaterial({
      map: this.textures.floor,
      bumpMap: this.textures.floor,
      bumpScale: 0.03,
      roughness: 0.88,
    });
    this.textures.floor.repeat.set(9, 9);
    this.track(floorMat);
    const floor = new T.Mesh(new T.PlaneGeometry(14, 14), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, WALL_Y0, 3);
    floor.receiveShadow = true;
    this.track(floor.geometry);
    wallGroup.add(floor);

    this.scene.add(wallGroup);
    this.wallGroup = wallGroup;
  }

  buildGecko() {
    this.gecko = new T.Group();
    this.scene.add(this.gecko);
    this.limbs = new T.Group();
    this.scene.add(this.limbs);

    const skin = new T.MeshStandardMaterial({
      color: '#7c8f6a',
      roughness: 0.55,
      metalness: 0.02,
    });
    const belly = new T.MeshStandardMaterial({ color: '#d9d3b0', roughness: 0.7 });
    const eye = new T.MeshStandardMaterial({ color: '#12100e', roughness: 0.25 });
    this.track(skin, belly, eye);

    const bodyGeometry = new T.SphereGeometry(0.5, 22, 16);
    this.track(bodyGeometry);
    const body = new T.Mesh(bodyGeometry, skin);
    body.scale.set(0.035, 0.026, 0.075);
    body.castShadow = true;
    this.gecko.add(body);

    const bellyGeometry = new T.SphereGeometry(0.5, 16, 12);
    this.track(bellyGeometry);
    const bellyMesh = new T.Mesh(bellyGeometry, belly);
    bellyMesh.scale.set(0.03, 0.012, 0.062);
    bellyMesh.position.y = -0.016;
    this.gecko.add(bellyMesh);

    const headGeometry = new T.SphereGeometry(0.5, 20, 14);
    this.track(headGeometry);
    const head = new T.Mesh(headGeometry, skin);
    head.scale.set(0.03, 0.024, 0.034);
    head.position.set(0, 0.004, 0.055);
    head.castShadow = true;
    this.gecko.add(head);

    const eyeGeometry = new T.SphereGeometry(0.5, 10, 8);
    this.track(eyeGeometry);
    for (const side of [-1, 1]) {
      const eyeMesh = new T.Mesh(eyeGeometry, eye);
      eyeMesh.scale.set(0.009, 0.009, 0.009);
      eyeMesh.position.set(side * 0.02, 0.016, 0.062);
      this.gecko.add(eyeMesh);
    }

    this.tail = [];
    const tailMaterial = skin;
    for (let i = 0; i < 8; i++) {
      const radius = 0.0085 * (1 - i / 9);
      const geometry = new T.CylinderGeometry(radius * 0.8, radius, 1, 8, 1, true);
      const mesh = new T.Mesh(geometry, tailMaterial);
      mesh.castShadow = true;
      this.track(geometry);
      this.limbs.add(mesh);
      this.tail.push(mesh);
    }

    const padGeometry = new T.SphereGeometry(0.5, 14, 10);
    const padMaterial = new T.MeshStandardMaterial({
      map: this.textures.lamella,
      roughness: 0.68,
      color: '#e6d6b4',
    });
    this.track(padGeometry, padMaterial);

    this.legs = [];
    for (let i = 0; i < 4; i++) {
      const upper = segmentMesh(skin, 0.0065);
      const lower = segmentMesh(skin, 0.0052);
      const pad = new T.Mesh(padGeometry, padMaterial);
      pad.scale.set(0.026, 0.006, 0.026);
      pad.castShadow = true;
      this.limbs.add(upper, lower, pad);
      this.legs.push({ upper, lower, pad });
    }

    const shadowMat = new T.MeshBasicMaterial({
      map: this.textures.shadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    this.track(shadowMat);
    this.contactShadows = [];
    for (let i = 0; i < 4; i++) {
      const mesh = new T.Mesh(new T.PlaneGeometry(0.075, 0.075), shadowMat);
      mesh.rotation.x = -Math.PI / 2;
      this.track(mesh.geometry);
      this.scene.add(mesh);
      this.contactShadows.push(mesh);
    }
  }

  buildOverlays() {
    this.trailPositions = new Float32Array(this.profile.trail * 3);
    this.trailColors = new Float32Array(this.profile.trail * 3);
    const trailGeometry = new T.BufferGeometry();
    trailGeometry.setAttribute('position', new T.BufferAttribute(this.trailPositions, 3));
    trailGeometry.setAttribute('color', new T.BufferAttribute(this.trailColors, 3));
    const trailMaterial = new T.LineBasicMaterial({ vertexColors: true, linewidth: 2 });
    this.trail = new T.Line(trailGeometry, trailMaterial);
    this.trail.frustumCulled = false;
    this.track(trailGeometry, trailMaterial);
    this.scene.add(this.trail);

    this.forceGroup = new T.Group();
    this.forceGroup.visible = false;
    this.scene.add(this.forceGroup);
    this.forceArrows = [];
    this.forceRings = [];
    const arrowMaterial = new T.MeshBasicMaterial({ color: '#8ef0c0', transparent: true, opacity: 0.9 });
    const ringMaterial = new T.MeshBasicMaterial({
      color: '#8ef0c0',
      transparent: true,
      opacity: 0.45,
      side: T.DoubleSide,
      depthWrite: false,
    });
    this.track(arrowMaterial, ringMaterial);
    for (let i = 0; i < 4; i++) {
      const arrow = new T.Mesh(new T.ConeGeometry(0.012, 0.05, 10), arrowMaterial.clone());
      const ring = new T.Mesh(new T.RingGeometry(0.012, 0.026, 20), ringMaterial.clone());
      this.track(arrow.geometry, arrow.material, ring.geometry, ring.material);
      this.forceGroup.add(arrow, ring);
      this.forceArrows.push(arrow);
      this.forceRings.push(ring);
    }

    this.padMaterial = new T.MeshStandardMaterial({
      color: '#8fd8ff',
      emissive: '#1d4d63',
      roughness: 0.35,
      transparent: true,
      opacity: 0.72,
    });
    this.zoneMaterial = new T.MeshBasicMaterial({
      color: '#ff7a6a',
      transparent: true,
      opacity: 0.35,
      side: T.DoubleSide,
      depthWrite: false,
    });
    this.track(this.padMaterial, this.zoneMaterial);

    this.hoverMarker = new T.Mesh(
      new T.RingGeometry(0.026, 0.036, 24),
      new T.MeshBasicMaterial({ color: '#ffe6a8', transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false })
    );
    this.hoverMarker.visible = false;
    this.track(this.hoverMarker.geometry, this.hoverMarker.material);
    this.scene.add(this.hoverMarker);

    this.goalMarker = new T.Group();
    const goalRing = new T.Mesh(
      new T.TorusGeometry(0.055, 0.006, 8, 28),
      new T.MeshBasicMaterial({ color: '#ffd479' })
    );
    this.track(goalRing.geometry, goalRing.material);
    this.goalMarker.add(goalRing);
    this.goalRing = goalRing;
    this.scene.add(this.goalMarker);
  }

  setQuality(quality) {
    if (!QUALITY[quality] || quality === this.quality) return;
    this.quality = quality;
    this.profile = QUALITY[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.profile.pixelRatio));
    this.renderer.shadowMap.enabled = this.profile.shadow > 0;
    this.keyLight.shadow.mapSize.set(this.profile.shadow || 512, this.profile.shadow || 512);
    this.keyLight.castShadow = this.profile.shadow > 0;
    this.resize();
  }

  syncWorld(world) {
    this.world = world;
    const apply = (region, materialId) => {
      const material = MATERIALS[materialId];
      const target = this.regionMaterials[region];
      if (!target || !material) return;
      target.color.set(material.id === 'smooth' ? '#e8f1f2' : '#ffffff');
      target.roughness = 0.98 - material.roughness * 0.55;
      target.bumpScale = 0.004 + material.roughness * 0.05;
    };
    apply('parede', world.materialFor('parede'));
    apply('tijolo', 'rough');
    apply('canto', world.materialFor('canto'));
    apply('cunca', world.materialFor('cunca'));
    apply('teto', world.materialFor('teto'));
    apply('peitoril', world.materialFor('canto'));

    for (const [id, mesh] of this.pads) {
      if (!world.pads.some((p) => p.id === id)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.pads.delete(id);
      }
    }
    for (const pad of world.pads) {
      let mesh = this.pads.get(pad.id);
      if (!mesh) {
        const geometry = new T.CircleGeometry(pad.radius, 28);
        mesh = new T.Mesh(geometry, this.padMaterial);
        this.scene.add(mesh);
        this.pads.set(pad.id, mesh);
      }
      mesh.position.set(pad.p[0] + pad.n[0] * 0.006, pad.p[1] + pad.n[1] * 0.006, pad.p[2] + pad.n[2] * 0.006);
      mesh.lookAt(
        pad.p[0] + pad.n[0],
        pad.p[1] + pad.n[1],
        pad.p[2] + pad.n[2]
      );
    }

    for (const [id, mesh] of this.zones) {
      if (!world.zones.some((z) => z.id === id)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.zones.delete(id);
      }
    }
    for (const zone of world.zones) {
      let mesh = this.zones.get(zone.id);
      if (!mesh) {
        const geometry = new T.RingGeometry(zone.radius * 0.72, zone.radius, 32);
        mesh = new T.Mesh(geometry, this.zoneMaterial);
        this.scene.add(mesh);
        this.zones.set(zone.id, mesh);
      }
      const normal = zone.n ?? [0, 0, 1];
      mesh.position.set(
        zone.p[0] + normal[0] * 0.005,
        zone.p[1] + normal[1] * 0.005,
        zone.p[2] + normal[2] * 0.005
      );
      mesh.quaternion.setFromUnitVectors(
        new T.Vector3(0, 0, 1),
        new T.Vector3(normal[0], normal[1], normal[2])
      );
    }
  }

  setForcesVisible(visible) {
    this.showForces = visible;
    this.forceGroup.visible = visible;
  }

  locate(point) {
    for (const patch of this.world?.patches ?? []) {
      const delta = sub(point, patch.origin);
      const u = dot(delta, patch.uAxis);
      const v = dot(delta, patch.vAxis);
      if (u < -0.02 || u > patch.width + 0.02 || v < -0.02 || v > patch.height + 0.02) continue;
      const onPlane = Math.abs(dot(delta, patch.normal));
      if (onPlane > 0.08) continue;
      return { patchId: patch.id, u: clamp(u, 0, patch.width), v: clamp(v, 0, patch.height), normal: patch.normal, point };
    }
    return null;
  }

  pick(ndcX, ndcY) {
    if (!this.raycaster) this.raycaster = new T.Raycaster();
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    const hits = this.raycaster.intersectObjects(this.wallGroup.children, false);
    for (const hit of hits) {
      const point = [hit.point.x, hit.point.y, hit.point.z];
      const info = this.locate(point);
      if (info) return { ...info, point, distance: hit.distance };
    }
    return null;
  }

  setHover(info) {
    if (!info) {
      this.hoverMarker.visible = false;
      return;
    }
    this.hoverMarker.visible = true;
    this.hoverMarker.position.set(
      info.point[0] + info.normal[0] * 0.008,
      info.point[1] + info.normal[1] * 0.008,
      info.point[2] + info.normal[2] * 0.008
    );
    this.hoverMarker.quaternion.setFromUnitVectors(
      new T.Vector3(0, 0, 1),
      new T.Vector3(info.normal[0], info.normal[1], info.normal[2])
    );
  }

  setMacro(enabled) {
    this.macro = enabled;
  }

  orbitBy(dx, dy) {
    this.orbit.yaw = clamp(this.orbit.yaw + dx, -1.2, 1.2);
    this.orbit.pitch = clamp(this.orbit.pitch + dy, -0.9, 0.9);
  }

  zoomBy(delta) {
    this.zoom = clamp(this.zoom * (1 + delta), 0.55, 3.2);
  }

  resize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.profile.pixelRatio));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  updateGecko(gecko, dt) {
    const body = gecko.body;
    const up = gecko.up;
    const forward = gecko.forward;
    const right = gecko.right;
    const basis = new T.Matrix4().makeBasis(
      new T.Vector3(right[0], right[1], right[2]),
      new T.Vector3(up[0], up[1], up[2]),
      new T.Vector3(forward[0], forward[1], forward[2])
    );
    this.gecko.position.set(body[0], body[1], body[2]);
    this.gecko.quaternion.setFromRotationMatrix(basis);

    const swing = Math.sin(gecko.distance * 26) * 0.5;
    let index = 0;
    for (const leg of this.legs) {
      const foot = gecko.feet[index++];
      const hipLocal = foot.hip;
      const hip = add(
        body,
        add(add(mul(right, hipLocal[0]), mul(forward, hipLocal[2])), mul(up, hipLocal[1] + 0.006))
      );
      const target = add(foot.target, mul(up, foot.lift));
      const direction = sub(target, hip);
      const distance = clamp(len(direction), 0.004, 0.094);
      const along = norm(direction);
      let lateral = cross(along, up);
      if (len(lateral) < 1e-4) lateral = cross(along, right);
      lateral = norm(lateral);
      if (dot(lateral, right) < 0) lateral = mul(lateral, -1);
      const a = (0.05 * 0.05 - 0.046 * 0.046 + distance * distance) / (2 * distance);
      const h = Math.sqrt(Math.max(0, 0.05 * 0.05 - a * a));
      const knee = add(add(hip, mul(along, a)), mul(lateral, h));
      orientSegment(leg.upper, hip, knee);
      orientSegment(leg.lower, knee, target);
      leg.pad.position.set(target[0], target[1], target[2]);
      leg.pad.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        new T.Vector3(up[0], up[1], up[2])
      );
    }

    // Cauda ondulante.
    const tailBase = add(body, mul(forward, -0.045));
    let previous = tailBase;
    for (let i = 0; i < this.tail.length; i++) {
      const t = (i + 1) / this.tail.length;
      const wave = Math.sin(gecko.distance * 12 - i * 0.9) * 0.02 * t;
      const point = add(
        add(tailBase, mul(forward, -0.022 * (i + 1))),
        add(mul(right, wave), mul(up, Math.sin(gecko.distance * 12 - i * 0.9) * 0.008 * t))
      );
      orientSegment(this.tail[i], previous, point);
      previous = point;
    }

    // Sombras de contato.
    index = 0;
    for (const shadow of this.contactShadows) {
      const foot = gecko.feet[index++];
      shadow.position.set(
        foot.target[0] + foot.normal[0] * 0.002,
        foot.target[1] + foot.normal[1] * 0.002,
        foot.target[2] + foot.normal[2] * 0.002
      );
      shadow.lookAt(
        foot.target[0] + foot.normal[0],
        foot.target[1] + foot.normal[1],
        foot.target[2] + foot.normal[2]
      );
      shadow.rotateX(-Math.PI / 2);
      shadow.material.opacity = 0.34 * (0.35 + 0.65 * foot.quality);
      shadow.visible = this.profile.contacts;
    }

    // Visualização das forças.
    if (this.showForces) {
      index = 0;
      for (let i = 0; i < this.forceArrows.length; i++) {
        const foot = gecko.feet[index++];
        const arrow = this.forceArrows[i];
        const ring = this.forceRings[i];
        const strength = clamp(foot.adhesionForce);
        const color = strength > 0.55 ? '#7ef0b4' : strength > 0.28 ? '#ffd166' : '#ff7a6a';
        arrow.material.color.set(color);
        ring.material.color.set(color);
        const scale = 0.5 + strength * 1.4;
        arrow.scale.setScalar(scale);
        arrow.position.set(
          foot.target[0] + foot.normal[0] * 0.03,
          foot.target[1] + foot.normal[1] * 0.03,
          foot.target[2] + foot.normal[2] * 0.03
        );
        arrow.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          new T.Vector3(-foot.normal[0], -foot.normal[1], -foot.normal[2])
        );
        ring.position.set(
          foot.target[0] + foot.normal[0] * 0.004,
          foot.target[1] + foot.normal[1] * 0.004,
          foot.target[2] + foot.normal[2] * 0.004
        );
        ring.quaternion.setFromUnitVectors(
          new T.Vector3(0, 0, 1),
          new T.Vector3(foot.normal[0], foot.normal[1], foot.normal[2])
        );
        ring.scale.setScalar(0.6 + foot.area * 1.5);
      }
    }
  }

  updateTrail(gecko) {
    const points = gecko.trail.slice(-this.profile.trail);
    const position = this.trail.geometry.getAttribute('position');
    const color = this.trail.geometry.getAttribute('color');
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      position.setXYZ(
        i,
        point.p[0] + point.n[0] * 0.008,
        point.p[1] + point.n[1] * 0.008,
        point.p[2] + point.n[2] * 0.008
      );
      const quality = clamp(point.quality);
      color.setXYZ(
        i,
        0.25 + quality * 0.55,
        0.45 + quality * 0.45,
        0.35 + (1 - quality) * 0.4
      );
    }
    for (let i = points.length; i < this.profile.trail; i++) {
      position.setXYZ(i, 0, -50, 0);
      color.setXYZ(i, 0, 0, 0);
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
    this.trail.geometry.setDrawRange(0, Math.max(points.length, 0));
  }

  updateGoal(gecko) {
    if (!gecko.goal) {
      this.goalMarker.visible = false;
      return;
    }
    this.goalMarker.visible = true;
    const node = gecko.world.nearestNode(gecko.goal, 1.2);
    if (!node) return;
    this.goalMarker.position.set(
      node.p[0] + node.n[0] * 0.012,
      node.p[1] + node.n[1] * 0.012,
      node.p[2] + node.n[2] * 0.012
    );
    this.goalMarker.quaternion.setFromUnitVectors(
      new T.Vector3(0, 0, 1),
      new T.Vector3(node.n[0], node.n[1], node.n[2])
    );
    this.goalRing.rotation.z += 0.01;
  }

  updateCamera(gecko, dt) {
    const target = new T.Vector3(
      gecko.body[0],
      gecko.body[1],
      gecko.body[2]
    );
    this.cameraTarget.copy(target);
    const smoothing = 1 - Math.exp(-4.5 * dt);
    this.smoothTarget.lerp(this.cameraTarget, smoothing);

    const distance = (this.macro ? 0.26 : 0.78) / this.zoom;
    const yaw = this.orbit.yaw + (this.macro ? 0 : 0.0);
    const pitch = this.macro ? 0.9 : this.orbit.pitch + 0.12;
    const offset = new T.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch) + 0.12,
      Math.cos(yaw) * Math.cos(pitch)
    ).multiplyScalar(distance);
    const desired = this.smoothTarget.clone().add(offset);
    if (this.macro) {
      const foot = gecko.feet[0];
      desired.set(foot.target[0], foot.target[1], foot.target[2])
        .add(new T.Vector3(0.12, 0.16, 0.2));
      this.camera.position.lerp(desired, 1 - Math.exp(-8 * dt));
      this.camera.lookAt(foot.target[0], foot.target[1], foot.target[2]);
      return;
    }
    this.camera.position.lerp(desired, 1 - Math.exp(-5 * dt));
    this.camera.lookAt(this.smoothTarget);
  }

  render(gecko, dt) {
    this.updateGecko(gecko, dt);
    this.updateTrail(gecko);
    this.updateGoal(gecko);
    this.updateCamera(gecko, dt);
    this.renderer.render(this.scene, this.camera);
    this.frame++;
    const info = this.renderer.info;
    this.stats = {
      drawCalls: info?.render?.calls ?? 0,
      triangles: info?.render?.triangles ?? 0,
      textures: info?.memory?.textures ?? 0,
      geometries: info?.memory?.geometries ?? 0,
    };
  }

  capture() {
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL('image/png');
  }

  dispose() {
    for (const item of this.disposables) {
      try {
        item.dispose?.();
      } catch (error) {
        void error;
      }
    }
    this.disposables.length = 0;
    this.renderer.dispose();
  }
}
