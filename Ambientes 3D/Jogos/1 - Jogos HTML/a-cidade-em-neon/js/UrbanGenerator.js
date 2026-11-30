import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/**
 * UrbanGenerator — Builds the narrow commercial neon street:
 * wet reflective asphalt, sidewalks, multi-level storefronts, streetlamps,
 * bistro tables, overhead cables, and steam vents.
 */
export class UrbanGenerator {
  constructor(scene, mats, arch) {
    this.scene = scene;
    this.mats = mats;
    this.arch = arch;

    this.root = new THREE.Group();
    this.neonLights = [];
    this.storeLights = [];
    this.streetLamps = [];
    this.steamVents = [];
    this.reflector = null;

    this._buildStreet();
    this._buildBuildings();
    this._buildStreetFurniture();
    this.scene.add(this.root);
  }

  _buildStreet() {
    // Roadway (x = -3.6..3.6, z = -26..26)
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 54), this.mats.asphalt);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    this.root.add(road);

    // Real-time planar reflector slightly above asphalt for wet puddle reflections
    this.reflector = new Reflector(new THREE.PlaneGeometry(7.0, 52), {
      clipBias: 0.003,
      textureWidth: 256,
      textureHeight: 256,
      color: 0x38424d,
    });
    this.reflector.rotation.x = -Math.PI / 2;
    this.reflector.position.y = 0.008;
    // Blend reflector subtly via material opacity
    this.reflector.material.transparent = true;
    this.reflector.material.opacity = 0.28;
    this.root.add(this.reflector);

    // Sidewalks (left x=-5.6..-3.6, right x=3.6..5.6)
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 54), this.mats.sidewalk);
      sw.position.set(side * 4.9, 0.08, 0);
      sw.receiveShadow = true;
      this.root.add(sw);
    }
  }

  _buildBuildings() {
    const leftSpecs = [
      { z: -16, floors: 3, wall: this.mats.brick, awn: this.mats.awningRed, sign: 'BAR DA ESQUINA', color: '#ff3b7f', cat: 'bar' },
      { z: -8, floors: 2, wall: this.mats.plasterWarm, awn: this.mats.awningTeal, sign: 'RAMEN & LÁMEN', color: '#00e5ff', cat: 'food' },
      { z: 0, floors: 4, wall: this.mats.concreteDark, awn: this.mats.awningRed, sign: 'HOTEL CENTRAL', color: '#ffb84d', cat: 'hotel' },
      { z: 8, floors: 3, wall: this.mats.brick, awn: this.mats.awningTeal, sign: 'CAFÉ 24H', color: '#4dffb8', cat: 'cafe' },
      { z: 16, floors: 2, wall: this.mats.plasterWarm, awn: this.mats.awningRed, sign: 'DISCOS & VINIL', color: '#b86bff', cat: 'shop' },
    ];
    const rightSpecs = [
      { z: -16, floors: 2, wall: this.mats.plasterWarm, awn: this.mats.awningTeal, sign: 'ATELIER', color: '#ff7043', cat: 'shop' },
      { z: -8, floors: 4, wall: this.mats.brick, awn: this.mats.awningRed, sign: 'CHOPPERIA', color: '#ff2e63', cat: 'bar' },
      { z: 0, floors: 3, wall: this.mats.concreteDark, awn: this.mats.awningTeal, sign: 'BISTRÔ SUL', color: '#2de2e6', cat: 'food' },
      { z: 8, floors: 2, wall: this.mats.plasterWarm, awn: this.mats.awningRed, sign: 'LIVRARIA', color: '#ffd166', cat: 'shop' },
      { z: 16, floors: 3, wall: this.mats.brick, awn: this.mats.awningTeal, sign: 'ESPRESSO', color: '#00f5d4', cat: 'cafe' },
    ];

    const depthX = 6.0;
    for (const s of leftSpecs) {
      const b = this.arch.createCommercialBuilding({
        widthZ: 7.6,
        depthX,
        floors: s.floors,
        wallMat: s.wall,
        awningMat: s.awn,
        signText: s.sign,
        neonColor: s.color,
        category: s.cat,
        side: 1,
        neonLights: this.neonLights,
        storeLights: this.storeLights,
        steamVents: [],
      });
      b.position.set(-6.2 - depthX / 2, 0.16, s.z);
      this.root.add(b);
      if (s.cat === 'food' || s.cat === 'cafe') {
        this.steamVents.push(new THREE.Vector3(-4.2, 0.45, s.z + 1.8));
      }
    }

    for (const s of rightSpecs) {
      const b = this.arch.createCommercialBuilding({
        widthZ: 7.6,
        depthX,
        floors: s.floors,
        wallMat: s.wall,
        awningMat: s.awn,
        signText: s.sign,
        neonColor: s.color,
        category: s.cat,
        side: -1,
        neonLights: this.neonLights,
        storeLights: this.storeLights,
        steamVents: [],
      });
      b.position.set(6.2 + depthX / 2, 0.16, s.z);
      this.root.add(b);
      if (s.cat === 'food' || s.cat === 'bar') {
        this.steamVents.push(new THREE.Vector3(4.2, 0.45, s.z - 1.6));
      }
    }
  }

  _buildStreetFurniture() {
    // Streetlamps alternating along sidewalks
    const lampCoords = [
      [-3.85, -12, 0],
      [-3.85, 4, 0],
      [-3.85, 18, 0],
      [3.85, -18, Math.PI],
      [3.85, -4, Math.PI],
      [3.85, 12, Math.PI],
    ];
    for (const [lx, lz, rot] of lampCoords) {
      const l = this.arch.createStreetLamp();
      l.group.position.set(lx, 0.16, lz);
      l.group.rotation.y = rot;
      this.root.add(l.group);
      this.streetLamps.push(l);
    }

    // Bistro tables outside cafes/bars
    const tableSpots = [[-5.1, -15.5], [-5.1, 8.2], [5.1, -7.8], [5.1, 0.4]];
    for (const [tx, tz] of tableSpots) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12), this.mats.concreteDark);
      top.position.set(tx, 0.92, tz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.18, 0.76, 8), this.mats.darkMetal);
      leg.position.set(tx, 0.54, tz);
      this.root.add(top, leg);
    }

    // Overhead utility cables crossing street
    for (const cz of [-12, 4, 18]) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 8.2, 6), this.mats.darkMetal);
      wire.rotation.z = Math.PI / 2;
      wire.position.set(0, 5.1, cz);
      this.root.add(wire);
    }
  }

  setEstablishmentMode(mode, intensity = 1.0) {
    const k = Math.max(0, Math.min(1.5, intensity));
    for (const item of [...this.neonLights, ...this.storeLights]) {
      let on = true;
      if (mode === 'bars') on = item.category === 'bar' || item.category === 'cafe';
      else if (mode === 'late') on = item.category === 'hotel' || item.category === 'cafe';
      else if (mode === 'off') on = false;

      const mult = on ? k : 0.04;
      item.light.intensity = item.maxInt * mult;
      item.mat.emissiveIntensity = item.baseEmissive * mult;
    }
  }

  setWetness(wet) {
    if (this.reflector) {
      this.reflector.material.opacity = THREE.MathUtils.lerp(0.0, 0.34, wet);
    }
  }
}
