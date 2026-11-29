/**
 * BeeModelSystem.js — Anatomically detailed Apis mellifera 3D models.
 * Features: faceted compound eyes, 3 ocelli, segmented antennae, mandibles,
 * animated proboscis, hairy thorax, segmented breathing abdomen,
 * 2 pairs of veined iridescent wings + motion-blur fan, 6 articulated legs
 * with corbiculae (pollen baskets), and caste morphology (Queen, Worker, Drone).
 */
import * as THREE from 'three';
import { ROLES } from '../core/Config.js';

export class BeeModelSystem {
  constructor(scene, mats) {
    this.scene = scene;
    this.mats = mats;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.beeMeshes = new Map();
    this.hitboxes = [];
    this.routeLines = [];
    this.showRoutes = false;

    // Shared unit geometries
    this._sphere = new THREE.SphereGeometry(1, 12, 10);
    this._lowSphere = new THREE.SphereGeometry(1, 8, 6);
    this._cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
    this._wingPlane = new THREE.PlaneGeometry(0.11, 0.044);
    this._wingPlane.translate(0.055, 0, 0);
    this._hindWingPlane = new THREE.PlaneGeometry(0.075, 0.032);
    this._hindWingPlane.translate(0.037, 0, 0);
    this._blurFan = new THREE.CircleGeometry(0.095, 10, -0.45, 0.9);
    this._routeMat = new THREE.LineBasicMaterial({ color: 0xf0b83a, transparent: true, opacity: 0.72 });
  }

  _createBeeMesh(agent) {
    const { chitinDark, chitinAmber, beeEye, beeHair, wing, pollenMat } = this.mats;
    const root = new THREE.Group();
    const roleCfg = ROLES[agent.role] || ROLES.forager;
    root.scale.set(...roleCfg.scale);

    // Hitbox for selection
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 6, 6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.userData = { kind: 'bee', id: agent.id };
    root.add(hit);
    this.hitboxes.push(hit);

    // 1. THORAX (organic ellipsoid + hair coat)
    const thorax = new THREE.Mesh(this._sphere, chitinDark);
    thorax.scale.set(0.034, 0.032, 0.042);
    thorax.castShadow = true;
    root.add(thorax);

    const thoraxHair = new THREE.Mesh(this._lowSphere, beeHair);
    thoraxHair.scale.set(0.037, 0.035, 0.040);
    thoraxHair.position.set(0, 0.003, 0);
    root.add(thoraxHair);

    // 2. HEAD (compound eyes, 3 ocelli, segmented antennae, mandibles, proboscis)
    const head = new THREE.Group();
    head.position.set(0, 0.002, 0.048);
    root.add(head);

    const cranium = new THREE.Mesh(this._lowSphere, chitinDark);
    cranium.scale.set(0.024, 0.023, 0.019);
    head.add(cranium);

    const eyeScale = agent.role === 'drone' ? [0.014, 0.018, 0.015] : [0.010, 0.015, 0.013];
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(this._lowSphere, beeEye);
      eye.scale.set(...eyeScale);
      eye.position.set(side * 0.017, 0.002, 0.004);
      head.add(eye);

      // Segmented antenna (scape + flagellum)
      const ant = new THREE.Group();
      ant.position.set(side * 0.007, 0.011, 0.014);
      const scape = new THREE.Mesh(this._cyl, chitinDark);
      scape.scale.set(0.002, 0.018, 0.002);
      scape.position.set(side * 0.004, 0.006, 0.006);
      scape.rotation.set(0.6, 0, -side * 0.4);
      const flag = new THREE.Mesh(this._cyl, chitinDark);
      flag.scale.set(0.0016, 0.022, 0.0016);
      flag.position.set(side * 0.012, 0.008, 0.018);
      flag.rotation.set(1.2, 0, -side * 0.6);
      ant.add(scape, flag);
      head.add(ant);

      // Mandibles
      const mand = new THREE.Mesh(this._lowSphere, chitinDark);
      mand.scale.set(0.004, 0.005, 0.007);
      mand.position.set(side * 0.006, -0.014, 0.014);
      head.add(mand);
    }

