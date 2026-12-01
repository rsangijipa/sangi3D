import * as THREE from 'three';
import { createSculptedLatheGeometry, createTaperedTubeGeometry } from '../engine/model';
import { createFeatherMicroPBR, createWingBlurTexture, type ProceduralPBRSet } from '../engine/pbr';
import type { BirdTelemetry } from '../simulation/flightSim';

export type BirdFocusPartId = 'asas' | 'bico' | 'cauda' | 'postura';

export interface FocusPartInfo {
  id: BirdFocusPartId;
  label: string;
  shortNote: string;
  detail: string;
}

export const BIRD_FOCUS_PARTS: Record<BirdFocusPartId, FocusPartInfo> = {
  asas: {
    id: 'asas',
    label: 'Asas em oito',
    shortNote: 'Batimento invertido que gera sustentação na ida e na volta',
    detail:
      'Ao pairar, o ombro gira a asa em trajetória de ∞ (oito deitado), produzindo empuxo tanto no avanço quanto no recuo — visível com clareza em 0,25×.',
  },
  bico: {
    id: 'bico',
    label: 'Bico e cabeça estável',
    shortNote: 'A cabeça permanece quase imóvel enquanto o tronco oscila',
    detail:
      'O bico fino e levemente curvado encaixa-se nas corolas tubulares enquanto a estabilização cervical compensa a vibração das asas.',
  },
  cauda: {
    id: 'cauda',
    label: 'Leme caudal',
    shortNote: 'Abre em leque ao frear e fecha no deslocamento reto',
    detail:
      'As penas da cauda abrem-se em leque amplo para estabilizar o voo pairado e funcionam como freio aerodinâmico na aproximação à flor.',
  },
  postura: {
    id: 'postura',
    label: 'Postura e iridescência',
    shortNote: 'Tronco ereto ao pairar; brilho estrutural muda com o ângulo',
    detail:
      'O ângulo do corpo inclina de quase horizontal em cruzeiro para ~40° ao pairar. O brilho esmeralda e rubi nasce da microestrutura das penas sob a luz lateral.',
  },
};

/**
 * Enhances a MeshPhysicalMaterial with view-angle-dependent structural hummingbird iridescence
 * (shifting across emerald, turquoise, gold, and ruby depending on view-normal Fresnel angle).
 */
