import * as THREE from 'three';

const CYCLE_SETTINGS = {
  dawn: {
    sunDir: new THREE.Vector3(-0.62, 0.34, -0.71).normalize(),
    sunColor: new THREE.Color(0xffd28a),
    sunIntensity: 2.35,
    skyTop: new THREE.Color(0x33697a),
    skyMid: new THREE.Color(0x8cbec7),
    skyHorizon: new THREE.Color(0xf2c98f),
    fogColor: new THREE.Color(0xd8c59e),
    fogDensity: 0.021,
    hemiSky: new THREE.Color(0xffe7bd),
    hemiGround: new THREE.Color(0x2f4d36),
    hemiIntensity: 0.85,
    fillColor: new THREE.Color(0x9bd1c8),
    fillIntensity: 0.38,
    beamOpacity: 0.16,
    lanternBoost: 1.0,
    fireflies: 0.15
  },
  noon: {
    sunDir: new THREE.Vector3(-0.22, 0.88, -0.42).normalize(),
    sunColor: new THREE.Color(0xfff5e0),
    sunIntensity: 2.65,
    skyTop: new THREE.Color(0x2a6ea8),
    skyMid: new THREE.Color(0x74b5db),
    skyHorizon: new THREE.Color(0xcde6ec),
    fogColor: new THREE.Color(0xbcd8d8),
    fogDensity: 0.014,
    hemiSky: new THREE.Color(0xeef8ff),
    hemiGround: new THREE.Color(0x3d5c3a),
    hemiIntensity: 1.05,
    fillColor: new THREE.Color(0xaee2e8),
    fillIntensity: 0.45,
    beamOpacity: 0.07,
    lanternBoost: 0.35,
    fireflies: 0.0
  },
  sunset: {
    sunDir: new THREE.Vector3(0.68, 0.22, -0.68).normalize(),
    sunColor: new THREE.Color(0xff9c63),
    sunIntensity: 2.15,
    skyTop: new THREE.Color(0x2f3b66),
    skyMid: new THREE.Color(0xb86f78),
    skyHorizon: new THREE.Color(0xf6a96a),
    fogColor: new THREE.Color(0xc98a70),
    fogDensity: 0.023,
    hemiSky: new THREE.Color(0xffbfa0),
    hemiGround: new THREE.Color(0x2d3a2c),
    hemiIntensity: 0.78,
    fillColor: new THREE.Color(0x8ba9c9),
    fillIntensity: 0.36,
    beamOpacity: 0.19,
    lanternBoost: 1.25,
    fireflies: 0.45
  },
  twilight: {
    sunDir: new THREE.Vector3(0.42, 0.08, -0.88).normalize(),
    sunColor: new THREE.Color(0x88b4e8),
    sunIntensity: 0.85,
    skyTop: new THREE.Color(0x0b1629),
    skyMid: new THREE.Color(0x1f3554),
    skyHorizon: new THREE.Color(0x4e597a),
    fogColor: new THREE.Color(0x1b2b38),
    fogDensity: 0.025,
    hemiSky: new THREE.Color(0x6d93ba),
    hemiGround: new THREE.Color(0x16241f),
    hemiIntensity: 0.52,
    fillColor: new THREE.Color(0x5eead4),
    fillIntensity: 0.25,
    beamOpacity: 0.03,
    lanternBoost: 1.95,
    fireflies: 1.0
  }
};

export class EnvironmentController {
  constructor(scene, glowTexture, rand) {
    this.scene = scene;
    this.glowTexture = glowTexture;
    this.rand = rand;
    this.sunbeamMeshes = [];
    this.currentPreset = 'dawn';
    this.cyclePhase = 0; // 0..4 for smooth auto-cycle

    this.buildSky();
    this.buildLights();
    this.buildSunbeamsAndParticles();
    this.applyPreset('dawn', true);
  }