    // 3 Ocelli on top of head
    for (const [ox, oz] of [[0, 0.006], [-0.004, 0.002], [0.004, 0.002]]) {
      const oc = new THREE.Mesh(this._lowSphere, chitinAmber);
      oc.scale.set(0.0022, 0.0022, 0.0022);
      oc.position.set(ox, 0.021, oz);
      head.add(oc);
    }

    // Animated proboscis
    const proboscis = new THREE.Mesh(this._cyl, chitinAmber);
    proboscis.scale.set(0.0018, 0.028, 0.0018);
    proboscis.position.set(0, -0.016, 0.015);
    proboscis.rotation.x = 1.1;
    proboscis.visible = false;
    head.add(proboscis);

    // 3. ABDOMEN (segmented tergite bands + respiratory pulse)
    const abdomen = new THREE.Group();
    abdomen.position.set(0, -0.004, -0.055);
    root.add(abdomen);

    const segCount = 5;
    for (let s = 0; s < segCount; s++) {
      const t = s / (segCount - 1);
      const r = Math.sin((0.2 + t * 0.72) * Math.PI) * 0.034 + 0.008;
      const isAmber = agent.role === 'queen' ? s < 4 : s % 2 === 0;
      const seg = new THREE.Mesh(this._lowSphere, isAmber ? chitinAmber : chitinDark);
      seg.scale.set(r, r * 0.92, 0.018);
      seg.position.set(0, -t * 0.008, -s * 0.018);
      seg.castShadow = true;
      abdomen.add(seg);
    }

    // 4. TWO PAIRS OF WINGS (forewing + hindwing + high-freq motion blur fan)
    const wings = [];
    for (const side of [-1, 1]) {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.022, 0.028, 0.008);
      wPivot.scale.x = side;
      const fore = new THREE.Mesh(this._wingPlane, wing);
      fore.rotation.x = -Math.PI / 2;
      fore.rotation.z = -0.25;
      const hind = new THREE.Mesh(this._hindWingPlane, wing);
      hind.rotation.x = -Math.PI / 2;
      hind.rotation.z = -0.62;
      hind.position.set(0.005, -0.002, -0.012);

