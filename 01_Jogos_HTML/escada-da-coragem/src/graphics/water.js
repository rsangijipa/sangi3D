import * as THREE from 'three';

/**
 * Animated stream ("riacho") winding beside the stone staircase
 * with custom GLSL ripples, Fresnel sky reflection, sun glints, and foam.
 */
export class StreamBuilder {
  constructor(scene, stoneMat, rand) {
    this.scene = scene;
    this.rand = rand;
    this.streamCenter = new THREE.Vector3(-3.6, 0.9, -1.2);
    this.buildStream(stoneMat);
  }

  buildStream(stoneMat) {
    // Curved path descending beside the left side of the stairs
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.2, 2.35, -6.5),
      new THREE.Vector3(-3.7, 1.78, -3.6),
      new THREE.Vector3(-3.45, 1.15, -0.8),
      new THREE.Vector3(-3.65, 0.42, 2.1),
      new THREE.Vector3(-4.1, 0.02, 5.2)
    ]);

    const segs = 48;
    const width = 1.45;
    const geo = new THREE.BufferGeometry();
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const pt = path.getPoint(t);
      const tangent = path.getTangent(t).normalize();
      const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

      const left = pt.clone().addScaledVector(side, -width * 0.5);
      const right = pt.clone().addScaledVector(side, width * 0.5);

      positions.push(left.x, left.y, left.z);
      positions.push(right.x, right.y, right.z);
      uvs.push(0, t * 6.0);
      uvs.push(1, t * 6.0);

      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.6, 0.35, -0.7).normalize() },
        uSkyColor: { value: new THREE.Color(0x8cbec7) },
        uDeepColor: { value: new THREE.Color(0x164c4a) },
        uShallowColor: { value: new THREE.Color(0x3ba89e) }
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float wave = sin(uv.y * 8.0 - uTime * 2.4) * 0.015 + cos(uv.x * 9.0 + uTime * 1.8) * 0.01;
          pos.y += wave;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSkyColor;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        void main() {
          float flow = vUv.y - uTime * 0.55;
          float r1 = sin(vUv.x * 16.0 + flow * 9.0) * 0.5 + 0.5;
          float r2 = cos(vUv.x * 11.0 - flow * 6.5) * 0.5 + 0.5;
          float ripple = (r1 + r2) * 0.5;

          vec3 normal = normalize(vec3((r1 - 0.5) * 0.25, 1.0, (r2 - 0.5) * 0.25));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);

          vec3 waterCol = mix(uDeepColor, uShallowColor, 0.35 + ripple * 0.35);
          waterCol = mix(waterCol, uSkyColor, clamp(fresnel * 0.85, 0.0, 0.78));

          vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
          float spec = pow(max(dot(normal, halfVec), 0.0), 64.0);
          waterCol += vec3(1.0, 0.92, 0.72) * spec * 0.75;

          // Edge & ripple foam
          float edgeDist = min(vUv.x, 1.0 - vUv.x);
          float shoreFoam = smoothstep(0.14, 0.02, edgeDist) * (0.45 + 0.55 * r1);
          waterCol = mix(waterCol, vec3(0.88, 0.96, 0.95), shoreFoam * 0.55);

          float alpha = mix(0.76, 0.92, fresnel) * smoothstep(0.0, 0.06, edgeDist);
          gl_FragColor = vec4(waterCol, alpha);
        }
      `
    });

    const streamMesh = new THREE.Mesh(geo, this.waterMat);
    streamMesh.receiveShadow = true;
    this.scene.add(streamMesh);

    // Riverbank stones (InstancedMesh)
    const pebbleGeo = new THREE.DodecahedronGeometry(0.18, 1);
    const bankCount = 54;
    const bankInst = new THREE.InstancedMesh(pebbleGeo, stoneMat, bankCount);
    bankInst.castShadow = true;
    bankInst.receiveShadow = true;
    const dummy = new THREE.Object3D();

    for (let i = 0; i < bankCount; i++) {
      const t = (i / bankCount) * 0.96 + 0.02;
      const pt = path.getPoint(t);
      const side = i % 2 === 0 ? -1 : 1;
      dummy.position.set(
        pt.x + side * (width * 0.48 + this.rand() * 0.22),
        pt.y + 0.02,
        pt.z + (this.rand() - 0.5) * 0.25
      );
      dummy.rotation.set(this.rand() * 2, this.rand() * 3, this.rand() * 2);
      dummy.scale.set(0.8 + this.rand() * 1.1, 0.5 + this.rand() * 0.5, 0.8 + this.rand() * 1.0);
      dummy.updateMatrix();
      bankInst.setMatrixAt(i, dummy.matrix);
    }
    bankInst.instanceMatrix.needsUpdate = true;
    this.scene.add(bankInst);
  }

  update(elapsed, sunDir, skyColor, reducedMotion) {
    if (!reducedMotion) {
      this.waterMat.uniforms.uTime.value = elapsed;
    }
    if (sunDir) this.waterMat.uniforms.uSunDir.value.copy(sunDir);
    if (skyColor) this.waterMat.uniforms.uSkyColor.value.copy(skyColor);
  }
}
