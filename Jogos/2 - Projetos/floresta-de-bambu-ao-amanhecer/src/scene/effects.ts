import * as THREE from 'three';
import { createRng } from './noise';
import type { BambooTextureLibrary } from './pbr';
import { BRIDGES, groundHeightAt, streamCenterX, WATER_LEVEL } from './terrain';
import type { QualityLevel } from '../types';

export interface ForestEffectsSystem {
  group: THREE.Group;
  spawnDetachedLeaves: (x: number, y: number, z: number, count?: number) => void;
  applyQuality: (q: QualityLevel) => void;
  update: (
    elapsed: number,
    dt: number,
    cameraPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    shaftColor: THREE.Color,
    shaftOpacity: number,
    mistColor: THREE.Color,
    mistDensity: number,
    windDirX: number,
    windDirZ: number,
    windStrength: number,
    rainIntensity: number,
    fireflyIntensity: number,
    reducedMotion: boolean
  ) => void;
  dispose: () => void;
}

interface FallingLeaf {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  phase: number;
  scale: number;
  age: number;
  maxAge: number;
}

export function createForestEffectsSystem(
  textures: BambooTextureLibrary
): ForestEffectsSystem {
  const group = new THREE.Group();
  group.name = 'ForestEffectsSystem';
  const rng = createRng(40491);
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Volumetric Dawn Sunbeams (God Rays) piercing canopy gaps
  // Uses additive soft noise shader with BOTH distance fade AND camera-proximity fade (never turns into a white veil!)
  const shaftCount = 9;
  const shaftAnchors = [
    new THREE.Vector3(BRIDGES[0].centerX + 0.8, 0.2, BRIDGES[0].centerZ - 0.6),
    new THREE.Vector3(BRIDGES[0].centerX + 4.8, 0.3, 3.2),
    new THREE.Vector3(-4.5, 0.2, 7.5),
    new THREE.Vector3(5.2, 0.3, -5.8),
    new THREE.Vector3(-2.4, 0.2, -9.2),
    new THREE.Vector3(BRIDGES[1].centerX + 1.1, 0.2, BRIDGES[1].centerZ + 0.4),
    new THREE.Vector3(-8.8, 0.4, -2.5),
    new THREE.Vector3(9.4, 0.3, 6.2),
    new THREE.Vector3(1.5, 0.2, 13.0),
  ];

  const shaftGeo = new THREE.CylinderGeometry(1.15, 2.85, 24, 14, 1, true);
  // Shift pivot to bottom so it sits on forest floor and tilts toward sun
  shaftGeo.translate(0, 12, 0);
  disposables.push(shaftGeo);

  const shaftUniforms = {
    uColor: { value: new THREE.Color('#ffe0ab') },
    uOpacity: { value: 0.22 },
    uTime: { value: 0 },
  };

  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: shaftUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // Soft fresnel edge attenuation so cylinder edges vanish smoothly
        float edge = pow(abs(dot(normalize(vNormalW), viewDir)), 1.75);
        // Vertical fade at bottom & canopy top
        float vFade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
        // Subtle animated ray striations
        float rays = 0.68 + 0.32 * sin(vUv.x * 31.4159 + uTime * 0.28) * cos(vUv.x * 18.84 - uTime * 0.18);
        // CRITICAL: Camera proximity fade so walking inside a sunbeam never creates a white veil!
        float camDist = length(cameraPosition - vWorldPos);
        float nearFade = smoothstep(2.2, 6.2, camDist);
        float farFade = smoothstep(42.0, 18.0, camDist);

        float alpha = edge * vFade * rays * nearFade * farFade * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  disposables.push(shaftMat);

  const shaftMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < shaftCount; i++) {
    const m = new THREE.Mesh(shaftGeo, shaftMat);
    m.position.copy(shaftAnchors[i]);
    m.position.y = groundHeightAt(m.position.x, m.position.z) - 0.4;
    const s = 0.78 + (i % 3) * 0.22;
    m.scale.set(s, 1, s);
    m.userData.noAO = true;
    m.castShadow = false;
    m.receiveShadow = false;
    m.renderOrder = 4;
    group.add(m);
    shaftMeshes.push(m);
  }

  // 2. Drifting Valley Mist Banks hovering low over creek and clearings
  const mistCount = 26;
  const mistGeo = new THREE.PlaneGeometry(10.5, 4.2);
  disposables.push(mistGeo);
  const mistMat = new THREE.MeshBasicMaterial({
    map: textures.mistTexture,
    color: new THREE.Color('#d8e4dc'),
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(mistMat);

  const mistPlanes: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    baseY: number;
    baseZ: number;
    phase: number;
    speed: number;
  }> = [];

  for (let i = 0; i < mistCount; i++) {
    const z = -26 + (i / mistCount) * 52 + (rng() - 0.5) * 3;
    const alongCreek = i % 2 === 0;
    const x = alongCreek
      ? streamCenterX(z) + (rng() - 0.5) * 5.0
      : (rng() - 0.5) * 32;
    const y = Math.max(WATER_LEVEL + 0.5, groundHeightAt(x, z) + 0.65) + rng() * 1.1;

    const m = new THREE.Mesh(mistGeo, mistMat);
    m.position.set(x, y, z);
    m.scale.set(0.85 + rng() * 0.9, 0.75 + rng() * 0.65, 1);
    m.userData.noAO = true;
    m.renderOrder = 3;
    group.add(m);

    mistPlanes.push({
      mesh: m,
      baseX: x,
      baseY: y,
      baseZ: z,
      phase: rng() * Math.PI * 2,
      speed: 0.12 + rng() * 0.15,
    });
  }

  // 3. GPU Dew & Sunbeam Dust Motes (sparkle brightly inside/near sunbeam anchors!)
  const moteCount = 340;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount * 3);

  for (let i = 0; i < moteCount; i++) {
    // Cluster 60% of motes around sunbeam corridors so they catch volumetric dawn shafts
    const anchor = shaftAnchors[i % shaftAnchors.length];
    const nearShaft = i < moteCount * 0.62;
    const mx = nearShaft
      ? anchor.x + (rng() - 0.5) * 7.5
      : (rng() - 0.5) * 34;
    const my = 0.5 + rng() * 9.5;
    const mz = nearShaft
      ? anchor.z + (rng() - 0.5) * 7.5
      : (rng() - 0.5) * 34;

    motePos[i * 3] = mx;
    motePos[i * 3 + 1] = my;
    motePos[i * 3 + 2] = mz;

    moteSeed[i * 3] = rng() * Math.PI * 2;
    moteSeed[i * 3 + 1] = 0.5 + rng() * 1.1; // size scale
    moteSeed[i * 3 + 2] = nearShaft ? 1.0 : 0.4; // brightness weight
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 3));
  disposables.push(moteGeo);

  const moteUniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(0.84, 0.54) },
    uWindStrength: { value: 0.38 },
    uColor: { value: new THREE.Color('#ffebc2') },
    uOpacity: { value: 0.65 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
  };

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: moteUniforms,
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * (0.35 + uWindStrength * 0.45) + aSeed.x;
        p.x += sin(t * 0.9) * 0.55 + uWindDir.x * sin(t * 0.4) * 0.7;
        p.y += cos(t * 0.7 + aSeed.x) * 0.38;
        p.z += cos(t * 0.85) * 0.55 + uWindDir.y * sin(t * 0.4) * 0.7;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        gl_PointSize = clamp((22.0 * aSeed.y * uPixelRatio) / dist, 1.5, 11.0);
        float twinkle = 0.45 + 0.55 * sin(uTime * 2.2 + aSeed.x * 4.0);
        float distFade = smoothstep(26.0, 6.0, dist) * smoothstep(1.2, 3.0, dist);
        vAlpha = twinkle * distFade * aSeed.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float soft = smoothstep(0.5, 0.06, d);
        float a = soft * vAlpha * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
  disposables.push(moteMat);

  const dewMotes = new THREE.Points(moteGeo, moteMat);
  dewMotes.userData.noAO = true;
  dewMotes.frustumCulled = false;
  dewMotes.renderOrder = 5;
  group.add(dewMotes);

  // 4. Detaching & Fluttering Bamboo Leaves (InstancedMesh pool responding to gusts & collisions)
  const leafPoolSize = 110;
  const singleBladeShape = new THREE.Shape();
  singleBladeShape.moveTo(0, 0);
  singleBladeShape.quadraticCurveTo(0.045, 0.09, 0, 0.24);
  singleBladeShape.quadraticCurveTo(-0.045, 0.09, 0, 0);
  const singleLeafGeo = new THREE.ShapeGeometry(singleBladeShape, 5);
  singleLeafGeo.center();
  disposables.push(singleLeafGeo);

  const fallingLeafMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7ca64e'),
    roughness: 0.56,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  disposables.push(fallingLeafMat);

  const fallingLeafMesh = new THREE.InstancedMesh(singleLeafGeo, fallingLeafMat, leafPoolSize);
  fallingLeafMesh.userData.noAO = true;
  fallingLeafMesh.castShadow = false;
  fallingLeafMesh.receiveShadow = false;
  fallingLeafMesh.frustumCulled = false;

  const leaves: FallingLeaf[] = [];
  for (let i = 0; i < leafPoolSize; i++) {
    leaves.push({
      x: (rng() - 0.5) * 28,
      y: 2 + rng() * 11,
      z: (rng() - 0.5) * 28,
      vx: 0,
      vy: -(0.35 + rng() * 0.4),
      vz: 0,
      rotX: rng() * Math.PI * 2,
      rotY: rng() * Math.PI * 2,
      rotZ: rng() * Math.PI * 2,
      phase: rng() * Math.PI * 2,
      scale: 0.75 + rng() * 0.65,
      age: rng() * 12,
      maxAge: 10 + rng() * 8,
    });
    fallingLeafMesh.setColorAt(
      i,
      new THREE.Color().setHSL(0.2 + rng() * 0.09, 0.42 + rng() * 0.18, 0.44 + rng() * 0.22)
    );
  }
  if (fallingLeafMesh.instanceColor) fallingLeafMesh.instanceColor.needsUpdate = true;
  group.add(fallingLeafMesh);

  let nextLeafCursor = 0;
  function spawnDetachedLeaves(x: number, y: number, z: number, count = 4) {
    for (let i = 0; i < count; i++) {
      const l = leaves[nextLeafCursor];
      nextLeafCursor = (nextLeafCursor + 1) % leafPoolSize;
      l.x = x + (Math.random() - 0.5) * 1.4;
      l.y = y + (Math.random() - 0.5) * 1.2;
      l.z = z + (Math.random() - 0.5) * 1.4;
      l.vx = (Math.random() - 0.5) * 0.8;
      l.vy = -(0.32 + Math.random() * 0.35);
      l.vz = (Math.random() - 0.5) * 0.8;
      l.age = 0;
    }
  }

  // 5. Soft Morning Rain Streaks (GPU LineSegments, visible in Rain preset)
  const rainCount = 420;
  const rainPos = new Float32Array(rainCount * 6);
  const rainMeta = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    const rx = (rng() - 0.5) * 34;
    const ry = rng() * 16;
    const rz = (rng() - 0.5) * 34;
    rainMeta[i * 3] = rx;
    rainMeta[i * 3 + 1] = ry;
    rainMeta[i * 3 + 2] = rz;
    rainPos[i * 6] = rx;
    rainPos[i * 6 + 1] = ry;
    rainPos[i * 6 + 2] = rz;
    rainPos[i * 6 + 3] = rx;
    rainPos[i * 6 + 4] = ry - 0.48;
    rainPos[i * 6 + 5] = rz;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  disposables.push(rainGeo);

  const rainMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#c8deda'),
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  disposables.push(rainMat);
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.userData.noAO = true;
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  group.add(rainLines);

  // 6. Twilight Fireflies drifting softly above the creek
  const fireflyCount = 48;
  const ffGeo = new THREE.BufferGeometry();
  const ffPos = new Float32Array(fireflyCount * 3);
  const ffSeed = new Float32Array(fireflyCount * 2);
  for (let i = 0; i < fireflyCount; i++) {
    const z = (rng() - 0.5) * 28;
    const x = streamCenterX(z) + (rng() - 0.5) * 14;
    ffPos[i * 3] = x;
    ffPos[i * 3 + 1] = Math.max(0.4, groundHeightAt(x, z) + 0.5 + rng() * 2.6);
    ffPos[i * 3 + 2] = z;
    ffSeed[i * 2] = rng() * Math.PI * 2;
    ffSeed[i * 2 + 1] = 0.7 + rng() * 0.7;
  }
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute('aSeed', new THREE.BufferAttribute(ffSeed, 2));
  disposables.push(ffGeo);

  const ffUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.15 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
  };
  const ffMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: ffUniforms,
    vertexShader: `
      attribute vec2 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vPulse;
      void main() {
        vec3 p = position;
        float t = uTime * 0.65 + aSeed.x;
        p.x += sin(t * 1.1) * 0.85;
        p.y += sin(t * 1.6 + aSeed.x) * 0.35;
        p.z += cos(t * 0.9) * 0.85;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((30.0 * aSeed.y * uPixelRatio) / max(1.0, -mv.z), 2.5, 15.0);
        vPulse = pow(0.5 + 0.5 * sin(uTime * 1.8 + aSeed.x * 3.0), 2.4);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying float vPulse;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float glow = exp(-d * d * 18.0);
        float a = glow * vPulse * uIntensity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(1.15, 0.96, 0.42), a);
      }
    `,
  });
  disposables.push(ffMat);
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.userData.noAO = true;
  fireflies.frustumCulled = false;
  fireflies.renderOrder = 6;
  group.add(fireflies);

  // Pre-allocated scratch helpers (zero GC in loop)
  const _up = new THREE.Vector3(0, 1, 0);
  const _quat = new THREE.Quaternion();
  const _dummy = new THREE.Object3D();

  function applyQuality(q: QualityLevel) {
    const activeShafts = q === 'cinema' ? shaftCount : q === 'equilibrada' ? 6 : 4;
    for (let i = 0; i < shaftMeshes.length; i++) {
      shaftMeshes[i].visible = i < activeShafts;
    }
    fallingLeafMesh.count = q === 'cinema' ? leafPoolSize : q === 'equilibrada' ? 75 : 40;
  }

  function update(
    elapsed: number,
    dt: number,
    cameraPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    shaftColor: THREE.Color,
    shaftOpacity: number,
    mistColor: THREE.Color,
    mistDensity: number,
    windDirX: number,
    windDirZ: number,
    windStrength: number,
    rainIntensity: number,
    fireflyIntensity: number,
    reducedMotion: boolean
  ) {
    const motionMult = reducedMotion ? 0.2 : 1.0;

    // 1. Align volumetric god-ray cylinders along sun direction
    _quat.setFromUnitVectors(_up, sunDir);
    shaftUniforms.uColor.value.copy(shaftColor);
    shaftUniforms.uOpacity.value = shaftOpacity;
    shaftUniforms.uTime.value = elapsed * motionMult;
    for (let i = 0; i < shaftMeshes.length; i++) {
      shaftMeshes[i].quaternion.copy(_quat);
    }

    // 2. Drifting valley mist ribbons facing camera softly
    mistMat.color.copy(mistColor);
    mistMat.opacity = Math.min(0.32, 0.05 + mistDensity * 0.24);
    for (let i = 0; i < mistPlanes.length; i++) {
      const mp = mistPlanes[i];
      const drift = Math.sin(elapsed * mp.speed * motionMult + mp.phase) * 2.4;
      mp.mesh.position.x = mp.baseX + windDirX * drift;
      mp.mesh.position.z = mp.baseZ + windDirZ * drift;
      mp.mesh.position.y = mp.baseY + Math.cos(elapsed * 0.22 * motionMult + mp.phase) * 0.16;
      // Yaw-only billboard toward camera
      const angle = Math.atan2(cameraPos.x - mp.mesh.position.x, cameraPos.z - mp.mesh.position.z);
      mp.mesh.rotation.set(0, angle, 0);
    }

    // 3. Dew & dust motes catching sunlight
    moteUniforms.uTime.value = elapsed * motionMult;
    moteUniforms.uWindDir.value.set(windDirX, windDirZ);
    moteUniforms.uWindStrength.value = windStrength;
    moteUniforms.uColor.value.copy(shaftColor);
    moteUniforms.uOpacity.value = Math.min(0.75, 0.22 + shaftOpacity * 2.2);

    // 4. Fluttering detaching bamboo leaves
    const activeLeaves = fallingLeafMesh.count;
    for (let i = 0; i < activeLeaves; i++) {
      const l = leaves[i];
      l.age += dt;
      const gY = groundHeightAt(l.x, l.z) + 0.03;
      if (l.y > gY) {
        const flutter = Math.sin(elapsed * 3.1 + l.phase) * 0.65 * motionMult;
        l.x += (windDirX * (0.45 + windStrength * 2.1) + flutter * 0.45 + l.vx) * dt * motionMult;
        l.z += (windDirZ * (0.45 + windStrength * 2.1) + Math.cos(elapsed * 2.4 + l.phase) * 0.35 + l.vz) * dt * motionMult;
        l.y += l.vy * (0.85 + Math.abs(flutter) * 0.35) * dt * motionMult;
        l.rotX += (1.2 + windStrength) * dt * motionMult;
        l.rotY += 1.6 * dt * motionMult;
        l.rotZ += Math.sin(elapsed * 2.8 + l.phase) * 1.4 * dt * motionMult;
      } else {
        // Rest gently on ground/creek, then recycle to canopy
        l.y = Math.max(gY, WATER_LEVEL + 0.02);
        if (l.y <= WATER_LEVEL + 0.03) {
          l.z += dt * 0.55 * motionMult; // float down creek!
        }
      }

      if (l.age > l.maxAge || Math.abs(l.x - cameraPos.x) > 28 || Math.abs(l.z - cameraPos.z) > 28) {
        l.x = cameraPos.x + (Math.random() - 0.5) * 26;
        l.z = cameraPos.z + (Math.random() - 0.5) * 26;
        l.y = 8.5 + Math.random() * 6.5;
        l.vx = 0;
        l.vz = 0;
        l.age = 0;
      }

      _dummy.position.set(l.x, l.y, l.z);
      _dummy.rotation.set(l.rotX, l.rotY, l.rotZ);
      _dummy.scale.setScalar(l.scale);
      _dummy.updateMatrix();
      fallingLeafMesh.setMatrixAt(i, _dummy.matrix);
    }
    fallingLeafMesh.instanceMatrix.needsUpdate = true;

    // 5. Soft monsoon rain streaks
    rainLines.visible = rainIntensity > 0.02;
    if (rainLines.visible) {
      rainMat.opacity = rainIntensity * 0.34;
      const arr = (rainGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const speed = 13.5 * dt * motionMult;
      const slantX = windDirX * windStrength * 0.42;
      const slantZ = windDirZ * windStrength * 0.42;
      for (let i = 0; i < rainCount; i++) {
        let rx = rainMeta[i * 3] + slantX * speed * 0.25;
        let ry = rainMeta[i * 3 + 1] - speed;
        let rz = rainMeta[i * 3 + 2] + slantZ * speed * 0.25;
        if (ry < -0.5) {
          ry = 14 + Math.random() * 4;
          rx = cameraPos.x + (Math.random() - 0.5) * 32;
          rz = cameraPos.z + (Math.random() - 0.5) * 32;
        }
        rainMeta[i * 3] = rx;
        rainMeta[i * 3 + 1] = ry;
        rainMeta[i * 3 + 2] = rz;

        arr[i * 6] = rx;
        arr[i * 6 + 1] = ry;
        arr[i * 6 + 2] = rz;
        arr[i * 6 + 3] = rx - slantX * 0.55;
        arr[i * 6 + 4] = ry - 0.55;
        arr[i * 6 + 5] = rz - slantZ * 0.55;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // 6. Twilight fireflies
    fireflies.visible = fireflyIntensity > 0.02;
    if (fireflies.visible) {
      ffUniforms.uTime.value = elapsed * motionMult;
      ffUniforms.uIntensity.value = fireflyIntensity;
    }
  }

  return {
    group,
    spawnDetachedLeaves,
    applyQuality,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
