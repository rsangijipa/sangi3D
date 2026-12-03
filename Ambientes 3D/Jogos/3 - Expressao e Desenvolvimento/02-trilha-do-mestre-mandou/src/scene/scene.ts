/**
 * Montagem da Cena 3D, Iluminação Matinal e Câmera de Terceira Pessoa
 * Projeto: 02. Trilha do Mestre Mandou
 */

import * as THREE from 'three';
import { createForestTerrain } from './terrain.ts';
import { createRiverStream } from './water.ts';
import { createBlueBell, createDrum, createWaterWheel } from './heroAssets.ts';
import { createParkEnvironment } from './environment.ts';
import { TrailAvatar } from './avatar.ts';

export function setupScene(container: HTMLElement) {
  // Outdoor morning palette keeps silhouettes readable through the canopy.
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc1d4c1);
  scene.fog = new THREE.Fog(0xc1d4c1, 38, 92);

  // 2. Câmera Perspectiva
  const aspect = container.clientWidth / container.clientHeight;
  const camera = new THREE.PerspectiveCamera(48, aspect, 0.1, 600.0);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(480, 32, 18),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x7199a1) },
        uHorizon: { value: new THREE.Color(0xd8e4d2) },
        uSunColor: { value: new THREE.Color(0xffe3a7) },
        uSunDir: { value: new THREE.Vector3(0.55, 0.58, -0.54).normalize() }
      },
      vertexShader: `varying vec3 vSkyDir;\nvoid main(){ vSkyDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vSkyDir; uniform vec3 uTop, uHorizon, uSunColor, uSunDir;
        void main(){ float h = clamp(vSkyDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 c = mix(uHorizon, uTop, pow(h, 0.64));
          float sun = max(dot(normalize(vSkyDir), normalize(uSunDir)), 0.0);
          c += uSunColor * (pow(sun, 680.0) * 0.7 + pow(sun, 14.0) * 0.1);
          gl_FragColor = vec4(c, 1.0); }`
    })
  );
  sky.name = 'ceu_matinal';
  sky.frustumCulled = false;
  scene.add(sky);

  // 3. Renderizador WebGL
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false
  });
  const lowPowerProfile = /swiftshader|llvmpipe|software/i.test(String(renderer.getContext().getParameter(renderer.getContext().RENDERER)));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPowerProfile ? 0.8 : window.innerWidth < 768 ? 1.15 : 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !lowPowerProfile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // Procedural outdoor IBL: soft sky, warm horizon and canopy bounce.
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envCanvas = document.createElement('canvas');
  envCanvas.width = 512; envCanvas.height = 256;
  const envCtx = envCanvas.getContext('2d')!;
  const skyGradient = envCtx.createLinearGradient(0, 0, 0, 256);
  skyGradient.addColorStop(0, '#7da8b0');
  skyGradient.addColorStop(0.43, '#c4d9cf');
  skyGradient.addColorStop(0.57, '#e8d9b8');
  skyGradient.addColorStop(1, '#53634b');
  envCtx.fillStyle = skyGradient; envCtx.fillRect(0, 0, 512, 256);
  envCtx.fillStyle = 'rgba(255,239,199,.8)'; envCtx.beginPath(); envCtx.arc(364, 62, 21, 0, Math.PI * 2); envCtx.fill();
  envCtx.fillStyle = 'rgba(65,91,59,.32)';
  for (let i = 0; i < 24; i++) {
    const x = i * 24, h = 20 + ((i * 37) % 42);
    envCtx.beginPath(); envCtx.ellipse(x, 148, 34, h, 0, 0, Math.PI * 2); envCtx.fill();
  }
  const envTexture = new THREE.CanvasTexture(envCanvas);
  envTexture.mapping = THREE.EquirectangularReflectionMapping;
  envTexture.colorSpace = THREE.SRGBColorSpace;
  scene.environment = pmrem.fromEquirectangular(envTexture).texture;
  scene.environmentIntensity = 0.72;
  envTexture.dispose();
  pmrem.dispose();

  // 5. Iluminação Solar Matinal Motivada (Dourado de Manhã)
  const sunLight = new THREE.DirectionalLight(0xffe6bd, 3.0);
  sunLight.position.set(24.0, 32.0, -16.0);
  sunLight.target.position.set(4.0, 1.0, 0.0);
  scene.add(sunLight.target);

  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = lowPowerProfile ? 512 : window.innerWidth < 768 ? 1024 : 2048;
  sunLight.shadow.mapSize.height = lowPowerProfile ? 512 : window.innerWidth < 768 ? 1024 : 2048;
  sunLight.shadow.bias = -0.0003;
  sunLight.shadow.normalBias = 0.03;
  sunLight.shadow.radius = 3;
  sunLight.shadow.camera.near = 5.0;
  sunLight.shadow.camera.far = 86.0;
  sunLight.shadow.camera.left = -30.0;
  sunLight.shadow.camera.right = 30.0;
  sunLight.shadow.camera.top = 30.0;
  sunLight.shadow.camera.bottom = -30.0;
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.name = 'sol_manha';
  scene.add(sunLight);

  // Luz hemisférica (céu florestal e chão de terra)
  const hemiLight = new THREE.HemisphereLight(0xb8d5df, 0x4d503e, 1.0);
  hemiLight.name = 'luz_ambiente';
  scene.add(hemiLight);

  // Luz suave de preenchimento
  const fillLight = new THREE.DirectionalLight(0xc8dfd7, 0.68);
  fillLight.position.set(-18.0, 15.0, 18.0);
  fillLight.name = 'luz_preenchimento';
  scene.add(fillLight);

  // Facho de sol volumétrico suave (god rays) atravessando a copa
  if (!lowPowerProfile) {
    const rayGeo = new THREE.CylinderGeometry(0.5, 2.6, 22, 12, 1, true);
    rayGeo.rotateZ(-0.38);
    const rayMat = new THREE.MeshBasicMaterial({ color: 0xffeab8, transparent: true, opacity: 0.045, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const godRay = new THREE.Mesh(rayGeo, rayMat);
    godRay.position.set(12.0, 12.0, -8.0);
    scene.add(godRay);
  }

  // 6. Construção dos Elementos da Cena
  const terrain = createForestTerrain();
  scene.add(terrain.group);
  if (lowPowerProfile) {
    const undergrowth = terrain.group.getObjectByName('vegetacao_sub-bosque') as THREE.InstancedMesh | undefined;
    if (undergrowth) undergrowth.count = Math.floor(undergrowth.count * 0.45);
  }

  const water = createRiverStream();
  scene.add(water.group);

  const environment = createParkEnvironment();
  scene.add(environment);

  const blueBell = createBlueBell();
  scene.add(blueBell.group);

  const drum = createDrum();
  scene.add(drum.group);

  const waterWheel = createWaterWheel();
  scene.add(waterWheel.group);

  const avatar = new TrailAvatar();
  scene.add(avatar.group);

  // Marcador de destino do clique no chão (anel de luz)
  const ringGeo = new THREE.RingGeometry(0.35, 0.45, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xe5bc58,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8
  });
  const targetBeacon = new THREE.Mesh(ringGeo, ringMat);
  targetBeacon.position.set(0, -10, 0); // escondido inicialmente
  scene.add(targetBeacon);

  // 7. Controle de Câmera de Terceira Pessoa e Isométrica
  let cameraMode: 'follow' | 'isometric' = 'follow';

  function updateCamera(dt: number) {
    if (cameraMode === 'follow') {
      // Terceira pessoa elevada acompanhando o avatar com visão da ponte e do sino azul
      // Offset: atrás e acima do avatar
      const idealOffset = new THREE.Vector3(-4.8, 3.8, 6.2);
      idealOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), avatar.rotationY * 0.35);

      const targetCamPos = avatar.pos.clone().add(idealOffset);
      const targetLookAt = avatar.pos.clone().add(new THREE.Vector3(1.2, 1.4, -2.0)); // olha ligeiramente à frente em direção à ponte

      camera.position.lerp(targetCamPos, Math.min(1.0, dt * 5.0));
      sky.position.copy(camera.position);
      camera.lookAt(targetLookAt);
    } else {
      // Visão isométrica geral elevada do parque
      const isoPos = new THREE.Vector3(18.0, 24.0, 26.0);
      const isoLook = new THREE.Vector3(2.0, 1.5, 0.0);
      camera.position.lerp(isoPos, Math.min(1.0, dt * 3.5));
      sky.position.copy(camera.position);
      camera.lookAt(isoLook);
    }
  }

  function setCameraMode(mode: 'follow' | 'isometric') {
    cameraMode = mode;
  }

  // 8. Validação do Manifesto de Cena (SCENE_MANIFEST)
  function validateSceneManifest(): boolean {
    const manifestIds = [
      'avatar_rigado',
      'chao_floresta',
      'seixos_riacho',
      'superficie_riacho',
      'ponte_suspensa',
      'corda',
      'plataforma_estrela',
      'plataforma_espiral',
      'portao_trilha',
      'cabana_mirante',
      'barco_remanso',
      'arvores_e_rochas',
      'sino_azul',
      'tambor',
      'roda_dagua',
      'sol_manha',
      'luz_ambiente'
    ];

    let foundCount = 0;
    manifestIds.forEach(id => {
      const obj = scene.getObjectByName(id);
      console.assert(obj !== undefined && obj !== null, `[SCENE_MANIFEST] Objeto obrigatório não encontrado: ${id}`);
      if (obj) foundCount++;
    });

    console.log(`[SCENE_MANIFEST] Verificados com sucesso: ${foundCount}/${manifestIds.length} nós essenciais da cena.`);
    return foundCount === manifestIds.length;
  }

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  let perfTime = 0;
  let perfFrames = 0;
  let profileCooldown = 0;
  let lowQuality = lowPowerProfile;
  function updateQuality(dt: number) {
    perfTime += dt; perfFrames++; profileCooldown = Math.max(0, profileCooldown - dt);
    if (lowPowerProfile && !lowQuality) {
      lowQuality = true; profileCooldown = 8;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 0.65));
      renderer.shadowMap.enabled = false;
      const undergrowth = terrain.group.getObjectByName('vegetacao_sub-bosque') as THREE.InstancedMesh | undefined;
      if (undergrowth) undergrowth.count = Math.floor(undergrowth.count * 0.4);
      return;
    }
    if (perfTime < 2.5 || profileCooldown > 0) return;
    const fps = perfFrames / perfTime;
    perfTime = 0; perfFrames = 0;
    if (!lowQuality && fps < 28) {
      lowQuality = true; profileCooldown = 8;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
      renderer.shadowMap.enabled = false;
      const undergrowth = terrain.group.getObjectByName('vegetacao_sub-bosque') as THREE.InstancedMesh | undefined;
      if (undergrowth) undergrowth.count = Math.floor(undergrowth.count * 0.6);
    } else if (lowQuality && !lowPowerProfile && fps > 42) {
      lowQuality = false; profileCooldown = 8;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.15 : 1.6));
      renderer.shadowMap.enabled = true;
    }
  }

  window.addEventListener('resize', resize);
  resize();

  return {
    scene,
    camera,
    renderer,
    sunLight,
    hemiLight,
    terrain,
    water,
    avatar,
    blueBell,
    drum,
    waterWheel,
    targetBeacon,
    setCameraMode,
    updateCamera,
    updateQuality,
    validateSceneManifest
  };
}
