import * as THREE from 'three';
import type { SpiderWebPhysics, SilkStrandType } from './webPhysics';

interface DewdropBinding {
  edgeIndex: number;
  t: number; // position along strand 0.15..0.85
  radius: number;
  elongation: number;
}

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _dummyMatrix = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);

function typeToCode(t: SilkStrandType): number {
  switch (t) {
    case 'anchor':
      return 0;
    case 'frame':
      return 1;
    case 'radial':
      return 2;
    case 'hub':
      return 3;
    case 'spiral':
      return 4;
  }
}

export class SilkWebRenderer {
  public readonly group = new THREE.Group();

  private readonly physics: SpiderWebPhysics;
  private readonly silkMesh: THREE.Mesh;
  private readonly silkGeo: THREE.BufferGeometry;
  private readonly silkMat: THREE.ShaderMaterial;

  private readonly posAttr: THREE.BufferAttribute;
  private readonly tanAttr: THREE.BufferAttribute;
  private readonly metaAttr: THREE.BufferAttribute; // x: thickness, y: tension, z: vibration, w: repairAlpha/type

  private readonly dewMesh: THREE.InstancedMesh;
  private readonly dewGeo: THREE.BufferGeometry;
  private readonly dewMat: THREE.MeshPhysicalMaterial;
  private readonly dewBindings: DewdropBinding[] = [];
  private dewVisible = true;

  private readonly hoverRing: THREE.Mesh;
  private readonly hoverGeo: THREE.RingGeometry;
  private readonly hoverMat: THREE.MeshBasicMaterial;
  private hoveredEdgeIndex = -1;

  // Tension visualization smooth blend
  private tensionBlendCurrent = 0;
  private tensionBlendTarget = 0;

