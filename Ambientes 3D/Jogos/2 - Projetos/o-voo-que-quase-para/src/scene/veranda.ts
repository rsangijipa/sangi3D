import * as THREE from 'three';
import {
  createContactShadowMesh,
  createCurvedLeafCardGeometry,
  createOrganicPetalGeometry,
  createRoundedBoxGeometry,
  createSculptedLatheGeometry,
  createTaperedTubeGeometry,
} from '../engine/model';
import {
  applyMetricBoxUV,
  createBambooPBR,
  createBarkPBR,
  createContactShadowTexture,
  createLeafCardTextures,
  createPlasterWallPBR,
  createTerracottaPBR,
  createTropicalWoodPBR,
  type ProceduralPBRSet,
} from '../engine/pbr';
import { attachWindToLeafMaterial } from '../engine/effects';
import {
  PERCH_POSITION,
  type FeederNode,
  type FlowerSpeciesId,
  type ObstacleZone,
  type RouteMetrics,
  type Vec3,
} from '../simulation/flightSim';
import type { QualityProfile } from '../engine/quality';

interface FlowerVisualPalette {
  tubeColor: number;
  tipColor: number;
  throatEmissive: number;
  potRimColor: number;
  petalCount: number;
  tubeLength: number;
  tubeCurve: number;
}

const FLOWER_SPECIES_PALETTE: Record<FlowerSpeciesId, FlowerVisualPalette> = {
  rubiflora: {
    tubeColor: 0xc92c3e,
    tipColor: 0xf46c4e,
    throatEmissive: 0xffa640,
    potRimColor: 0xd1524e,
    petalCount: 5,
    tubeLength: 0.088,
    tubeCurve: 0.022,
  },
  aurelia: {
    tubeColor: 0xd9871c,
    tipColor: 0xf8c948,
    throatEmissive: 0xffe074,
    potRimColor: 0xe3a839,
    petalCount: 6,
    tubeLength: 0.078,
    tubeCurve: 0.028,
  },
  cianea: {
    tubeColor: 0x3b48b2,
    tipColor: 0x7b6be6,
    throatEmissive: 0x8ad8ff,
    potRimColor: 0x6578e0,
    petalCount: 5,
    tubeLength: 0.095,
    tubeCurve: 0.018,
  },
};

export interface FeederVisual {
  id: 'A' | 'B' | 'C';
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  selectionRing: THREE.Mesh;
  nectarGlowMat: THREE.MeshStandardMaterial;
  blossomGroup: THREE.Group;
  contactShadow: THREE.Mesh;
  swayPhase: number;
}

/**
 * Builds the tropical veranda macro environment, perch branch, 3 movable botanical tubular-flower feeders,
 * toggleable hanging obstacles, layered defocused garden canopy, and 3D spline route visualizer.
 */
export class TropicalVerandaScene {
  readonly root = new THREE.Group();
  readonly feederVisuals = new Map<'A' | 'B' | 'C', FeederVisual>();
  readonly obstacleGroups = new Map<string, THREE.Group>();
  readonly routeGroup = new THREE.Group();

  private windUniforms = {
    uTime: { value: 0 },
    uStrength: { value: 1.0 },
  };

  private pbrSets: ProceduralPBRSet[] = [];
  private disposables: Array<{ dispose: () => void }> = [];
  private leafTextures: { map: THREE.CanvasTexture; alphaMap: THREE.CanvasTexture; dispose: () => void };
  private contactTex: THREE.CanvasTexture;

  private prevRouteLine: THREE.Mesh | null = null;
  private currRouteLine: THREE.Mesh | null = null;
  private plannedLegLine: THREE.Line | null = null;
  private lastPrevPointsCount = -1;
  private lastCurrPointsCount = -1;
  private lastPrevRouteId = -1;
  private lastCurrRouteId = -1;

