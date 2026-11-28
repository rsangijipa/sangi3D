import { LIGHTING_MODES } from '../core/Config.js';

export function createLighting(THREE, scene, renderer, RoomEnvironment) {
  let currentMode = 'Manhã ensolarada';
  let userExposure = null;

  const env = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(env, 0.06);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.48;
  env.dispose?.();
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(0xffecd9, 0x8d5b4a, 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffead2, 2.55);
  sun.position.set(-4.5, 7.2, 3.6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -6.2,
    right: 6.2,
    top: 4.8,
    bottom: -4.8,
    near: 0.5,
    far: 22,
  });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00018;
  sun.shadow.radius = 3;
  scene.add(sun);

  const fillLight = new THREE.DirectionalLight(0xfff1e6, 0.85);
  fillLight.position.set(3.5, 3.5, -5);
  scene.add(fillLight);

  // Warm accent light for the studio corner & oven interior
  const studioLight = new THREE.SpotLight(0xfff7ed, 0, 9, Math.PI / 4, 0.45, 1.2);
  studioLight.position.set(4.5, 4.0, 2.8);
  studioLight.target.position.set(4.5, 1.2, -1.6);
  scene.add(studioLight, studioLight.target);

  const ovenLight = new THREE.PointLight(0xff9b42, 0, 2.5, 1.8);
  ovenLight.position.set(-4.5, 1.55, -2.1);
  scene.add(ovenLight);

  function applyMode(modeName) {
    const cfg = LIGHTING_MODES[modeName] || LIGHTING_MODES['Manhã ensolarada'];
    currentMode = modeName;
    scene.background = new THREE.Color(cfg.bg);
    scene.fog = new THREE.Fog(cfg.fog, 15, 30);
    sun.color.set(cfg.sunColor);
    sun.intensity = cfg.sunIntensity;
    sun.position.set(...cfg.sunPos);
    hemi.color.set(cfg.hemiSky);
    hemi.groundColor.set(cfg.hemiGround);
    hemi.intensity = cfg.hemiIntensity;
    fillLight.color.set(cfg.fillColor);
    fillLight.intensity = cfg.fillIntensity;
    scene.environmentIntensity = cfg.envIntensity;
    renderer.toneMappingExposure = userExposure ?? cfg.exposure;
    studioLight.intensity = modeName === 'Estúdio fotográfico' ? 3.2 : modeName === 'Confeitaria noturna' ? 1.8 : 0.4;
    renderer.shadowMap.needsUpdate = true;
  }

  function setExposure(val) {
    userExposure = val;
    renderer.toneMappingExposure = val;
  }

  function setOvenGlow(intensity) {
    ovenLight.intensity = intensity;
  }

  function setQualityScale(spec) {
    if (!userExposure) {
      const cfg = LIGHTING_MODES[currentMode] || LIGHTING_MODES['Manhã ensolarada'];
      renderer.toneMappingExposure = cfg.exposure;
    }
    scene.environmentIntensity = Math.min(scene.environmentIntensity, spec.envIntensity + 0.1);
  }

  function dispose() {
    sun.shadow.map?.dispose();
    envTarget.dispose();
  }

  applyMode(currentMode);

  return {
    sun,
    hemi,
    fillLight,
    applyMode,
    setExposure,
    setOvenGlow,
    setQualityScale,
    get currentMode() {
      return currentMode;
    },
    dispose,
  };
}