function applyStructuralIridescence(
  mat: THREE.MeshPhysicalMaterial,
  colorA: THREE.Color,
  colorB: THREE.Color,
  colorC: THREE.Color,
  strength: number,
  cacheKey: string,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uIridA = { value: colorA };
    shader.uniforms.uIridB = { value: colorB };
    shader.uniforms.uIridC = { value: colorC };
    shader.uniforms.uIridStrength = { value: strength };

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uIridA;
        uniform vec3 uIridB;
        uniform vec3 uIridC;
        uniform float uIridStrength;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 iridV = normalize(vViewPosition);
        vec3 iridN = normalize(normal);
        float ndotv = clamp(abs(dot(iridN, iridV)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 1.85);
        vec3 shiftCol = mix(uIridA, uIridB, smoothstep(0.12, 0.55, fresnel));
        shiftCol = mix(shiftCol, uIridC, smoothstep(0.52, 0.92, fresnel));
        gl_FragColor.rgb += shiftCol * (0.28 + fresnel * 0.85) * uIridStrength;
        #include <dithering_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => cacheKey;
}

/**
 * Builds a single sculpted hummingbird wing (overlapping primary & secondary remiges)
 * with shoulder pivot at (0, 0, 0), extending along +X (right) or -X (left).
 */
function buildSculptedWing(
  side: 1 | -1,
  covertMat: THREE.Material,
  primaryMat: THREE.Material,
  blurMat: THREE.MeshBasicMaterial,
): { pivot: THREE.Group; solidGroup: THREE.Group; blurMesh: THREE.Mesh } {
  const pivot = new THREE.Group();
  const solidGroup = new THREE.Group();

  // Leading-edge wing spar / wrist contour
  const sparCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.024, 0.004, 0.008),
    new THREE.Vector3(side * 0.056, 0.005, 0.002),
    new THREE.Vector3(side * 0.082, 0.001, -0.014),
  ]);
  const sparGeo = createTaperedTubeGeometry(sparCurve, 12, 6, (t) => 0.0038 * (1 - t * 0.65));
  const sparMesh = new THREE.Mesh(sparGeo, covertMat);
  sparMesh.castShadow = true;
  solidGroup.add(sparMesh);

  // Layered primary & secondary flight feathers (7 fanned tapered blades)
  const featherCount = 7;
  for (let i = 0; i < featherCount; i++) {
    const frac = i / (featherCount - 1); // 0 inner secondary -> 1 outermost long primary
    const length = 0.036 + frac * 0.052;
    const width = 0.011 - frac * 0.0035;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(side * length * 0.45, width * 0.58, side * length, width * 0.08);
    shape.quadraticCurveTo(side * length * 0.55, -width * 0.42, 0, -width * 0.14);
    shape.closePath();

    const fGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.0012,
      bevelEnabled: true,
      bevelThickness: 0.0004,
      bevelSize: 0.0004,
      bevelSegments: 1,
    });
    fGeo.rotateX(Math.PI * 0.5);

    const mesh = new THREE.Mesh(fGeo, i < 2 ? covertMat : primaryMat);
    mesh.position.set(side * (0.006 + frac * 0.014), 0.001 - i * 0.0003, 0.003 - (1 - frac) * 0.012);
    mesh.rotation.y = side * (-0.34 + frac * 0.42);
    mesh.rotation.z = side * (0.04 - frac * 0.06);
    mesh.castShadow = true;
    solidGroup.add(mesh);
  }

  pivot.add(solidGroup);

  // Motion-blur translucent wing fan (scales opacity with real-time wingbeat velocity)
  const blurGeo = new THREE.PlaneGeometry(0.095, 0.072);
  blurGeo.translate(side * 0.046, 0, -0.004);
  if (side < 0) {
    // Flip UV horizontally for left wing
    const uv = blurGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, 1 - uv.getX(i));
    }
  }
  blurGeo.rotateX(-Math.PI * 0.5);
  const blurMesh = new THREE.Mesh(blurGeo, blurMat);
  blurMesh.userData.noAO = true;
  blurMesh.castShadow = false;
  blurMesh.receiveShadow = false;
  pivot.add(blurMesh);

  return { pivot, solidGroup, blurMesh };
}

/**
 * Articulated macro hummingbird model (realistic ~11 cm scale in world meters, 12+ sculpted organic parts).
 */
export class HummingbirdRig {
  readonly root = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  readonly headGroup = new THREE.Group();
  readonly tailGroup = new THREE.Group();
  readonly feetGroup = new THREE.Group();

  private leftWing: { pivot: THREE.Group; solidGroup: THREE.Group; blurMesh: THREE.Mesh };
  private rightWing: { pivot: THREE.Group; solidGroup: THREE.Group; blurMesh: THREE.Mesh };
  private tailFeathers: THREE.Mesh[] = [];
  private wingBlurMat: THREE.MeshBasicMaterial;
  private featherPBR: ProceduralPBRSet;
  private wingBlurTex: THREE.CanvasTexture;
  private disposables: Array<{ dispose: () => void }> = [];

  readonly focusAnchors: Record<BirdFocusPartId, THREE.Object3D>;
  readonly hitProxy: THREE.Mesh;