  constructor(
    feeders: FeederNode[],
    obstacles: ObstacleZone[],
    profile: QualityProfile,
    anisotropy: number,
  ) {
    const texSize = profile.textureSize;
    const woodPBR = createTropicalWoodPBR(texSize, anisotropy);
    const barkPBR = createBarkPBR(texSize, anisotropy);
    const terracottaPBR = createTerracottaPBR(texSize, anisotropy);
    const plasterPBR = createPlasterWallPBR(texSize, anisotropy);
    const bambooPBR = createBambooPBR(texSize, anisotropy);
    this.pbrSets.push(woodPBR, barkPBR, terracottaPBR, plasterPBR, bambooPBR);

    this.leafTextures = createLeafCardTextures(256, anisotropy);
    this.contactTex = createContactShadowTexture(128);

    const woodMat = new THREE.MeshStandardMaterial({
      map: woodPBR.map,
      normalMap: woodPBR.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: woodPBR.roughnessMap,
      roughness: 0.78,
      metalness: 0.02,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x6e4a31),
      map: woodPBR.map,
      normalMap: woodPBR.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: woodPBR.roughnessMap,
      roughness: 0.82,
      metalness: 0.02,
    });
    const barkMat = new THREE.MeshStandardMaterial({
      map: barkPBR.map,
      normalMap: barkPBR.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: barkPBR.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
    });
    const terracottaMat = new THREE.MeshStandardMaterial({
      map: terracottaPBR.map,
      normalMap: terracottaPBR.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: terracottaPBR.roughnessMap,
      roughness: 0.84,
      metalness: 0.02,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xb88f4c),
      roughness: 0.34,
      metalness: 0.86,
      clearcoat: 0.25,
    });
    const plasterMat = new THREE.MeshStandardMaterial({
      map: plasterPBR.map,
      normalMap: plasterPBR.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: plasterPBR.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
    });
    const bambooMat = new THREE.MeshStandardMaterial({
      map: bambooPBR.map,
      normalMap: bambooPBR.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: bambooPBR.roughnessMap,
      roughness: 0.54,
      metalness: 0.02,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      map: this.leafTextures.map,
      alphaMap: this.leafTextures.alphaMap,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.56,
      metalness: 0.0,
    });
    const leafDepthMat = attachWindToLeafMaterial(leafMat, this.windUniforms);

    this.disposables.push(
      woodMat,
      darkWoodMat,
      barkMat,
      terracottaMat,
      brassMat,
      plasterMat,
      bambooMat,
      leafMat,
      leafDepthMat,
    );

    this.buildVerandaArchitecture(woodMat, darkWoodMat, plasterMat, brassMat);
    this.buildPerchBranch(barkMat, brassMat, leafMat);
    this.buildFeeders(feeders, terracottaMat, brassMat, leafMat);
    this.buildObstacles(obstacles, bambooMat, terracottaMat, brassMat, leafMat, leafDepthMat);
    this.buildBackgroundCanopy(leafMat, leafDepthMat, profile.foliageInstances);

    this.routeGroup.visible = false;
    this.routeGroup.userData.noAO = true;
    this.root.add(this.routeGroup);
  }

  private buildVerandaArchitecture(
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    plasterMat: THREE.Material,
    brassMat: THREE.Material,
  ): void {
    const archGroup = new THREE.Group();

    // Main wide veranda hardwood planter ledge (y top surface = 0.08 m)
    const ledgeGeo = createRoundedBoxGeometry(1.86, 0.075, 0.82, 0.012, 3);
    applyMetricBoxUV(ledgeGeo, 0.45);
    const ledge = new THREE.Mesh(ledgeGeo, woodMat);
    ledge.position.set(0.02, 0.0425, 0.0);
    ledge.castShadow = true;
    ledge.receiveShadow = true;
    archGroup.add(ledge);

    // Sub-apron fascia trim underneath ledge
    const apronGeo = createRoundedBoxGeometry(1.78, 0.085, 0.72, 0.008, 2);
    applyMetricBoxUV(apronGeo, 0.45);
    const apron = new THREE.Mesh(apronGeo, darkWoodMat);
    apron.position.set(0.02, -0.036, 0.0);
    apron.castShadow = true;
    apron.receiveShadow = true;
    archGroup.add(apron);

    // Vertical veranda balusters descending below ledge
    const balusterGeo = createRoundedBoxGeometry(0.048, 0.76, 0.048, 0.006, 2);
    applyMetricBoxUV(balusterGeo, 0.35);
    for (let i = -3; i <= 3; i++) {
      const b = new THREE.Mesh(balusterGeo, darkWoodMat);
      b.position.set(i * 0.26, -0.44, -0.28);
      b.castShadow = true;
      b.receiveShadow = true;
      archGroup.add(b);
    }

    // Lower deck floor plane (anchored well below so orbit camera never sees void)
    const deckGeo = createRoundedBoxGeometry(4.4, 0.08, 2.8, 0.01, 2);
    applyMetricBoxUV(deckGeo, 0.65);
    const deck = new THREE.Mesh(deckGeo, darkWoodMat);
    deck.position.set(0, -0.82, 0.55);
    deck.receiveShadow = true;
    archGroup.add(deck);

    // Side colonial veranda pillar on the left (anchors perch branch naturally)
    const pillarGeo = createRoundedBoxGeometry(0.18, 2.2, 0.18, 0.014, 2);
    applyMetricBoxUV(pillarGeo, 0.5);
    const leftPillar = new THREE.Mesh(pillarGeo, plasterMat);
    leftPillar.position.set(-0.92, 0.42, -0.24);
    leftPillar.castShadow = true;
    leftPillar.receiveShadow = true;
    archGroup.add(leftPillar);

    // Right wooden post framing the sunlit opening
    const rightPostGeo = createRoundedBoxGeometry(0.11, 2.1, 0.11, 0.01, 2);
    applyMetricBoxUV(rightPostGeo, 0.4);
    const rightPost = new THREE.Mesh(rightPostGeo, darkWoodMat);
    rightPost.position.set(0.95, 0.42, -0.26);
    rightPost.castShadow = true;
    rightPost.receiveShadow = true;
    archGroup.add(rightPost);

    // Overhead tropical pergola rafters + slats (crucial: casts golden striped light shadows!)
    const beamGeo = createRoundedBoxGeometry(2.3, 0.09, 0.08, 0.008, 2);
    applyMetricBoxUV(beamGeo, 0.5);
    const frontBeam = new THREE.Mesh(beamGeo, darkWoodMat);
    frontBeam.position.set(0.02, 1.28, 0.34);
    frontBeam.castShadow = true;
    archGroup.add(frontBeam);

    const backBeam = new THREE.Mesh(beamGeo, darkWoodMat);
    backBeam.position.set(0.02, 1.28, -0.34);
    backBeam.castShadow = true;
    archGroup.add(backBeam);

    const slatGeo = createRoundedBoxGeometry(0.052, 0.036, 0.96, 0.005, 2);
    applyMetricBoxUV(slatGeo, 0.4);
    for (let i = -5; i <= 5; i++) {
      const slat = new THREE.Mesh(slatGeo, woodMat);
      slat.position.set(i * 0.19, 1.33, 0.0);
      slat.castShadow = true;
      archGroup.add(slat);
    }

    // Small decorative brass corner brackets on the ledge
    const bracketGeo = createRoundedBoxGeometry(0.032, 0.014, 0.06, 0.003, 2);
    for (const x of [-0.82, 0.86]) {
      const br = new THREE.Mesh(bracketGeo, brassMat);
      br.position.set(x, 0.082, -0.34);
      archGroup.add(br);
    }

    this.root.add(archGroup);
  }

  private buildPerchBranch(
    barkMat: THREE.Material,
    brassMat: THREE.Material,
    leafMat: THREE.Material,
  ): void {
    const perchGroup = new THREE.Group();

    // Organic curved driftwood perch branch emerging from left pillar & curling to PERCH_POSITION
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.86, 0.25, -0.22),
      new THREE.Vector3(-0.74, 0.31, -0.18),
      new THREE.Vector3(PERCH_POSITION.x, PERCH_POSITION.y - 0.014, PERCH_POSITION.z),
      new THREE.Vector3(PERCH_POSITION.x + 0.13, PERCH_POSITION.y + 0.032, PERCH_POSITION.z - 0.06),
      new THREE.Vector3(PERCH_POSITION.x + 0.22, PERCH_POSITION.y + 0.082, PERCH_POSITION.z - 0.11),
    ]);
    const mainGeo = createTaperedTubeGeometry(
      mainCurve,
      26,
      10,
      (t, a) => (0.018 * (1 - t * 0.74) + 0.004) * (1 + Math.sin(a * 3 + t * 14) * 0.08),
    );
    const mainMesh = new THREE.Mesh(mainGeo, barkMat);
    mainMesh.castShadow = true;
    mainMesh.receiveShadow = true;
    perchGroup.add(mainMesh);

    // Secondary forked twig rising behind perch
    const forkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.69, 0.32, -0.17),
      new THREE.Vector3(-0.67, 0.43, -0.25),
      new THREE.Vector3(-0.62, 0.54, -0.3),
    ]);
    const forkGeo = createTaperedTubeGeometry(forkCurve, 14, 8, (t) => 0.009 * (1 - t * 0.72));
    const forkMesh = new THREE.Mesh(forkGeo, barkMat);
    forkMesh.castShadow = true;
    perchGroup.add(forkMesh);

    // Brass mounting collar at pillar
    const collarGeo = new THREE.TorusGeometry(0.022, 0.0045, 8, 16);
    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.position.set(-0.83, 0.265, -0.21);
    collar.rotation.y = Math.PI * 0.45;
    perchGroup.add(collar);

    // Small cluster of organic leaves near branch tip
    const leafGeo = createCurvedLeafCardGeometry(0.065, 0.115);
    const twigLeafPositions = [
      { pos: [-0.63, 0.52, -0.29], rot: [0.3, 0.6, -0.4] },
      { pos: [-0.66, 0.45, -0.25], rot: [0.5, -0.8, 0.35] },
      { pos: [-0.41, 0.42, -0.22], rot: [0.4, 0.4, -0.5] },
      { pos: [-0.38, 0.43, -0.24], rot: [0.2, 1.5, -0.3] },
    ];
    for (const lp of twigLeafPositions) {
      const lm = new THREE.Mesh(leafGeo, leafMat);
      lm.position.set(lp.pos[0], lp.pos[1], lp.pos[2]);
      lm.rotation.set(lp.rot[0], lp.rot[1], lp.rot[2]);
      lm.castShadow = true;
      perchGroup.add(lm);
    }

    this.root.add(perchGroup);
  }

  private buildFeeders(
    feeders: FeederNode[],
    terracottaMat: THREE.Material,
    brassMat: THREE.Material,
    leafMat: THREE.Material,
  ): void {
    // Shared sculpted terracotta planter pot profile
    const potProfile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.044, 0.0),
      new THREE.Vector2(0.052, 0.048),
      new THREE.Vector2(0.058, 0.095),
      new THREE.Vector2(0.064, 0.106),
      new THREE.Vector2(0.062, 0.116),
      new THREE.Vector2(0.052, 0.116),
      new THREE.Vector2(0.049, 0.098),
      new THREE.Vector2(0.001, 0.096),
    ];
    const potGeo = createSculptedLatheGeometry(potProfile, 24);
    const soilGeo = new THREE.CircleGeometry(0.051, 18);
    soilGeo.rotateX(-Math.PI / 2);
    const soilMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x281e15),
      roughness: 0.96,
      metalness: 0.0,
    });
    const stemMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x2d5a29),
      roughness: 0.65,
      metalness: 0.0,
    });
    const calyxMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x3a6e2d),
      roughness: 0.6,
      metalness: 0.0,
    });
    const leafGeo = createCurvedLeafCardGeometry(0.075, 0.13);
    this.disposables.push(potGeo, soilGeo, soilMat, stemMat, calyxMat, leafGeo);

    feeders.forEach((feeder, idx) => {
      const palette = FLOWER_SPECIES_PALETTE[feeder.species];
      const group = new THREE.Group();
      group.position.set(feeder.position.x, feeder.position.y, feeder.position.z);

      // Contact shadow directly on the wooden ledge (y = 0.002 local)
      const contactShadow = createContactShadowMesh(0.088, this.contactTex, 0.56);
      contactShadow.position.y = 0.002;
      group.add(contactShadow);

      // Terracotta planter pot
      const pot = new THREE.Mesh(potGeo, terracottaMat);
      pot.castShadow = true;
      pot.receiveShadow = true;
      group.add(pot);

      // Soil disc
      const soil = new THREE.Mesh(soilGeo, soilMat);
      soil.position.y = 0.098;
      group.add(soil);

      // Colored brass/enamel identifier band on pot rim (subtle species marker)
      const ringGeo = new THREE.TorusGeometry(0.062, 0.0032, 8, 28);
      ringGeo.rotateX(Math.PI / 2);
      const bandMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(palette.potRimColor),
        roughness: 0.42,
        metalness: 0.35,
      });
      const band = new THREE.Mesh(ringGeo, bandMat);
      band.position.y = 0.104;
      group.add(band);
      this.disposables.push(ringGeo, bandMat);

      // Interactive selection ring (glows when hovered/selected/dragged)
      const selRingGeo = new THREE.RingGeometry(0.074, 0.086, 36);
      selRingGeo.rotateX(-Math.PI / 2);
      const selRingMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xf6c96c),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const selectionRing = new THREE.Mesh(selRingGeo, selRingMat);
      selectionRing.position.y = 0.004;
      selectionRing.userData.noAO = true;
      group.add(selectionRing);
      this.disposables.push(selRingGeo, selRingMat);

      // Curved botanical stem reaching up to corollaOffset
      const blossomGroup = new THREE.Group();
      const topY = feeder.corollaOffset.y;
      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.095, 0),
        new THREE.Vector3(0.015, topY * 0.52, -0.01),
        new THREE.Vector3(0.028, topY * 0.88, -0.015),
        new THREE.Vector3(feeder.corollaOffset.x + 0.036, topY + 0.018, feeder.corollaOffset.z),
      ]);
      const stemGeo = createTaperedTubeGeometry(stemCurve, 18, 7, (t) => 0.0048 * (1 - t * 0.45));
      const stemMesh = new THREE.Mesh(stemGeo, stemMat);
      stemMesh.castShadow = true;
      blossomGroup.add(stemMesh);
      this.disposables.push(stemGeo);

      // Basal foliage rosette (4 curved tropical leaves around pot)
      for (let l = 0; l < 4; l++) {
        const angle = (l / 4) * Math.PI * 2 + idx * 0.7;
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(Math.cos(angle) * 0.018, 0.102, Math.sin(angle) * 0.018);
        leaf.rotation.set(0.62, angle, 0.12);
        leaf.castShadow = true;
        blossomGroup.add(leaf);
      }

      // --- SCULPTED TUBULAR FLOWER HEAD (Oriented toward hoverOffset!) ---
      const flowerHead = new THREE.Group();
      flowerHead.position.set(
        feeder.corollaOffset.x + 0.036,
        topY + 0.014,
        feeder.corollaOffset.z,
      );
      // Aim corolla opening toward the bird's hover point
      const dirToHover = new THREE.Vector3(
        feeder.hoverOffset.x - feeder.corollaOffset.x,
        feeder.hoverOffset.y - feeder.corollaOffset.y - 0.015,
        feeder.hoverOffset.z - feeder.corollaOffset.z,
      ).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirToHover);
      flowerHead.quaternion.copy(quat);

      // Green sculpted calyx cup
      const calyxProfile = [
        new THREE.Vector2(0.002, 0),
        new THREE.Vector2(0.007, 0.006),
        new THREE.Vector2(0.011, 0.018),
        new THREE.Vector2(0.009, 0.022),
      ];
      const calyxGeo = createSculptedLatheGeometry(calyxProfile, 12);
      calyxGeo.rotateX(Math.PI * 0.5);
      const calyx = new THREE.Mesh(calyxGeo, calyxMat);
      flowerHead.add(calyx);
      this.disposables.push(calyxGeo);

      // Curved tubular corolla body
      const tubeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0.012),
        new THREE.Vector3(0, palette.tubeCurve * 0.45, palette.tubeLength * 0.42),
        new THREE.Vector3(0, palette.tubeCurve * 0.15, palette.tubeLength * 0.8),
        new THREE.Vector3(0, -palette.tubeCurve * 0.15, palette.tubeLength),
      ]);
      const tubeGeo = createTaperedTubeGeometry(
        tubeCurve,
        16,
        14,
        (t) => 0.0065 + Math.pow(t, 1.35) * 0.0135,
        false,
      );
      const petalMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(palette.tubeColor),
        roughness: 0.46,
        metalness: 0.0,
        sheen: 0.72,
        sheenRoughness: 0.42,
        sheenColor: new THREE.Color(palette.tipColor),
        side: THREE.DoubleSide,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, petalMat);
      tubeMesh.castShadow = true;
      flowerHead.add(tubeMesh);
      this.disposables.push(tubeGeo, petalMat);

      // Flared organic pointed petals around the tubular mouth
      const petalGeo = createOrganicPetalGeometry(0.036, 0.022, -0.012, 0.004);
      for (let p = 0; p < palette.petalCount; p++) {
        const angle = (p / palette.petalCount) * Math.PI * 2;
        const pHolder = new THREE.Group();
        pHolder.position.set(0, -palette.tubeCurve * 0.15, palette.tubeLength - 0.004);
        pHolder.rotation.z = angle;

        const petal = new THREE.Mesh(petalGeo, petalMat);
        petal.position.y = 0.014;
        petal.rotation.x = 0.82;
        petal.castShadow = true;
        pHolder.add(petal);
        flowerHead.add(pHolder);
      }
      this.disposables.push(petalGeo);

      // Delicate glowing nectar throat + stamen filaments (emissive > 1.0 when full for subtle bloom!)
      const nectarGlowMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(palette.tipColor),
        emissive: new THREE.Color(palette.throatEmissive),
        emissiveIntensity: 1.25,
        roughness: 0.3,
      });
      const throatGeo = new THREE.SphereGeometry(0.0072, 10, 8);
      const throat = new THREE.Mesh(throatGeo, nectarGlowMat);
      throat.position.set(0, -palette.tubeCurve * 0.1, palette.tubeLength - 0.012);
      flowerHead.add(throat);

      // Fine golden stamens protruding gently
      const stamenCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, palette.tubeLength - 0.014),
        new THREE.Vector3(0.004, 0.005, palette.tubeLength + 0.014),
        new THREE.Vector3(0.007, 0.002, palette.tubeLength + 0.024),
      ]);
      const stamenGeo = createTaperedTubeGeometry(stamenCurve, 8, 5, () => 0.0008);
      for (let s = 0; s < 3; s++) {
        const st = new THREE.Mesh(stamenGeo, brassMat);
        st.rotation.z = (s / 3) * Math.PI * 2 + 0.4;
        flowerHead.add(st);
      }
      this.disposables.push(nectarGlowMat, throatGeo, stamenGeo);

      blossomGroup.add(flowerHead);

      // Secondary smaller bud on side stem for botanical realism
      const budCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.015, topY * 0.52, -0.01),
        new THREE.Vector3(-0.025, topY * 0.66, 0.024),
        new THREE.Vector3(-0.044, topY * 0.72, 0.036),
      ]);
      const budStemGeo = createTaperedTubeGeometry(budCurve, 8, 5, (t) => 0.0025 * (1 - t * 0.4));
      const budStem = new THREE.Mesh(budStemGeo, stemMat);
      blossomGroup.add(budStem);
      const budGeo = createSculptedLatheGeometry(
        [
          new THREE.Vector2(0.001, 0),
          new THREE.Vector2(0.008, 0.012),
          new THREE.Vector2(0.005, 0.028),
          new THREE.Vector2(0.0008, 0.036),
        ],
        10,
      );
      const budMesh = new THREE.Mesh(budGeo, petalMat);
      budMesh.position.set(-0.044, topY * 0.72, 0.036);
      budMesh.rotation.set(0.6, 0.2, 0.5);
      blossomGroup.add(budMesh);
      this.disposables.push(budStemGeo, budGeo);

      group.add(blossomGroup);

      // Generous invisible touch/mouse hit proxy on interactive layer 1 (easy to grab on mobile!)
      const proxyGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.42, 12);
      proxyGeo.translate(0, 0.21, 0);
      const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
      hitProxy.layers.set(1);
      hitProxy.userData = { interactType: 'feeder', feederId: feeder.id };
      group.add(hitProxy);
      this.disposables.push(proxyGeo, proxyMat);

      this.root.add(group);
      this.feederVisuals.set(feeder.id, {
        id: feeder.id,
        group,
        hitProxy,
        selectionRing,
        nectarGlowMat,
        blossomGroup,
        contactShadow,
        swayPhase: idx * 2.1,
      });
    });
  }

  private buildObstacles(
    obstacles: ObstacleZone[],
    bambooMat: THREE.Material,
    terracottaMat: THREE.Material,
    brassMat: THREE.Material,
    leafMat: THREE.Material,
    leafDepthMat: THREE.MeshDepthMaterial,
  ): void {
    const cordMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xcab696),
      roughness: 0.88,
      metalness: 0.0,
    });
    this.disposables.push(cordMat);

    for (const obs of obstacles) {
      const group = new THREE.Group();
      group.position.set(obs.position.x, obs.position.y, obs.position.z);
      group.visible = obs.active;

      if (obs.id === 'chime') {
        // Hanging bamboo wind chime suspended from pergola
        const ropeGeo = new THREE.CylinderGeometry(0.0025, 0.0025, 0.72, 6);
        const rope = new THREE.Mesh(ropeGeo, cordMat);
        rope.position.y = 0.52;
        group.add(rope);

        const capGeo = createSculptedLatheGeometry(
          [
            new THREE.Vector2(0.001, 0.025),
            new THREE.Vector2(0.072, 0.014),
            new THREE.Vector2(0.076, 0),
            new THREE.Vector2(0.001, 0),
          ],
          18,
        );
        const cap = new THREE.Mesh(capGeo, brassMat);
        cap.position.y = 0.16;
        cap.castShadow = true;
        group.add(cap);

        // 5 suspended bamboo chime tubes
        const tubeGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.28, 10);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const tube = new THREE.Mesh(tubeGeo, bambooMat);
          const lenScale = 0.84 + (i % 3) * 0.14;
          tube.scale.set(1, lenScale, 1);
          tube.position.set(Math.cos(a) * 0.052, 0.0 - (lenScale - 1) * 0.12, Math.sin(a) * 0.052);
          tube.castShadow = true;
          group.add(tube);
        }

        // Central wooden clapper disc
        const clapperGeo = createRoundedBoxGeometry(0.044, 0.008, 0.044, 0.003, 2);
        const clapper = new THREE.Mesh(clapperGeo, bambooMat);
        clapper.position.y = -0.03;
        group.add(clapper);

        this.disposables.push(ropeGeo, capGeo, tubeGeo, clapperGeo);
      } else {
        // Woven macramé hanging fern pot
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const cordCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(Math.cos(a) * 0.065, 0.02, Math.sin(a) * 0.065),
            new THREE.Vector3(Math.cos(a) * 0.028, 0.36, Math.sin(a) * 0.028),
            new THREE.Vector3(0, 0.82, 0),
          ]);
          const cordGeo = createTaperedTubeGeometry(cordCurve, 10, 5, () => 0.0022);
          const cord = new THREE.Mesh(cordGeo, cordMat);
          group.add(cord);
          this.disposables.push(cordGeo);
        }

        const potProfile = [
          new THREE.Vector2(0.001, -0.07),
          new THREE.Vector2(0.056, -0.058),
          new THREE.Vector2(0.074, 0.015),
          new THREE.Vector2(0.066, 0.025),
          new THREE.Vector2(0.001, 0.01),
        ];
        const potGeo = createSculptedLatheGeometry(potProfile, 18);
        const pot = new THREE.Mesh(potGeo, terracottaMat);
        pot.castShadow = true;
        group.add(pot);

        // Cascading fern fronds
        const frondGeo = createCurvedLeafCardGeometry(0.085, 0.2);
        for (let f = 0; f < 9; f++) {
          const a = (f / 9) * Math.PI * 2;
          const frond = new THREE.Mesh(frondGeo, leafMat);
          frond.customDepthMaterial = leafDepthMat;
          frond.position.set(Math.cos(a) * 0.045, 0.015, Math.sin(a) * 0.045);
          frond.rotation.set(1.15 + (f % 2) * 0.35, a, 0.1);
          frond.castShadow = true;
          group.add(frond);
        }
        this.disposables.push(potGeo, frondGeo);
      }

      this.root.add(group);
      this.obstacleGroups.set(obs.id, group);
    }
  }

  private buildBackgroundCanopy(
    leafMat: THREE.Material,
    leafDepthMat: THREE.MeshDepthMaterial,
    instanceCount: number,
  ): void {
    // Instanced tropical leaves forming layered lush sunlit backdrop behind the veranda
    const leafGeo = createCurvedLeafCardGeometry(0.28, 0.48);
    const inst = new THREE.InstancedMesh(leafGeo, leafMat, instanceCount);
    inst.customDepthMaterial = leafDepthMat;
    inst.castShadow = false;
    inst.receiveShadow = false;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = [0x1f4b23, 0x2c632d, 0x3b7832, 0x4f8a36, 0x1a3a1e];

    for (let i = 0; i < instanceCount; i++) {
      // Deterministic botanical distribution in layered depths (-1.1m to -6.5m)
      const s1 = Math.sin(i * 19.31 + 0.7) * 43758.5453;
      const s2 = Math.sin(i * 41.73 + 2.3) * 43758.5453;
      const s3 = Math.sin(i * 73.19 + 4.9) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);

      const depth = -1.05 - r3 * 4.8;
      const spreadX = 2.6 + Math.abs(depth) * 1.15;
      const x = (r1 - 0.5) * spreadX * 2;
      const y = -0.45 + r2 * 2.4;

      dummy.position.set(x, y, depth);
      dummy.rotation.set(0.3 + r2 * 1.2, (r1 - 0.5) * 2.8, (r3 - 0.5) * 1.4);
      const scale = (0.75 + r3 * 1.45) * (0.85 + Math.abs(depth) * 0.12);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      color.setHex(palette[i % palette.length]);
      color.offsetHSL((r2 - 0.5) * 0.03, (r1 - 0.5) * 0.08, (r3 - 0.5) * 0.08);
      inst.setColorAt(i, color);
    }

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    this.root.add(inst);
    this.disposables.push(leafGeo);

    // Soft distant tropical mountain/tree-line silhouette rings so horizon feels deep & natural
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x1f3626),
      roughness: 1.0,
      metalness: 0.0,
    });
    const ridgeGeo = new THREE.CylinderGeometry(13, 15, 4.5, 32, 1, true, Math.PI * 0.6, Math.PI * 0.85);
    const ridge = new THREE.Mesh(ridgeGeo, ridgeMat);
    ridge.position.set(0, -1.6, 0);
    ridge.userData.noAO = true;
    this.root.add(ridge);
    this.disposables.push(ridgeGeo, ridgeMat);
  }

  syncFeedersAndObstacles(
    feeders: FeederNode[],
    obstacles: ObstacleZone[],
    selectedFeederId: 'A' | 'B' | 'C' | null,
    hoveredFeederId: 'A' | 'B' | 'C' | null,
    simTime: number,
    reducedMotion: boolean,
  ): void {
    this.windUniforms.uTime.value = simTime;
    this.windUniforms.uStrength.value = reducedMotion ? 0.15 : 1.0;

    for (const f of feeders) {
      const vis = this.feederVisuals.get(f.id);
      if (!vis) continue;
      vis.group.position.set(f.position.x, f.position.y, f.position.z);

      // Gentle breeze sway on flower stems
      const swayAmt = reducedMotion ? 0.004 : 0.024;
      vis.blossomGroup.rotation.z = Math.sin(simTime * 1.6 + vis.swayPhase) * swayAmt;
      vis.blossomGroup.rotation.x = Math.cos(simTime * 1.2 + vis.swayPhase) * swayAmt * 0.65;

      // Nectar glow dims slightly as flower is sipped, brightens as it refills
      vis.nectarGlowMat.emissiveIntensity = 0.28 + f.nectar * 1.15;

      // Selection / hover ring clarity
      const selMat = vis.selectionRing.material as THREE.MeshBasicMaterial;
      if (selectedFeederId === f.id) {
        selMat.color.setHex(0xffd269);
        selMat.opacity = 0.92;
      } else if (hoveredFeederId === f.id) {
        selMat.color.setHex(0xe8f5d6);
        selMat.opacity = 0.6;
      } else {
        selMat.opacity = 0.0;
      }
    }

    for (const obs of obstacles) {
      const grp = this.obstacleGroups.get(obs.id);
      if (!grp) continue;
      grp.visible = obs.active;
      if (obs.active) {
        const sway = reducedMotion ? 0.005 : 0.032;
        grp.rotation.z = Math.sin(simTime * 1.1 + (obs.id === 'chime' ? 0 : 1.7)) * sway;
        grp.rotation.x = Math.cos(simTime * 0.85) * sway * 0.5;
      }
    }
  }

  /**
   * Updates 3D spline visualizations for Route Comparison ("Observar rota"):
   * - Previous completed route: soft warm amber tube
   * - Current route: luminous emerald-gold tube
   * - Upcoming active spline leg: fine dashed preview line
   */
  syncRouteVisuals(
    visible: boolean,
    current: RouteMetrics,
    previous: RouteMetrics | null,
    activeSpline: Vec3[],
  ): void {
    this.routeGroup.visible = visible;
    if (!visible) return;

    // 1. Previous route (Rota A)
    const prevId = previous ? previous.id : -1;
    const prevCount = previous ? previous.points.length : 0;
    if (prevId !== this.lastPrevRouteId || prevCount !== this.lastPrevPointsCount) {
      this.lastPrevRouteId = prevId;
      this.lastPrevPointsCount = prevCount;
      if (this.prevRouteLine) {
        this.routeGroup.remove(this.prevRouteLine);
        this.prevRouteLine.geometry.dispose();
        (this.prevRouteLine.material as THREE.Material).dispose();
        this.prevRouteLine = null;
      }
      if (previous && previous.points.length >= 2) {
        const vecs = previous.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
        const curve = new THREE.CatmullRomCurve3(vecs);
        const geo = new THREE.TubeGeometry(curve, Math.min(120, vecs.length * 2), 0.0032, 6, false);
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0xf0a957),
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        });
        this.prevRouteLine = new THREE.Mesh(geo, mat);
        this.prevRouteLine.userData.noAO = true;
        this.routeGroup.add(this.prevRouteLine);
      }
    }

    // 2. Current route (Rota B)
    if (current.id !== this.lastCurrRouteId || current.points.length !== this.lastCurrPointsCount) {
      this.lastCurrRouteId = current.id;
      this.lastCurrPointsCount = current.points.length;
      if (this.currRouteLine) {
        this.routeGroup.remove(this.currRouteLine);
        this.currRouteLine.geometry.dispose();
        (this.currRouteLine.material as THREE.Material).dispose();
        this.currRouteLine = null;
      }
      if (current.points.length >= 2) {
        const vecs = current.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
        const curve = new THREE.CatmullRomCurve3(vecs);
        const geo = new THREE.TubeGeometry(curve, Math.min(140, vecs.length * 2), 0.0044, 6, false);
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0x63f0be),
          transparent: true,
          opacity: 0.82,
          depthWrite: false,
        });
        this.currRouteLine = new THREE.Mesh(geo, mat);
        this.currRouteLine.userData.noAO = true;
        this.routeGroup.add(this.currRouteLine);
      }
    }

    // 3. Active planned spline preview
    if (this.plannedLegLine) {
      this.routeGroup.remove(this.plannedLegLine);
      this.plannedLegLine.geometry.dispose();
      (this.plannedLegLine.material as THREE.Material).dispose();
      this.plannedLegLine = null;
    }
    if (activeSpline.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(
        activeSpline.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
      );
      const pts = curve.getPoints(28);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineDashedMaterial({
        color: new THREE.Color(0xfff1b5),
        dashSize: 0.022,
        gapSize: 0.014,
        transparent: true,
        opacity: 0.68,
      });
      this.plannedLegLine = new THREE.Line(geo, mat);
      this.plannedLegLine.computeLineDistances();
      this.plannedLegLine.userData.noAO = true;
      this.routeGroup.add(this.plannedLegLine);
    }
  }

  dispose(): void {
    for (const p of this.pbrSets) p.dispose();
    this.leafTextures.dispose();
    this.contactTex.dispose();

    if (this.prevRouteLine) {
      this.prevRouteLine.geometry.dispose();
      (this.prevRouteLine.material as THREE.Material).dispose();
    }
    if (this.currRouteLine) {
      this.currRouteLine.geometry.dispose();
      (this.currRouteLine.material as THREE.Material).dispose();
    }
    if (this.plannedLegLine) {
      this.plannedLegLine.geometry.dispose();
      (this.plannedLegLine.material as THREE.Material).dispose();
    }

    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
