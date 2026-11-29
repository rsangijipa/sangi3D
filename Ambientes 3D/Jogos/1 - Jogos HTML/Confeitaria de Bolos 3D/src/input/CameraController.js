export function createCameraController(THREE, OrbitControls, renderer, reducedMotion) {
  const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 55);
  const el = renderer.domElement;
  const controls = new OrbitControls(camera, el);
  controls.enableDamping = !reducedMotion.matches;
  controls.enablePan = false;
  controls.minDistance = 2.2;
  controls.maxDistance = 12.5;
  controls.minAzimuthAngle = -1.45;
  controls.maxAzimuthAngle = 1.45;
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = Math.PI * 0.48;

  let preset = 'Bancada'; // Bancada, Macro, Superior, Forno, Batedeira, Preparo, Estúdio, Livre
  let goal = null;
  let draggingOrbit = false;
  let layoutKey = '';

  function computeFraming(surfaceH, panelOpen) {
    const small = innerWidth <= 740 && innerHeight > 490;
    const y = 1.48 + surfaceH * 0.42;

    if (preset === 'Macro') {
      return {
        target: new THREE.Vector3(0, y + 0.12, 0),
        position: new THREE.Vector3(1.55, y + 1.35, 3.35),
      };
    }
    if (preset === 'Superior') {
      return {
        target: new THREE.Vector3(0, y, 0),
        position: new THREE.Vector3(0.05, y + 4.3, 0.7),
      };
    }
    if (preset === 'Forno') {
      return {
        target: new THREE.Vector3(-4.5, 1.35, -2.1),
        position: new THREE.Vector3(-2.7, 2.35, 0.8),
      };
    }
    if (preset === 'Batedeira') {
      return {
        target: new THREE.Vector3(3.2, 1.45, -1.0),
        position: new THREE.Vector3(1.8, 2.45, 1.45),
      };
    }
    if (preset === 'Preparo') {
      return {
        target: new THREE.Vector3(-2.1, 1.15, 0.9),
        position: new THREE.Vector3(-1.3, 2.7, 3.6),
      };
    }
    if (preset === 'Estúdio') {
      return {
        target: new THREE.Vector3(0, y, 0),
        position: new THREE.Vector3(2.2, y + 1.1, 4.8),
      };
    }

    const distance = small ? 7.8 : 7.05;
    return {
      target: new THREE.Vector3(0, y, 0),
      position: new THREE.Vector3(distance * 0.43, y + distance * 0.39, distance * 0.91),
    };
  }

  function setPreset(name, surfaceH, panelOpen, force = false) {
    preset = name;
    controls.enablePan = name === 'Livre';
    if (name === 'Livre') return;
    goal = computeFraming(surfaceH, panelOpen);
    if (force || reducedMotion.matches) {
      camera.position.copy(goal.position);
      controls.target.copy(goal.target);
      controls.update();
      goal = null;
    }
  }

  function resize(panelOpen, dpr, surfaceH, reframe = true) {
    const w = innerWidth;
    const h = innerHeight;
    const visible = !document.body.classList.contains('hide');
    const small = w <= 740 && h > 490;
    const key = `${w}/${h}/${visible}/${panelOpen}/${dpr}`;
    if (key === layoutKey) return;
    layoutKey = key;

    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = small ? 46 : 37;
    camera.clearViewOffset();
    if (visible) {
      const shiftX = panelOpen && !small ? Math.round(w * (h <= 490 ? 0.17 : 0.075)) : 0;
      const shiftY = small ? Math.round(h * (panelOpen ? 0.12 : 0.05)) : 0;
      camera.setViewOffset(w, h, shiftX, shiftY, w, h);
    }
    camera.updateProjectionMatrix();
    if (reframe) setPreset(preset, surfaceH, panelOpen, true);
  }

  function update(dt) {
    if (goal) {
      const factor = 1 - Math.exp(-dt * 10);
      camera.position.lerp(goal.position, factor);
      controls.target.lerp(goal.target, factor);
      if (camera.position.distanceTo(goal.position) < 0.012) {
        camera.position.copy(goal.position);
        controls.target.copy(goal.target);
        goal = null;
      }
    }
    controls.update();
  }

  function zoomStep(delta) {
    const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
    const len = dir.length();
    const nextLen = Math.max(controls.minDistance, Math.min(controls.maxDistance, len + delta));
    dir.setLength(nextLen);
    camera.position.copy(controls.target).add(dir);
    controls.update();
  }

  controls.addEventListener('start', () => {
    goal = null;
    draggingOrbit = true;
  });
  controls.addEventListener('end', () => {
    draggingOrbit = false;
  });

  return {
    camera,
    controls,
    get preset() {
      return preset;
    },
    get isAnimating() {
      return Boolean(goal) || draggingOrbit;
    },
    setPreset,
    resize,
    update,
    zoomStep,
    dispose: () => controls.dispose(),
  };
}