  constructor(textureSize: number, anisotropy: number) {
    this.featherPBR = createFeatherMicroPBR(textureSize, anisotropy);
    this.wingBlurTex = createWingBlurTexture(256);

    // 1. Emerald-turquoise iridescent dorsal & crown plumage
    const emeraldMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x165f44),
      map: this.featherPBR.map,
      normalMap: this.featherPBR.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.featherPBR.roughnessMap,
      roughness: 0.34,
      metalness: 0.32,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
      iridescence: 1.0,
      iridescenceIOR: 1.42,
      iridescenceThicknessRange: [180, 440],
    });
    applyStructuralIridescence(
      emeraldMat,
      new THREE.Color(0x0b7a52),
      new THREE.Color(0x19b5a6),
      new THREE.Color(0xdcb43c),
      0.52,
      'hummingbird-emerald-v1',
    );

    // 2. Luminous ruby-magenta-gold gorget (throat shield) — angle-dependent jewel flash!
    const gorgetMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x521226),
      map: this.featherPBR.map,
      normalMap: this.featherPBR.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.24,
      metalness: 0.48,
      clearcoat: 0.75,
      clearcoatRoughness: 0.18,
      iridescence: 1.0,
      iridescenceIOR: 1.55,
      iridescenceThicknessRange: [240, 520],
    });
    applyStructuralIridescence(
      gorgetMat,
      new THREE.Color(0xd91d5c),
      new THREE.Color(0xff6b2b),
      new THREE.Color(0x1bc49c),
      0.85,
      'hummingbird-gorget-v1',
    );

    // 3. Soft matte pale-sage ventral breast/belly feathers
    const bellyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xbac4b2),
      map: this.featherPBR.map,
      normalMap: this.featherPBR.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.65,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0xe6ecdc),
    });

    // 4. Slate-violet primary wing & tail feathers
    const primaryMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x1e2533),
      normalMap: this.featherPBR.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.48,
      metalness: 0.16,
      iridescence: 0.55,
      iridescenceIOR: 1.32,
      iridescenceThicknessRange: [280, 420],
    });

    // 5. Fine dark glossy beak & feet
    const beakMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x141315),
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
    });

    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x060608),
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    const eyeRingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xd8dfd0),
      roughness: 0.75,
      metalness: 0.0,
    });

    this.wingBlurMat = new THREE.MeshBasicMaterial({
      map: this.wingBlurTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.disposables.push(
      emeraldMat,
      gorgetMat,
      bellyMat,
      primaryMat,
      beakMat,
      eyeMat,
      eyeRingMat,
      this.wingBlurMat,
    );

    // --- TORSO (Sculpted organic teardrop lathe, oriented along +Z forward) ---
    const torsoProfile = [
      new THREE.Vector2(0.0005, -0.036),
      new THREE.Vector2(0.0075, -0.028),
      new THREE.Vector2(0.0145, -0.012),
      new THREE.Vector2(0.0172, 0.005),
      new THREE.Vector2(0.0152, 0.02),
      new THREE.Vector2(0.0108, 0.031),
      new THREE.Vector2(0.0005, 0.036),
    ];
    const torsoGeo = createSculptedLatheGeometry(torsoProfile, 22, (_u, v) => ({
      scaleX: 0.86,
      scaleZ: 1.04 + Math.sin(v * Math.PI) * 0.08,
    }));
    torsoGeo.rotateX(Math.PI * 0.5);
    const torsoMesh = new THREE.Mesh(torsoGeo, emeraldMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.bodyGroup.add(torsoMesh);
    this.disposables.push(torsoGeo);

    // Sculpted ventral breast cushion (adds contrast & layered feather silhouette)
    const breastProfile = [
      new THREE.Vector2(0.0004, -0.024),
      new THREE.Vector2(0.011, -0.01),
      new THREE.Vector2(0.0138, 0.006),
      new THREE.Vector2(0.0112, 0.02),
      new THREE.Vector2(0.0004, 0.026),
    ];
    const breastGeo = createSculptedLatheGeometry(breastProfile, 16, () => ({
      scaleX: 0.84,
      scaleZ: 0.78,
    }));
    breastGeo.rotateX(Math.PI * 0.5);
    const breastMesh = new THREE.Mesh(breastGeo, bellyMat);
    breastMesh.position.set(0, -0.0048, 0.001);
    breastMesh.castShadow = true;
    this.bodyGroup.add(breastMesh);
    this.disposables.push(breastGeo);

    // Mantle cape feather layer across upper back
    const mantleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.013, 0.024),
      new THREE.Vector3(0, 0.016, 0.004),
      new THREE.Vector3(0, 0.011, -0.022),
      new THREE.Vector3(0, 0.005, -0.038),
    ]);
    const mantleGeo = createTaperedTubeGeometry(mantleCurve, 12, 10, (t) => 0.0125 * Math.sin((1 - t * 0.65) * Math.PI * 0.78));
    const mantleMesh = new THREE.Mesh(mantleGeo, emeraldMat);
    mantleMesh.scale.set(1.08, 0.55, 1.0);
    mantleMesh.castShadow = true;
    this.bodyGroup.add(mantleMesh);
    this.disposables.push(mantleGeo);

    // --- HEAD, GORGET, EYES & CURVED FINE BEAK ---
    this.headGroup.position.set(0, 0.012, 0.034);

    const headProfile = [
      new THREE.Vector2(0.0004, -0.014),
      new THREE.Vector2(0.0095, -0.01),
      new THREE.Vector2(0.0118, 0.0),
      new THREE.Vector2(0.0098, 0.01),
      new THREE.Vector2(0.0052, 0.015),
      new THREE.Vector2(0.0004, 0.0165),
    ];
    const headGeo = createSculptedLatheGeometry(headProfile, 18, () => ({
      scaleX: 0.9,
      scaleZ: 1.08,
    }));
    headGeo.rotateX(Math.PI * 0.5);
    const headMesh = new THREE.Mesh(headGeo, emeraldMat);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);
    this.disposables.push(headGeo);

    // Iridescent throat gorget bib
    const gorgetProfile = [
      new THREE.Vector2(0.0004, -0.012),
      new THREE.Vector2(0.0096, -0.004),
      new THREE.Vector2(0.0102, 0.005),
      new THREE.Vector2(0.0068, 0.011),
      new THREE.Vector2(0.0004, 0.0125),
    ];
    const gorgetGeo = createSculptedLatheGeometry(gorgetProfile, 16, () => ({
      scaleX: 0.96,
      scaleZ: 0.72,
    }));
    gorgetGeo.rotateX(Math.PI * 0.35);
    const gorgetMesh = new THREE.Mesh(gorgetGeo, gorgetMat);
    gorgetMesh.position.set(0, -0.0058, 0.003);
    this.headGroup.add(gorgetMesh);
    this.disposables.push(gorgetGeo);

    // Fine slightly decurved tubular beak (3.2 cm long — hallmark hummingbird proportion)
    const beakCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.001, 0.011),
      new THREE.Vector3(0, 0.0002, 0.025),
      new THREE.Vector3(0, -0.0022, 0.039),
      new THREE.Vector3(0, -0.0054, 0.049),
    ]);
    const beakGeo = createTaperedTubeGeometry(beakCurve, 14, 8, (t) => 0.0025 * Math.pow(1 - t * 0.88, 0.9));
    const beakMesh = new THREE.Mesh(beakGeo, beakMat);
    beakMesh.castShadow = true;
    this.headGroup.add(beakMesh);
    this.disposables.push(beakGeo);

    // Glossy eyes with tiny pale orbital feather ring
    const eyeGeo = new THREE.SphereGeometry(0.0028, 12, 10);
    const ringGeo = new THREE.TorusGeometry(0.0031, 0.00065, 6, 14);
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.0085, 0.0035, 0.0045);
      this.headGroup.add(eye);

      const ring = new THREE.Mesh(ringGeo, eyeRingMat);
      ring.position.set(side * 0.0082, 0.0035, 0.0045);
      ring.rotation.y = side * Math.PI * 0.5;
      this.headGroup.add(ring);
    }
    this.disposables.push(eyeGeo, ringGeo);
    this.bodyGroup.add(this.headGroup);

    // --- ARTICULATED WINGS (LEFT & RIGHT) ---
    this.rightWing = buildSculptedWing(1, emeraldMat, primaryMat, this.wingBlurMat);
    this.rightWing.pivot.position.set(0.011, 0.009, 0.008);
    this.bodyGroup.add(this.rightWing.pivot);

    this.leftWing = buildSculptedWing(-1, emeraldMat, primaryMat, this.wingBlurMat);
    this.leftWing.pivot.position.set(-0.011, 0.009, 0.008);
    this.bodyGroup.add(this.leftWing.pivot);

    // --- ARTICULATED 5-FEATHER TAIL FAN ---
    this.tailGroup.position.set(0, -0.003, -0.032);
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.quadraticCurveTo(0.0055, -0.022, 0.0034, -0.046);
    tailShape.quadraticCurveTo(0, -0.051, -0.0034, -0.046);
    tailShape.quadraticCurveTo(-0.0055, -0.022, 0, 0);
    const tailFeatherGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.0011,
      bevelEnabled: true,
      bevelThickness: 0.0003,
      bevelSize: 0.0003,
      bevelSegments: 1,
    });
    tailFeatherGeo.rotateX(Math.PI * 0.5);
    this.disposables.push(tailFeatherGeo);

    for (let i = -2; i <= 2; i++) {
      const f = new THREE.Mesh(tailFeatherGeo, i === 0 ? emeraldMat : primaryMat);
      f.position.set(i * 0.0018, -Math.abs(i) * 0.0005, 0);
      f.scale.set(1, 1, 1 + Math.abs(i) * 0.06); // slightly forked outer rectrices
      f.castShadow = true;
      this.tailGroup.add(f);
      this.tailFeathers.push(f);
    }
    this.bodyGroup.add(this.tailGroup);

    // --- DELICATE ARTICULATED FEET / TARSI (extend on perch, tuck cleanly in flight) ---
    this.feetGroup.position.set(0, -0.015, -0.002);
    for (const side of [-1, 1] as const) {
      const legCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.0055, 0, 0),
        new THREE.Vector3(side * 0.006, -0.008, 0.003),
        new THREE.Vector3(side * 0.0065, -0.014, 0.006),
      ]);
      const legGeo = createTaperedTubeGeometry(legCurve, 6, 5, () => 0.0011);
      const legMesh = new THREE.Mesh(legGeo, beakMat);
      this.feetGroup.add(legMesh);
      this.disposables.push(legGeo);

      // Tiny curved gripping toes
      const toeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.0065, -0.014, 0.006),
        new THREE.Vector3(side * 0.0065, -0.0155, 0.012),
        new THREE.Vector3(side * 0.0065, -0.0185, 0.011),
      ]);
      const toeGeo = createTaperedTubeGeometry(toeCurve, 5, 4, () => 0.00075);
      const toeMesh = new THREE.Mesh(toeGeo, beakMat);
      this.feetGroup.add(toeMesh);
      this.disposables.push(toeGeo);
    }
    this.bodyGroup.add(this.feetGroup);

    // --- FOCUS ANCHORS FOR MACRO PHOTOGRAPHIC OVERLAY ---
    const anchorAsas = new THREE.Object3D();
    anchorAsas.position.set(0.048, 0.018, 0.004);
    const anchorBico = new THREE.Object3D();
    anchorBico.position.set(0, 0.009, 0.072);
    const anchorCauda = new THREE.Object3D();
    anchorCauda.position.set(0, -0.006, -0.068);
    const anchorPostura = new THREE.Object3D();
    anchorPostura.position.set(0, 0.004, 0.01);

    this.bodyGroup.add(anchorAsas, anchorBico, anchorCauda, anchorPostura);
    this.focusAnchors = {
      asas: anchorAsas,
      bico: anchorBico,
      cauda: anchorCauda,
      postura: anchorPostura,
    };

    // Invisible generous touch/click hit proxy on layer 1 for selecting/focusing the bird
    const proxyGeo = new THREE.SphereGeometry(0.085, 10, 8);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
    this.hitProxy.layers.set(1);
    this.hitProxy.userData = { interactType: 'bird' };
    this.bodyGroup.add(this.hitProxy);
    this.disposables.push(proxyGeo, proxyMat);

    this.root.add(this.bodyGroup);
  }

  /**
   * Synchronizes articulated posture, figure-8 wing kinematics, controlled motion blur,
   * head stabilization, tail fan, and perch feet from deterministic simulation telemetry.
   */
  applyTelemetry(telemetry: BirdTelemetry, timeScale: 1 | 0.25, reducedMotion: boolean): void {
    this.root.position.set(telemetry.position.x, telemetry.position.y, telemetry.position.z);
    this.root.rotation.set(0, telemetry.headingYaw, 0);

    // Body pitch (positive = upright hovering tilt, negative = streamlined forward cruise)
    this.bodyGroup.rotation.x = -telemetry.bodyPitch;
    this.bodyGroup.rotation.z = telemetry.bodyBank;

    // Cervical head stabilization: counters body pitch so beak stays aligned horizontally toward flowers
    this.headGroup.rotation.x = telemetry.bodyPitch * 0.72;
    this.headGroup.rotation.y =
      telemetry.state === 'repouso'
        ? Math.sin(telemetry.simTime * 2.4) * 0.28
        : Math.sin(telemetry.simTime * 3.1) * 0.04;

    // Tail fan spread + downward aerodynamic counterweight pitch when hovering
    const spread = telemetry.tailSpread;
    this.tailGroup.rotation.x = -0.18 - spread * 0.36;
    for (let i = 0; i < this.tailFeathers.length; i++) {
      const idx = i - 2; // -2..+2
      this.tailFeathers[i].rotation.y = idx * (0.04 + spread * 0.16);
    }

    // Feet extend smoothly to grip perch, tuck into belly during flight
    const feet = telemetry.feetExtended;
    this.feetGroup.scale.setScalar(0.35 + feet * 0.65);
    this.feetGroup.position.y = -0.008 - feet * 0.009;

    // --- FIGURE-8 WING KINEMATICS & CONTROLLED MOTION BLUR ---
    const perched = telemetry.wingFreqHz < 4;
    if (perched) {
      // Fold wings neatly against flanks while resting on perch
      this.rightWing.pivot.rotation.set(-0.22, -1.18, -0.45);
      this.leftWing.pivot.rotation.set(-0.22, 1.18, 0.45);
      this.rightWing.solidGroup.visible = true;
      this.leftWing.solidGroup.visible = true;
      this.wingBlurMat.opacity = 0;
      this.rightWing.blurMesh.visible = false;
      this.leftWing.blurMesh.visible = false;
    } else {
      // Visual wing phase: in 1x mode reduce visual aliasing while keeping lush blur fan;
      // in 0.25x slow-mo reveal the crisp figure-8 pronation/supination stroke!
      const effectiveVisualPhase = reducedMotion
        ? telemetry.simTime * 6.0
        : timeScale < 0.5
          ? telemetry.wingPhase * 0.22
          : telemetry.wingPhase * 0.48;

      const sweep = Math.sin(effectiveVisualPhase); // Forward/back horizontal stroke
      const flap = Math.cos(effectiveVisualPhase * 2) * 0.26 + Math.sin(effectiveVisualPhase) * 0.38; // Figure-8 vertical dip
      const twist = Math.cos(effectiveVisualPhase) * 0.62; // Supination/pronation inversion!

      this.rightWing.pivot.rotation.set(
        twist + 0.18,
        sweep * 0.92 - 0.12,
        flap * 0.78 + 0.18,
      );
      this.leftWing.pivot.rotation.set(
        twist + 0.18,
        -sweep * 0.92 + 0.12,
        -flap * 0.78 - 0.18,
      );

      // Controlled wing blur: prominent translucent halo at 1x, crisp distinct feathers at 0.25x
      const blurOpacity = reducedMotion ? 0.12 : timeScale < 0.5 ? 0.14 : 0.66;
      this.wingBlurMat.opacity = blurOpacity;
      this.rightWing.blurMesh.visible = blurOpacity > 0.02;
      this.leftWing.blurMesh.visible = blurOpacity > 0.02;
      this.rightWing.blurMesh.rotation.z = sweep * 0.14;
      this.leftWing.blurMesh.rotation.z = -sweep * 0.14;
    }
  }

  dispose(): void {
    this.featherPBR.dispose();
    this.wingBlurTex.dispose();
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
      }
    });
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