      const blur = new THREE.Mesh(
        this._blurFan,
        new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
      );
      blur.rotation.x = -Math.PI / 2;
      blur.rotation.y = Math.PI / 2;
      wPivot.add(fore, hind, blur);
      root.add(wPivot);
      wings.push({ pivot: wPivot, blur });
    }

    // 5. SIX ARTICULATED LEGS + CORBICULAE (pollen baskets)
    const legs = [];
    const pollenBaskets = [];
    for (let li = 0; li < 3; li++) {
      const zOff = (1 - li) * 0.024;
      for (const side of [-1, 1]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.022, -0.020, zOff);
        const femur = new THREE.Mesh(this._cyl, chitinDark);
        femur.scale.set(0.003, 0.024, 0.003);
        femur.position.set(side * 0.008, -0.010, 0);
        femur.rotation.z = side * 0.55;
        const tibia = new THREE.Mesh(this._cyl, chitinDark);
        tibia.scale.set(0.0024, 0.026, 0.0024);
        tibia.position.set(side * 0.016, -0.028, -0.002);
        tibia.rotation.z = -side * 0.25;
        legPivot.add(femur, tibia);

        if (li === 2 && agent.role !== 'queen' && agent.role !== 'drone') {
          const basket = new THREE.Mesh(this._lowSphere, pollenMat);
          basket.scale.set(0.008, 0.009, 0.008);
          basket.position.set(side * 0.016, -0.024, -0.002);
          basket.visible = false;
          legPivot.add(basket);
          pollenBaskets.push(basket);
        }
        root.add(legPivot);
        legs.push({ pivot: legPivot, idx: li, side });
      }
    }

    this.group.add(root);
    return { root, head, proboscis, abdomen, wings, legs, pollenBaskets, role: agent.role };
  }

  sync(state, time, paused) {
    const activeIds = new Set();

    for (let i = 0; i < state.agents.length; i++) {
      const a = state.agents[i];
      activeIds.add(a.id);

      let entry = this.beeMeshes.get(a.id);
      if (!entry || entry.role !== a.role) {
        if (entry) this.group.remove(entry.root);
        entry = this._createBeeMesh(a);
        this.beeMeshes.set(a.id, entry);
      }

      const r = entry.root;
      r.position.set(a.pos[0], a.pos[1], a.pos[2]);
      r.rotation.set(a.pitch || 0, a.yaw || 0, a.roll || 0, 'YXZ');

      // Proboscis extension when collecting nectar
      entry.proboscis.visible = a.phase === 'collect_nectar';

      // Pollen basket visibility & size proportional to pollenCargo
      const hasPollen = a.pollenCargo > 0.05;
      const pScale = 0.005 + Math.min(0.009, a.pollenCargo * 0.012);
      for (const pb of entry.pollenBaskets) {
        pb.visible = hasPollen;
        pb.scale.set(pScale, pScale * 1.15, pScale);
      }

      // Wing flapping & leg posture
      const isComb = ['idle', 'walk_comb', 'feed_brood', 'build_wax', 'clean_cell', 'guard_entry', 'waggle_dance'].includes(a.phase);
      const isFanning = a.phase === 'fan_hive';

      if (!paused) {
        const flapFreq = isFanning ? 42 : isComb ? 0 : 62;
        const flapAmp = isFanning ? 0.55 : isComb ? 0 : 0.72;
        const flap = flapFreq > 0 ? Math.sin(time * flapFreq + a.id * 1.3) * flapAmp : 0;

        entry.wings[0].pivot.rotation.z = isComb ? -0.15 : flap;
        entry.wings[1].pivot.rotation.z = isComb ? 0.15 : -flap;
        entry.wings[0].pivot.rotation.y = isComb ? 0.45 : 0;
        entry.wings[1].pivot.rotation.y = isComb ? -0.45 : 0;
        entry.wings[0].blur.visible = !isComb;
        entry.wings[1].blur.visible = !isComb;

        // Abdominal breathing pulse
        const breath = 1 + Math.sin(time * 3.5 + a.id) * 0.035;
        entry.abdomen.scale.set(breath, breath, 1);

        // Leg walking kinematics on comb vs tucked in flight
        for (const lg of entry.legs) {
          if (isComb) {
            lg.pivot.rotation.x = Math.sin(time * 14 + lg.idx * 2.1 + lg.side) * 0.28;
          } else {
            lg.pivot.rotation.x = -0.35; // tucked backward in flight
          }
        }
      }
    }

    // Remove dead/despawned bees
    for (const [id, entry] of this.beeMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(entry.root);
        this.beeMeshes.delete(id);
      }
    }

    // Route lines
    this._syncRoutes(state);
  }

  _syncRoutes(state) {
    while (this.routeLines.length < state.agents.length) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, this._routeMat);
      line.visible = false;
      line.frustumCulled = false;
      this.group.add(line);
      this.routeLines.push(line);
    }

    for (let i = 0; i < this.routeLines.length; i++) {
      const line = this.routeLines[i];
      const a = state.agents[i];
      if (!this.showRoutes || !a || a.targetPlot < 0 || ['idle', 'walk_comb', 'waggle_dance'].includes(a.phase)) {
        line.visible = false;
        continue;
      }
      const bm = this.beeMeshes.get(a.id);
      if (!bm) { line.visible = false; continue; }
      line.visible = true;
      const pos = line.geometry.attributes.position;
      pos.setXYZ(0, -1.8, 0.72, 0.66);
      pos.setXYZ(1, a.pos[0], Math.max(a.pos[1], 1.15), a.pos[2]);
      pos.setXYZ(2, a.pos[0], a.pos[1], a.pos[2]);
      pos.needsUpdate = true;
    }
  }

  dispose() {
    this._sphere.dispose();
    this._lowSphere.dispose();
    this._cyl.dispose();
    this._wingPlane.dispose();
    this._hindWingPlane.dispose();
    this._blurFan.dispose();
    this._routeMat.dispose();
    for (const l of this.routeLines) l.geometry.dispose();
  }
}
