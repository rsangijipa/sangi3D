/** Flowing forest creek with analytic ripples and a low-cost Fresnel surface. */
import * as THREE from 'three';

export function createRiverStream() {
  const group = new THREE.Group();
  group.name = 'riacho_florestal';
  const width = 12.8, length = 62;
  const geo = new THREE.PlaneGeometry(width, length, 64, 160);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const u = i % (64 + 1);
    const across = (u / 64 - 0.5) * width;
    const center = Math.sin(z * 0.12) * 5 - 2;
    const bend = center + Math.sin(z * 0.24 + across * 0.18) * 0.16;
    pos.setX(i, bend + across);
    pos.setY(i, -0.24 + Math.sin(z * 0.17 + across * 0.65) * 0.018);
    uv.setXY(i, u / 64, i / 65 / 160);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x78b0ad,
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uFlowTime = { value: 0 };
    shader.vertexShader = `varying vec3 vCreekWorld;\n${shader.vertexShader}`.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\n vec4 creekWorld = modelMatrix * vec4(transformed, 1.0);\n vCreekWorld = creekWorld.xyz;'
    );
    shader.fragmentShader = `varying vec3 vCreekWorld;\nuniform float uFlowTime;\n${shader.fragmentShader}`.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       float flowA = sin(vCreekWorld.z * 2.1 - uFlowTime * 1.8 + sin(vCreekWorld.x * 1.25) * 1.4);
       float flowB = sin(vCreekWorld.z * 5.4 - uFlowTime * 2.7 + vCreekWorld.x * 2.2);
       float ripple = smoothstep(0.58, 0.98, flowA * 0.62 + flowB * 0.38);
       float shore = smoothstep(6.8, 5.5, abs(vCreekWorld.x - (sin(vCreekWorld.z * 0.12) * 5.0 - 2.0)));
       diffuseColor.rgb *= mix(vec3(0.67, 0.84, 0.82), vec3(1.08, 1.12, 1.04), ripple * 0.24);
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.85, 0.75), shore * ripple * 0.2);`
    ).replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
       roughnessFactor = clamp(roughnessFactor - 0.12 * abs(sin(vCreekWorld.z * 3.0 - uFlowTime * 2.0)), 0.08, 0.48);`
    );
    mat.userData.shader = shader;
  };
  mat.customProgramCacheKey = () => 'trilha-creek-fresnel-flow-r1';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'superficie_riacho';
  mesh.receiveShadow = true;
  group.add(mesh);

  // Shore foam ribbons follow the bank spline, broken into varied short patches.
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xd7e2c9, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  const foamGeo = new THREE.BufferGeometry();
  const foamVertices: number[] = [];
  const foamIndices: number[] = [];
  for (let i = 0; i < 240; i++) {
    const z = -30 + i * 0.25;
    const center = Math.sin(z * 0.12) * 5 - 2;
    for (const side of [-1, 1]) {
      const start = foamVertices.length / 3;
      const jitter = Math.sin(i * 12.9898 + side) * 0.28;
      const x = center + side * (6.05 + jitter);
      const span = 0.12 + (Math.sin(i * 4.31) * 0.5 + 0.5) * 0.28;
      foamVertices.push(x - 0.055, -0.205, z, x + 0.055, -0.205, z, x + 0.035, -0.205, z + span, x - 0.035, -0.205, z + span);
      foamIndices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }
  foamGeo.setAttribute('position', new THREE.Float32BufferAttribute(foamVertices, 3));
  foamGeo.setIndex(foamIndices);
  foamGeo.computeVertexNormals();
  const foam = new THREE.Mesh(foamGeo, foamMat);
  foam.name = 'espuma_margens';
  group.add(foam);

  const ripples: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  const rippleGeo = new THREE.RingGeometry(0.08, 0.12, 28);
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xc8ded2, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  function splash(x: number, z: number, strength = 1) {
    const ripple = new THREE.Mesh(rippleGeo, rippleMat.clone());
    ripple.position.set(x, -0.19, z);
    ripple.scale.setScalar(0.8 + strength * 0.4);
    group.add(ripple);
    ripples.push({ mesh: ripple, life: 0, maxLife: 0.8 + strength * 0.35 });
    if (ripples.length > 8) {
      const old = ripples.shift()!;
      group.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }
  }
  function update(dt: number) {
    mat.userData.flowTime = (mat.userData.flowTime || 0) + dt;
    const shader = mat.userData.shader as { uniforms: { uFlowTime: { value: number } } } | undefined;
    if (shader) shader.uniforms.uFlowTime.value = mat.userData.flowTime;
    foamMat.opacity = 0.2 + Math.sin(performance.now() * 0.0013) * 0.04;
    for (let i = ripples.length - 1; i >= 0; i--) {
      const ripple = ripples[i]; ripple.life += dt;
      const p = ripple.life / ripple.maxLife;
      ripple.mesh.scale.setScalar(0.8 + p * 6.5);
      (ripple.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.45;
      if (p >= 1) {
        group.remove(ripple.mesh); (ripple.mesh.material as THREE.Material).dispose(); ripples.splice(i, 1);
      }
    }
  }
  return { group, mesh, splash, update };
}