  buildSky() {
    const skyGeo = new THREE.SphereGeometry(95, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: CYCLE_SETTINGS.dawn.sunDir.clone() },
        uSkyTop: { value: CYCLE_SETTINGS.dawn.skyTop.clone() },
        uSkyMid: { value: CYCLE_SETTINGS.dawn.skyMid.clone() },
        uSkyHorizon: { value: CYCLE_SETTINGS.dawn.skyHorizon.clone() },
        uTime: { value: 0 },
        uStarAlpha: { value: 0 }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyMid;
        uniform vec3 uSkyHorizon;
        uniform float uTime;
        uniform float uStarAlpha;
        varying vec3 vWorldPos;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.46, 0.68, h));
          col = mix(col, uSkyTop, smoothstep(0.66, 0.95, h));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += vec3(1.0, 0.82, 0.45) * pow(sunDot, 12.0) * 0.55;
          col += vec3(1.0, 0.96, 0.85) * pow(sunDot, 120.0) * 0.95;

          if (uStarAlpha > 0.01 && dir.y > 0.08) {
            float star = step(0.9965, hash(floor(dir * 210.0)));
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.0 + dir.x * 40.0);
            col += vec3(0.85, 0.94, 1.0) * star * twinkle * uStarAlpha * smoothstep(0.08, 0.35, dir.y);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));
  }

  buildLights() {
    this.sunLight = new THREE.DirectionalLight(0xffd28a, 2.35);
    this.sunLight.position.set(-14, 11, -12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 48;
    this.sunLight.shadow.camera.left = -15;
    this.sunLight.shadow.camera.right = 15;
    this.sunLight.shadow.camera.top = 15;
    this.sunLight.shadow.camera.bottom = -11;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0xffe7bd, 0x2f4d36, 0.85);
    this.scene.add(this.hemiLight);

    this.fillLight = new THREE.DirectionalLight(0x9bd1c8, 0.38);
    this.fillLight.position.set(10, 6, 12);
    this.scene.add(this.fillLight);
  }

  buildSunbeamsAndParticles() {
    this.beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.16 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float edgeX = sin(vUv.x * 3.14159);
          float fadeY = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float shimmer = 0.85 + 0.15 * sin(uTime * 0.6 + vUv.x * 5.0);
          float alpha = edgeX * edgeX * fadeY * uOpacity * shimmer;
          gl_FragColor = vec4(1.0, 0.86, 0.56, alpha);
        }
      `
    });

    const beamConfigs = [
      { pos: [-3.4, 3.8, -1.8], rotZ: -0.62, rotY: 0.35, w: 2.2, h: 10.5 },
      { pos: [-2.1, 4.1, -3.2], rotZ: -0.58, rotY: 0.28, w: 2.8, h: 11.5 },
      { pos: [-4.2, 3.5, -0.5], rotZ: -0.66, rotY: 0.42, w: 1.8, h: 9.5 }
    ];
    beamConfigs.forEach((cfg) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cfg.w, cfg.h), this.beamMat);
      mesh.position.set(...cfg.pos);
      mesh.rotation.set(0, cfg.rotY, cfg.rotZ);
      this.sunbeamMeshes.push(mesh);
      this.scene.add(mesh);
    });

    // Floating pollen / twilight fireflies
    const count = 170;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (this.rand() - 0.5) * 13.0;
      positions[i * 3 + 1] = 0.4 + this.rand() * 5.2;
      positions[i * 3 + 2] = -8.0 + this.rand() * 12.0;
      speeds[i] = 0.12 + this.rand() * 0.22;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

    this.pollenMat = new THREE.PointsMaterial({
      map: this.glowTexture,
      color: 0xffe8a8,
      size: 0.14,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.pollenPoints = new THREE.Points(pGeo, this.pollenMat);
    this.scene.add(this.pollenPoints);
  }

  applyPreset(presetId, immediate = false) {
    const cfg = CYCLE_SETTINGS[presetId] || CYCLE_SETTINGS.dawn;
    this.currentPreset = presetId;
    this.targetCfg = cfg;
    if (immediate) {
      this._lerpToConfig(cfg, 1.0);
    }
  }

  _lerpToConfig(cfg, alpha) {
    this.skyMat.uniforms.uSunDir.value.lerp(cfg.sunDir, alpha).normalize();
    this.skyMat.uniforms.uSkyTop.value.lerp(cfg.skyTop, alpha);
    this.skyMat.uniforms.uSkyMid.value.lerp(cfg.skyMid, alpha);
    this.skyMat.uniforms.uSkyHorizon.value.lerp(cfg.skyHorizon, alpha);
    this.skyMat.uniforms.uStarAlpha.value = THREE.MathUtils.lerp(
      this.skyMat.uniforms.uStarAlpha.value,
      cfg.fireflies > 0.6 ? 0.85 : 0.0,
      alpha
    );

    const sunPos = this.skyMat.uniforms.uSunDir.value.clone().multiplyScalar(22);
    this.sunLight.position.copy(sunPos);
    this.sunLight.color.lerp(cfg.sunColor, alpha);
    this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, cfg.sunIntensity, alpha);

    this.hemiLight.color.lerp(cfg.hemiSky, alpha);
    this.hemiLight.groundColor.lerp(cfg.hemiGround, alpha);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, cfg.hemiIntensity, alpha);

    this.fillLight.color.lerp(cfg.fillColor, alpha);
    this.fillLight.intensity = THREE.MathUtils.lerp(this.fillLight.intensity, cfg.fillIntensity, alpha);

    this.scene.fog.color.lerp(cfg.fogColor, alpha);
    this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, cfg.fogDensity, alpha);

    this.beamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      this.beamMat.uniforms.uOpacity.value,
      cfg.beamOpacity,
      alpha
    );
    this.pollenMat.color.lerp(
      cfg.fireflies > 0.6 ? new THREE.Color(0x9effc8) : new THREE.Color(0xffe8a8),
      alpha
    );
  }

  getLanternBoost() {
    return (this.targetCfg || CYCLE_SETTINGS.dawn).lanternBoost;
  }

  update(dt, elapsed, reducedMotion, autoCycle) {
    if (autoCycle && !reducedMotion) {
      this.cyclePhase = (this.cyclePhase + dt * 0.045) % 4;
      const order = ['dawn', 'noon', 'sunset', 'twilight'];
      const idxA = Math.floor(this.cyclePhase);
      const idxB = (idxA + 1) % 4;
      const frac = this.cyclePhase - idxA;
      const a = CYCLE_SETTINGS[order[idxA]];
      const b = CYCLE_SETTINGS[order[idxB]];
      const blended = {
        sunDir: a.sunDir.clone().lerp(b.sunDir, frac).normalize(),
        sunColor: a.sunColor.clone().lerp(b.sunColor, frac),
        sunIntensity: THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, frac),
        skyTop: a.skyTop.clone().lerp(b.skyTop, frac),
        skyMid: a.skyMid.clone().lerp(b.skyMid, frac),
        skyHorizon: a.skyHorizon.clone().lerp(b.skyHorizon, frac),
        fogColor: a.fogColor.clone().lerp(b.fogColor, frac),
        fogDensity: THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, frac),
        hemiSky: a.hemiSky.clone().lerp(b.hemiSky, frac),
        hemiGround: a.hemiGround.clone().lerp(b.hemiGround, frac),
        hemiIntensity: THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, frac),
        fillColor: a.fillColor.clone().lerp(b.fillColor, frac),
        fillIntensity: THREE.MathUtils.lerp(a.fillIntensity, b.fillIntensity, frac),
        beamOpacity: THREE.MathUtils.lerp(a.beamOpacity, b.beamOpacity, frac),
        lanternBoost: THREE.MathUtils.lerp(a.lanternBoost, b.lanternBoost, frac),
        fireflies: THREE.MathUtils.lerp(a.fireflies, b.fireflies, frac)
      };
      this.targetCfg = blended;
      this._lerpToConfig(blended, 1.0);
    } else if (this.targetCfg) {
      this._lerpToConfig(this.targetCfg, Math.min(1, dt * 3.0));
    }

    if (!reducedMotion) {
      this.skyMat.uniforms.uTime.value = elapsed;
      this.beamMat.uniforms.uTime.value = elapsed;
      if (this.pollenPoints.visible) {
        const posAttr = this.pollenPoints.geometry.attributes.position;
        const speedAttr = this.pollenPoints.geometry.attributes.aSpeed;
        for (let i = 0; i < posAttr.count; i++) {
          let y = posAttr.getY(i) + speedAttr.getX(i) * dt * 0.42;
          const x = posAttr.getX(i) + Math.sin(elapsed * 0.5 + i) * dt * 0.05;
          if (y > 5.8) y = 0.4;
          posAttr.setXYZ(i, x, y, posAttr.getZ(i));
        }
        posAttr.needsUpdate = true;
      }
    }
  }
}