  constructor(physics: SpiderWebPhysics) {
    this.physics = physics;
    const edgeCount = physics.edges.length;

    // Each edge is rendered as a 4-vertex camera-aligned cylindrical micro-ribbon
    // with interpolated cross-section coordinate (vSide in -1..1) for real cylindrical lighting!
    const vertCount = edgeCount * 4;
    const indexCount = edgeCount * 6;

    const positions = new Float32Array(vertCount * 3);
    const tangents = new Float32Array(vertCount * 3);
    const sides = new Float32Array(vertCount * 2); // x: -1..+1 across width, y: 0..1 along length
    const metas = new Float32Array(vertCount * 4); // x: halfWidth, y: tension, z: vib, w: alpha
    const types = new Float32Array(vertCount);
    const indices = new Uint32Array(indexCount);

    for (let i = 0; i < edgeCount; i++) {
      const v0 = i * 4;
      const e = physics.edges[i];
      const code = typeToCode(e.type);

      // 4 corners: (a,-1), (a,+1), (b,-1), (b,+1)
      sides[(v0 + 0) * 2] = -1;
      sides[(v0 + 0) * 2 + 1] = 0;
      sides[(v0 + 1) * 2] = 1;
      sides[(v0 + 1) * 2 + 1] = 0;
      sides[(v0 + 2) * 2] = -1;
      sides[(v0 + 2) * 2 + 1] = 1;
      sides[(v0 + 3) * 2] = 1;
      sides[(v0 + 3) * 2 + 1] = 1;

      types[v0 + 0] = code;
      types[v0 + 1] = code;
      types[v0 + 2] = code;
      types[v0 + 3] = code;

      const idx = i * 6;
      indices[idx + 0] = v0 + 0;
      indices[idx + 1] = v0 + 2;
      indices[idx + 2] = v0 + 1;
      indices[idx + 3] = v0 + 1;
      indices[idx + 4] = v0 + 2;
      indices[idx + 5] = v0 + 3;
    }

    this.silkGeo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.tanAttr = new THREE.BufferAttribute(tangents, 3);
    this.tanAttr.setUsage(THREE.DynamicDrawUsage);
    this.metaAttr = new THREE.BufferAttribute(metas, 4);
    this.metaAttr.setUsage(THREE.DynamicDrawUsage);

    this.silkGeo.setAttribute('position', this.posAttr);
    this.silkGeo.setAttribute('aTangent', this.tanAttr);
    this.silkGeo.setAttribute('aSide', new THREE.BufferAttribute(sides, 2));
    this.silkGeo.setAttribute('aMeta', this.metaAttr);
    this.silkGeo.setAttribute('aType', new THREE.BufferAttribute(types, 1));
    this.silkGeo.setIndex(new THREE.BufferAttribute(indices, 1));

    this.silkMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: new THREE.Vector3(-0.45, 0.32, -0.83).normalize() },
        uSunColor: { value: new THREE.Color('#ffd394') },
        uSkyColor: { value: new THREE.Color('#8eb0d6') },
        uTensionVis: { value: 0.0 },
        uHoveredEdge: { value: -1.0 },
        uPixelScale: { value: 1.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aTangent;
        attribute vec2 aSide;
        attribute vec4 aMeta; // x: thickness, y: tension, z: vibration, w: alpha
        attribute float aType;

        uniform float uPixelScale;

        varying vec3 vWorldPos;
        varying vec3 vTangent;
        varying vec2 vSide;
        varying vec4 vMeta;
        varying float vType;

        void main() {
          vec4 worldCenter = modelMatrix * vec4(position, 1.0);
          vec3 worldTan = normalize(mat3(modelMatrix) * aTangent);
          vec3 viewDir = normalize(cameraPosition - worldCenter.xyz);

          // Cylindrical billboard perpendicular to both strand tangent and camera ray
          vec3 sideDir = cross(worldTan, viewDir);
          float sideLen = length(sideDir);
          if (sideLen < 0.0001) {
            sideDir = vec3(1.0, 0.0, 0.0);
          } else {
            sideDir /= sideLen;
          }

          // Distance-aware minimum sub-pixel thickness so whisper-thin silk stays crisp without shimmering
          float camDist = length(cameraPosition - worldCenter.xyz);
          float minScreenWidth = camDist * 0.00145 * uPixelScale;
          float width = max(aMeta.x, minScreenWidth);

          vec3 offsetWorld = worldCenter.xyz + sideDir * (aSide.x * width);
          vWorldPos = offsetWorld;
          vTangent = worldTan;
          vSide = aSide;
          vMeta = aMeta;
          vType = aType;

          gl_Position = projectionMatrix * viewMatrix * vec4(offsetWorld, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform float uTensionVis;
        uniform float uTime;

        varying vec3 vWorldPos;
        varying vec3 vTangent;
        varying vec2 vSide;
        varying vec4 vMeta;
        varying float vType;

        void main() {
          float alphaState = vMeta.w;
          if (alphaState <= 0.01) discard;

          // Cylindrical cross-section profile across ribbon width (-1..+1)
          float radialCoord = clamp(vSide.x, -1.0, 1.0);
          float cylZ = sqrt(max(0.0, 1.0 - radialCoord * radialCoord));
          float edgeSoft = smoothstep(1.0, 0.25, abs(radialCoord));

          vec3 T = normalize(vTangent);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          // Kajiya-Kay cylindrical anisotropic highlight (true angle-dependent silk glint)
          vec3 H = normalize(L + V);
          float TdotH = dot(T, H);
          float sinTH = sqrt(max(0.0, 1.0 - TdotH * TdotH));
          float specPrimary = pow(sinTH, 26.0);
          float specBroad = pow(sinTH, 6.0);

          // Grazing backlight forward scattering through translucent spider fibroin
          float forwardScatter = pow(max(0.0, dot(-V, L)), 3.2);
          float TdotL = dot(T, L);
          float sinTL = sqrt(max(0.0, 1.0 - TdotL * TdotL));
          float diffuseCyl = sinTL * 0.42 + 0.14;

          // Subtle angle-dependent thin-film iridescence on viscid capture silk (never neon)
          float phase = dot(T, V) * 9.5 + sinTH * 5.2 + vSide.y * 2.0;
          vec3 iridescence = vec3(
            0.5 + 0.5 * cos(phase + 0.0),
            0.5 + 0.5 * cos(phase + 2.094),
            0.5 + 0.5 * cos(phase + 4.188)
          );
          float iridMask = smoothstep(0.65, 0.98, sinTH) * (0.14 + 0.18 * step(3.5, vType));

          // Natural silk albedo: subtle cool ivory-silver under dawn ambient, warm gold under grazing sun
          vec3 ambientSilk = mix(vec3(0.46, 0.50, 0.54), uSkyColor * 0.65, 0.45);
          vec3 sunlitSilk = uSunColor * (diffuseCyl * 0.72 + specBroad * 0.55 + forwardScatter * 0.68);
          vec3 glintColor = mix(uSunColor * 1.45, iridescence * uSunColor * 1.6, iridMask);
          vec3 silkColor = ambientSilk * 0.38 + sunlitSilk + glintColor * specPrimary * (1.25 + forwardScatter * 1.15);

          // Subtle micro-beading glint along viscid capture spirals (glue droplets)
          if (vType > 3.5) {
            float bead = pow(max(0.0, sin(vSide.y * 28.0)), 6.0);
            silkColor += uSunColor * bead * specBroad * 0.35;
          }

          // Subtle kinetic shimmer when strand is actively vibrating
          float vib = clamp(vMeta.z, 0.0, 1.0);
          silkColor += uSunColor * vib * (0.28 + 0.45 * sinTH);

          // Optional tension stress visualization (calm sage -> warm gold -> terracotta crimson on overload)
          float tension = vMeta.y;
          float stressNorm = clamp((tension - 0.65) / 1.15, 0.0, 1.0);
          vec3 lowT = vec3(0.44, 0.74, 0.68);
          vec3 midT = vec3(0.95, 0.76, 0.34);
          vec3 highT = vec3(0.96, 0.31, 0.22);
          vec3 stressCol = stressNorm < 0.5
            ? mix(lowT, midT, stressNorm * 2.0)
            : mix(midT, highT, (stressNorm - 0.5) * 2.0);

          // Even when tension view is off, very high stress (>1.45) after a rupture gives a subtle warm highlight
          float autoStressHint = smoothstep(1.38, 1.95, tension) * 0.35;
          float tBlend = max(uTensionVis * 0.88, autoStressHint);
          silkColor = mix(silkColor, stressCol * (1.05 + specBroad * 0.45), tBlend);

          // Angle-dependent opacity: nearly invisible when unlit, luminous & crisp at grazing specular angles
          float structuralWeight = vType < 2.5 ? 0.52 : 0.34;
          float angleVisibility = clamp(
            structuralWeight + specPrimary * 0.58 + specBroad * 0.28 + forwardScatter * 0.25 + vib * 0.25 + tBlend * 0.45,
            0.22,
            0.96
          );
          float finalAlpha = edgeSoft * cylZ * angleVisibility * alphaState;

          gl_FragColor = vec4(silkColor, finalAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.silkMesh = new THREE.Mesh(this.silkGeo, this.silkMat);
    this.silkMesh.frustumCulled = false;
    this.silkMesh.renderOrder = 3;
    this.silkMesh.userData.noAO = true;
    this.group.add(this.silkMesh);

    // 2. Morning Dewdrops (InstancedMesh riding intact silk strands)
    // Uses optical clearcoat + sheen + envMap without expensive transmission pass!
    this.dewGeo = new THREE.SphereGeometry(1, 14, 12);
    this.dewMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#eef6fa'),
      roughness: 0.04,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.333,
      reflectivity: 0.95,
      iridescence: 0.22,
      iridescenceIOR: 1.33,
      transparent: true,
      opacity: 0.78,
      envMapIntensity: 2.1,
      depthWrite: false,
    });

    this.buildDewdropBindings();
    this.dewMesh = new THREE.InstancedMesh(
      this.dewGeo,
      this.dewMat,
      this.dewBindings.length
    );
    this.dewMesh.frustumCulled = false;
    this.dewMesh.castShadow = false;
    this.dewMesh.receiveShadow = false;
    this.dewMesh.renderOrder = 4;
    this.dewMesh.userData.noAO = true;
    this.group.add(this.dewMesh);

    // 3. Subtle Interactive Picking Highlight Ring (for hover feedback)
    this.hoverGeo = new THREE.RingGeometry(0.016, 0.022, 24);
    this.hoverMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f4cf8b'),
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    this.hoverRing = new THREE.Mesh(this.hoverGeo, this.hoverMat);
    this.hoverRing.renderOrder = 10;
    this.hoverRing.userData.noAO = true;
    this.hoverRing.visible = false;
    this.group.add(this.hoverRing);

    this.updateGeometry(0, 0.016);
  }

  private buildDewdropBindings(): void {
    // Deterministically scatter delicate, natural dew droplets primarily along capture spirals & outer radials
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < this.physics.edges.length; i++) {
      const e = this.physics.edges[i];
      if (e.type === 'hub') continue;

      const prob =
        e.type === 'spiral' ? 0.56 : e.type === 'radial' ? 0.26 : e.type === 'frame' ? 0.42 : 0.35;

      if (rand() < prob) {
        // 1 or occasionally 2 tiny dew beads per strand segment
        const count = e.type === 'spiral' && rand() < 0.28 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const baseRadius =
            e.type === 'spiral'
              ? 0.0032 + rand() * 0.0044
              : 0.0042 + rand() * 0.0052;
          this.dewBindings.push({
            edgeIndex: i,
            t: count === 2 ? (k === 0 ? 0.3 + rand() * 0.14 : 0.62 + rand() * 0.18) : 0.22 + rand() * 0.56,
            radius: baseRadius,
            elongation: 1.18 + rand() * 0.28,
          });
        }
      }
    }
  }

  public setShowTension(show: boolean): void {
    this.tensionBlendTarget = show ? 1.0 : 0.0;
  }

  public setShowDew(show: boolean): void {
    this.dewVisible = show;
    this.dewMesh.visible = show;
  }

  public setSunLighting(sunDir: THREE.Vector3, sunColor: THREE.Color, skyColor: THREE.Color): void {
    this.silkMat.uniforms.uSunDir.value.copy(sunDir).normalize();
    this.silkMat.uniforms.uSunColor.value.copy(sunColor);
    this.silkMat.uniforms.uSkyColor.value.copy(skyColor);
  }

  public setHoverFeedback(
    edgeIndex: number,
    point: THREE.Vector3 | null,
    camera: THREE.Camera,
    isRuptureMode: boolean
  ): void {
    this.hoveredEdgeIndex = edgeIndex;
    if (edgeIndex >= 0 && point) {
      this.hoverRing.visible = true;
      this.hoverRing.position.copy(point);
      this.hoverRing.quaternion.copy(camera.quaternion);
      this.hoverMat.color.set(isRuptureMode ? '#ef6d52' : '#f4cf8b');
      this.hoverMat.opacity = 0.85;
    } else {
      this.hoverRing.visible = false;
      this.hoverMat.opacity = 0;
    }
  }

  public updateGeometry(elapsedTime: number, dt: number): void {
    // Smoothly transition tension heatmap blend
    this.tensionBlendCurrent +=
      (this.tensionBlendTarget - this.tensionBlendCurrent) * Math.min(1, dt * 6.5);
    this.silkMat.uniforms.uTensionVis.value = this.tensionBlendCurrent;
    this.silkMat.uniforms.uTime.value = elapsedTime;

    const posArr = this.posAttr.array as Float32Array;
    const tanArr = this.tanAttr.array as Float32Array;
    const metaArr = this.metaAttr.array as Float32Array;
    const nodes = this.physics.nodes;
    const edges = this.physics.edges;

    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const na = nodes[e.a];
      const nb = nodes[e.b];

      _pA.copy(na.pos);
      _pB.copy(nb.pos);
      _tan.subVectors(_pB, _pA);
      const len = _tan.length();
      if (len > 1e-6) {
        _tan.multiplyScalar(1 / len);
      } else {
        _tan.set(1, 0, 0);
      }

      const v0 = i * 4;
      const isHovered = i === this.hoveredEdgeIndex ? 1 : 0;
      const alpha = e.intact ? e.repairAlpha : 0.0;
      const thick = e.thickness * (isHovered ? 1.75 : 1.0);
      const vibA = Math.min(1, na.vibration + isHovered * 0.45);
      const vibB = Math.min(1, nb.vibration + isHovered * 0.45);

      // Write A end (verts 0 & 1) and B end (verts 2 & 3)
      for (let k = 0; k < 4; k++) {
        const vi = v0 + k;
        const p = k < 2 ? _pA : _pB;
        const vib = k < 2 ? vibA : vibB;

        posArr[vi * 3 + 0] = p.x;
        posArr[vi * 3 + 1] = p.y;
        posArr[vi * 3 + 2] = p.z;

        tanArr[vi * 3 + 0] = _tan.x;
        tanArr[vi * 3 + 1] = _tan.y;
        tanArr[vi * 3 + 2] = _tan.z;

        metaArr[vi * 4 + 0] = thick;
        metaArr[vi * 4 + 1] = e.tension;
        metaArr[vi * 4 + 2] = vib;
        metaArr[vi * 4 + 3] = alpha;
      }
    }

    this.posAttr.needsUpdate = true;
    this.tanAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;

    // Update morning dewdrop transforms along intact strands
    if (this.dewVisible) {
      for (let i = 0; i < this.dewBindings.length; i++) {
        const b = this.dewBindings[i];
        const e = edges[b.edgeIndex];

        if (!e.intact || e.repairAlpha < 0.75) {
          _dummyScale.set(0, 0, 0);
          _dummyMatrix.makeScale(0, 0, 0);
          this.dewMesh.setMatrixAt(i, _dummyMatrix);
          continue;
        }

        const na = nodes[e.a];
        const nb = nodes[e.b];
        _mid.lerpVectors(na.pos, nb.pos, b.t);
        _tan.subVectors(nb.pos, na.pos);
        const len = _tan.length();
        if (len > 1e-5) {
          _tan.multiplyScalar(1 / len);
        } else {
          _tan.set(0, 1, 0);
        }

        // Bead hugs slightly below strand axis due to surface tension & gravity
        _dummyPos.copy(_mid);
        _dummyPos.y -= b.radius * 0.25;
        _dummyQuat.setFromUnitVectors(_upVec, _tan);

        const s = b.radius * THREE.MathUtils.smoothstep(e.repairAlpha, 0.75, 1.0);
        _dummyScale.set(s, s * b.elongation, s);
        _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
        this.dewMesh.setMatrixAt(i, _dummyMatrix);
      }
      this.dewMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.silkGeo.dispose();
    this.silkMat.dispose();
    this.dewGeo.dispose();
    this.dewMat.dispose();
    this.hoverGeo.dispose();
    this.hoverMat.dispose();
  }
}
