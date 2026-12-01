import * as THREE from 'three';
import type { WebMetrics } from './types';

export type SilkStrandType = 'anchor' | 'frame' | 'radial' | 'hub' | 'spiral';

export interface WebAnchorSpec {
  id: string;
  position: THREE.Vector3;
  branchSide: 'left' | 'right';
  swayWeight: number; // 0 = near rigid stem, 1 = flexible tip
  normal: THREE.Vector3; // surface normal on bark for orienting silk anchor pad
}

export interface WebNode {
  id: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  force: THREE.Vector3;
  restPos: THREE.Vector3;
  mass: number;
  pinned: boolean;
  anchorIndex: number; // -1 if not an anchor
  vibration: number; // decayed local mechanical energy 0..1
  ringIndex: number; // -2 anchor/frame, -1 hub, 0..N rings
  spokeIndex: number;
}

export interface WebEdge {
  id: number;
  a: number;
  b: number;
  type: SilkStrandType;
  restLength: number;
  stiffness: number;
  damping: number;
  thickness: number;
  intact: boolean;
  tension: number; // normalized tension ~0..2.2 (1.0 = normal equilibrium, >1.35 = redistributed load)
  baselineTension: number;
  repairOrder: number; // 0..1 wave order when repairing
  repairAlpha: number; // 0 = severed/hidden, 1 = fully intact
  recoilPhase: number; // short recoil burst right after snapping
  spokeIndex: number;
}

export interface PickResult {
  edgeIndex: number;
  point: THREE.Vector3;
  t: number; // 0..1 along edge
  distance: number;
}

// Deterministic PRNG so the irregular orb web looks organically crafted every load
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pre-allocated scratch vectors for zero-GC physics step & picking
const _diff = new THREE.Vector3();
const _relVel = new THREE.Vector3();
const _windVec = new THREE.Vector3();
const _segDir = new THREE.Vector3();
const _w0 = new THREE.Vector3();
const _closestRay = new THREE.Vector3();
const _closestSeg = new THREE.Vector3();

export class SpiderWebPhysics {
  public readonly nodes: WebNode[] = [];
  public readonly edges: WebEdge[] = [];
  public readonly anchors: WebAnchorSpec[];
  public readonly hubNodeIndex: number;

  private readonly anchorBasePositions: THREE.Vector3[];
  private windTime = 0;
  private isRepairing = false;
  private repairTimer = 0;
  private readonly repairDuration = 1.35;

  // Reusable metrics object
  public readonly metrics: WebMetrics = {
    intactStrands: 0,
    totalStrands: 0,
    rupturedStrands: 0,
    peakTension: 1.0,
    avgVibration: 0,
  };

  constructor(anchors: WebAnchorSpec[]) {
    this.anchors = anchors;
    this.anchorBasePositions = anchors.map((a) => a.position.clone());
    this.hubNodeIndex = this.buildOrbWebTopology();
    this.settleInitialEquilibrium();
    this.updateMetrics();
  }

  private addNode(
    pos: THREE.Vector3,
    mass: number,
    pinned: boolean,
    anchorIndex = -1,
    ringIndex = -2,
    spokeIndex = -1
  ): number {
    const id = this.nodes.length;
    this.nodes.push({
      id,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      force: new THREE.Vector3(),
      restPos: pos.clone(),
      mass,
      pinned,
      anchorIndex,
      vibration: 0,
      ringIndex,
      spokeIndex,
    });
    return id;
  }

  private addEdge(
    a: number,
    b: number,
    type: SilkStrandType,
    preTensionFactor: number,
    spokeIndex = -1
  ): number {
    const na = this.nodes[a];
    const nb = this.nodes[b];
    const dist = na.pos.distanceTo(nb.pos);
    // Pre-tensioned rest length (slightly shorter than geometric distance so silk sits taut)
    const restLength = Math.max(0.004, dist * preTensionFactor);

    let stiffness = 90;
    let damping = 1.2;
    let thickness = 0.0014;
    let repairOrder = 0.5;

    switch (type) {
      case 'anchor':
        stiffness = 225;
        damping = 2.4;
        thickness = 0.0024;
        repairOrder = 0.08;
        break;
      case 'frame':
        stiffness = 195;
        damping = 2.1;
        thickness = 0.0021;
        repairOrder = 0.2;
        break;
      case 'radial':
        stiffness = 155;
        damping = 1.45;
        thickness = 0.00155;
        repairOrder = 0.35;
        break;
      case 'hub':
        stiffness = 120;
        damping = 1.3;
        thickness = 0.0012;
        repairOrder = 0.45;
        break;
      case 'spiral':
        // Viscid capture silk is much more extensible & compliant than structural dragline silk
        stiffness = 46;
        damping = 0.92;
        thickness = 0.00105;
        repairOrder = 0.6 + (na.ringIndex / 20) * 0.38;
        break;
    }

    const id = this.edges.length;
    this.edges.push({
      id,
      a,
      b,
      type,
      restLength,
      stiffness,
      damping,
      thickness,
      intact: true,
      tension: 1.0,
      baselineTension: Math.max(0.01, (dist - restLength) * stiffness),
      repairOrder,
      repairAlpha: 1.0,
      recoilPhase: 0,
      spokeIndex,
    });
    return id;
  }

  /**
   * Builds an irregular, asymmetric natural Araneus-inspired orb web suspended
   * between the anchor points on the two shrub branches.
   */
  private buildOrbWebTopology(): number {
    const rand = mulberry32(84729);

    // 1. Add pinned anchor nodes on the two branches
    const anchorNodeIds: number[] = [];
    for (let i = 0; i < this.anchors.length; i++) {
      anchorNodeIds.push(
        this.addNode(this.anchors[i].position, 1.0, true, i, -2, -1)
      );
    }

    // 2. Define irregular frame corner positions pulled inward from branch anchors
    // Anchors are ordered clockwise starting top-left:
    // 0: top-left, 1: top-right, 2: mid-right, 3: low-right, 4: bottom-right, 5: bottom-left, 6: mid-left
    const hubCenter = new THREE.Vector3(0.015, 0.11, 0.0);
    const frameCornerIds: number[] = [];

    // Pull each frame vertex inward from its corresponding anchor along an organic tension line
    const inwardFactors = [0.22, 0.20, 0.24, 0.25, 0.22, 0.23, 0.21];
    for (let i = 0; i < this.anchors.length; i++) {
      const aPos = this.anchors[i].position;
      const cornerPos = aPos.clone().lerp(hubCenter, inwardFactors[i]);
      // Subtle out-of-plane natural organic curvature
      cornerPos.z += (rand() - 0.5) * 0.03;
      const cid = this.addNode(cornerPos, 0.022, false, -1, -2, -1);
      frameCornerIds.push(cid);

      // Anchor dragline connecting branch bark to frame corner (with 1 midpoint for realistic sag)
      const midPos = aPos.clone().lerp(cornerPos, 0.5);
      midPos.y -= 0.008;
      const midId = this.addNode(midPos, 0.014, false, -1, -2, -1);
      this.addEdge(anchorNodeIds[i], midId, 'anchor', 0.94);
      this.addEdge(midId, cid, 'anchor', 0.94);
    }

    // 3. Create hub node (slightly above geometric center — classic gravity-asymmetric orb)
    const hubId = this.addNode(hubCenter, 0.018, false, -1, -1, -1);

    // 4. Compute 20 irregular radial spoke angles & intersect with the frame polygon
    const spokeCount = 20;
    const spokeAngles: number[] = [];
    for (let s = 0; s < spokeCount; s++) {
      const baseAngle = (s / spokeCount) * Math.PI * 2;
      const jitter = (rand() - 0.5) * 0.085;
      spokeAngles.push(baseAngle + jitter);
    }
    spokeAngles.sort((a, b) => a - b);

    // Build frame polygon in XY around hubCenter for ray-polygon intersection
    const cornerPts = frameCornerIds.map((id) => this.nodes[id].pos);

    // Store frame subdivisions per polygon side so radials attach directly to frame nodes!
    interface FrameInsert {
      sideIdx: number;
      t: number;
      spokeIdx: number;
      pos: THREE.Vector3;
    }
    const frameInserts: FrameInsert[] = [];
    const spokeOuterPos: THREE.Vector3[] = new Array(spokeCount);
    const spokeOuterNodeIds: number[] = new Array(spokeCount);

    for (let s = 0; s < spokeCount; s++) {
      const ang = spokeAngles[s];
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);

      let bestDist = Infinity;
      let bestSide = 0;
      let bestT = 0.5;
      let bestPt = new THREE.Vector3();

      for (let c = 0; c < cornerPts.length; c++) {
        const p1 = cornerPts[c];
        const p2 = cornerPts[(c + 1) % cornerPts.length];

        // 2D ray (hub + r * dir) vs segment (p1 + t * (p2 - p1))
        const sx = p2.x - p1.x;
        const sy = p2.y - p1.y;
        const denom = dx * sy - dy * sx;
        if (Math.abs(denom) < 1e-6) continue;

        const qx = p1.x - hubCenter.x;
        const qy = p1.y - hubCenter.y;
        const r = (qx * sy - qy * sx) / denom;
        const t = (qx * dy - qy * dx) / denom;

        if (r > 0.05 && t >= -0.001 && t <= 1.001 && r < bestDist) {
          bestDist = r;
          bestSide = c;
          bestT = THREE.MathUtils.clamp(t, 0.04, 0.96);
          bestPt.set(
            p1.x + sx * bestT,
            p1.y + sy * bestT,
            THREE.MathUtils.lerp(p1.z, p2.z, bestT)
          );
        }
      }

      spokeOuterPos[s] = bestPt;
      const nid = this.addNode(bestPt, 0.015, false, -1, 99, s);
      spokeOuterNodeIds[s] = nid;
      frameInserts.push({ sideIdx: bestSide, t: bestT, spokeIdx: s, pos: bestPt });
    }

    // Stitch the frame polygon edges connecting corners & radial attachment nodes in order
    for (let c = 0; c < frameCornerIds.length; c++) {
      const startCorner = frameCornerIds[c];
      const endCorner = frameCornerIds[(c + 1) % frameCornerIds.length];
      const sideHits = frameInserts
        .filter((h) => h.sideIdx === c)
        .sort((a, b) => a.t - b.t);

      let prevId = startCorner;
      for (const hit of sideHits) {
        const nextId = spokeOuterNodeIds[hit.spokeIdx];
        if (nextId !== prevId) {
          this.addEdge(prevId, nextId, 'frame', 0.93);
          prevId = nextId;
        }
      }
      if (prevId !== endCorner) {
        this.addEdge(prevId, endCorner, 'frame', 0.93);
      }
    }

    // 5. Build concentric rings along each radial:
    // Rings 0..2: tight hub mesh (dry silk)
    // Free zone gap
    // Rings 3..15: viscid capture spiral (13 turns, asymmetric lower expansion)
    const hubRingFractions = [0.055, 0.10, 0.148];
    const captureTurns = 13;
    const totalRings = hubRingFractions.length + captureTurns;

    // Matrix [ring][spoke] -> nodeId
    const gridNodes: number[][] = Array.from({ length: totalRings }, () =>
      new Array(spokeCount).fill(-1)
    );

    for (let s = 0; s < spokeCount; s++) {
      const outer = spokeOuterPos[s];
      const ang = spokeAngles[s];
      // Lower sectors (sin(ang) < 0) expand slightly more for natural asymmetric orb spacing
      const lowerBias = Math.max(0, -Math.sin(ang)) * 0.04;
      const spokeJitter = (rand() - 0.5) * 0.014;

      let prevNodeId = hubId;

      for (let r = 0; r < totalRings; r++) {
        let frac: number;
        if (r < hubRingFractions.length) {
          frac = hubRingFractions[r] + (rand() - 0.5) * 0.004;
        } else {
          const ci = r - hubRingFractions.length; // 0 .. captureTurns - 1
          const ct = ci / (captureTurns - 1);
          // True spiral progression: gently advances fraction as spoke angle wraps around
          const spiralAdvance = (s / spokeCount) * (0.64 / captureTurns);
          // Start after free zone (~0.23) out to ~0.91 of radial length
          const nonLinearSpacing = Math.pow(ct, 1.07);
          frac =
            0.225 +
            nonLinearSpacing * (0.665 + lowerBias) +
            spiralAdvance +
            spokeJitter * (0.4 + ct * 0.6);
        }

        frac = THREE.MathUtils.clamp(frac, 0.04, 0.93);

        const p = hubCenter.clone().lerp(outer, frac);
        // Subtle 3D organic ripple across the web plane
        p.z += Math.sin(ang * 2 + frac * 4.5) * 0.008;

        const mass = r < hubRingFractions.length ? 0.007 : 0.0062;
        const nid = this.addNode(p, mass, false, -1, r, s);
        gridNodes[r][s] = nid;

        // Radial structural spoke edge
        this.addEdge(prevNodeId, nid, 'radial', 0.955, s);
        prevNodeId = nid;
      }

      // Final outer radial segment connecting last spiral node to frame node
      this.addEdge(prevNodeId, spokeOuterNodeIds[s], 'radial', 0.945, s);
    }

    // 6. Connect Hub Spiral (dry inner stabilizing silk)
    for (let r = 0; r < hubRingFractions.length; r++) {
      for (let s = 0; s < spokeCount; s++) {
        const nextS = (s + 1) % spokeCount;
        const nextR = nextS === 0 && r + 1 < hubRingFractions.length ? r + 1 : r;
        this.addEdge(gridNodes[r][s], gridNodes[nextR][nextS], 'hub', 0.96, s);
      }
    }

    // 7. Connect Continuous Viscid Capture Spiral (leaving 2 small organic natural skips on outermost turn)
    for (let r = hubRingFractions.length; r < totalRings; r++) {
      for (let s = 0; s < spokeCount; s++) {
        const isLastRing = r === totalRings - 1;
        const nextS = (s + 1) % spokeCount;
        // Authentic slight imperfection on outer turn (partial pendulum turn at bottom/sides)
        if (isLastRing && (s === 4 || s === 5 || s === 14)) {
          continue;
        }
        const nextR = nextS === 0 && r + 1 < totalRings ? r + 1 : r;
        if (nextS === 0 && isLastRing) continue;

        this.addEdge(
          gridNodes[r][s],
          gridNodes[nextR][nextS],
          'spiral',
          0.975,
          s
        );
      }
    }

    return hubId;
  }

  private settleInitialEquilibrium(): void {
    // Run 90 calm relaxation steps so catenary frame tension & hub offset sit physically balanced
    for (let i = 0; i < 90; i++) {
      this.stepInternal(1 / 120, 0, true);
    }
    // Capture resting baseline tension & clean velocities
    for (const n of this.nodes) {
      n.vel.set(0, 0, 0);
      n.restPos.copy(n.pos);
      n.vibration = 0;
    }
    for (const e of this.edges) {
      const dist = this.nodes[e.a].pos.distanceTo(this.nodes[e.b].pos);
      const stretch = Math.max(0.0005, dist - e.restLength);
      e.baselineTension = stretch * e.stiffness;
      e.tension = 1.0;
    }
  }

  /**
   * Synchronizes pinned anchor positions with swaying branch tips so wind flexes both branches & web together.
   */
  public syncAnchorsWithBranches(
    leftSwayOffset: THREE.Vector3,
    rightSwayOffset: THREE.Vector3
  ): void {
    for (let i = 0; i < this.anchors.length; i++) {
      const anchor = this.anchors[i];
      const base = this.anchorBasePositions[i];
      const sway = anchor.branchSide === 'left' ? leftSwayOffset : rightSwayOffset;
      const node = this.nodes[i];
      node.pos.set(
        base.x + sway.x * anchor.swayWeight,
        base.y + sway.y * anchor.swayWeight,
        base.z + sway.z * anchor.swayWeight
      );
    }
  }

  /**
   * Advances spring-mass simulation with fixed substeps for unconditional stability.
   */
  public step(dt: number, windStrength: number, reducedMotion: boolean): void {
    const safeDt = Math.min(Math.max(dt, 1 / 120), 0.04);
    const effectiveWind = reducedMotion ? windStrength * 0.25 : windStrength;

    // Progressive animated repair
    if (this.isRepairing) {
      this.repairTimer += safeDt;
      const progress = Math.min(1, this.repairTimer / this.repairDuration);
      let anyRemaining = false;

      for (const e of this.edges) {
        if (!e.intact) {
          if (progress >= e.repairOrder * 0.8) {
            e.intact = true;
            e.repairAlpha = 0.05;
            e.recoilPhase = 0;
          } else {
            anyRemaining = true;
          }
        }
        if (e.intact && e.repairAlpha < 1.0) {
          e.repairAlpha = Math.min(1.0, e.repairAlpha + safeDt * 3.8);
          if (e.repairAlpha < 1.0) anyRemaining = true;
        }
      }

      if (!anyRemaining && progress >= 1) {
        this.isRepairing = false;
      }
    }

    const subSteps = 3;
    const subDt = safeDt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      this.stepInternal(subDt, effectiveWind, false);
    }

    this.updateMetrics();
  }

  private stepInternal(dt: number, windStrength: number, settling: boolean): void {
    this.windTime += dt;

    // 1. Reset forces & apply subtle gravity + organic turbulent dawn breeze
    const gravity = -0.022;
    const t = this.windTime;
    const gust =
      0.62 +
      0.24 * Math.sin(t * 0.95) +
      0.14 * Math.sin(t * 2.35 + 1.1) +
      0.08 * Math.cos(t * 4.1);

    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (n.pinned) continue;

      n.force.set(0, gravity * n.mass, 0);

      if (!settling && windStrength > 0.001) {
        // Spatially varying breeze billow across the orb plane
        const spatialWave =
          Math.sin(n.pos.x * 2.8 + t * 1.9) * 0.35 +
          Math.cos(n.pos.y * 3.1 - t * 1.45) * 0.25 +
          0.65;
        const windAmp = windStrength * gust * spatialWave;

        // Primary breeze gently pushes the orb forward (+Z) and slightly right (+X)
        _windVec.set(
          windAmp * 0.016,
          Math.sin(t * 1.7 + n.pos.x * 3.0) * windAmp * 0.007,
          windAmp * 0.056
        );
        n.force.add(_windVec);
      }
    }

    // 2. Accumulate spring tension & axial damping along intact silk strands
    for (let i = 0; i < this.edges.length; i++) {
      const e = this.edges[i];
      if (!e.intact) {
        e.tension *= 0.85;
        if (e.recoilPhase > 0) {
          e.recoilPhase = Math.max(0, e.recoilPhase - dt * 2.6);
        }
        continue;
      }

      const na = this.nodes[e.a];
      const nb = this.nodes[e.b];

      _diff.subVectors(nb.pos, na.pos);
      const dist = _diff.length();
      if (dist < 1e-6) continue;

      const invDist = 1 / dist;
      _diff.multiplyScalar(invDist); // unit direction a -> b

      // Silk only pulls in tension (zero compression resistance — true cable physics!)
      const stretch = dist - e.restLength;
      let springMag = 0;
      if (stretch > 0) {
        // Progressive stiffening as strain increases (simplified silk nonlinear elasticity)
        const strain = stretch / e.restLength;
        const nonlinear = 1 + Math.min(2.2, strain * 2.8);
        springMag = stretch * e.stiffness * nonlinear * e.repairAlpha;
      }

      // Axial damping
      _relVel.subVectors(nb.vel, na.vel);
      const relAlong = _relVel.dot(_diff);
      const dampMag = relAlong * e.damping * 0.32;

      const totalMag = springMag + dampMag;
      const fx = _diff.x * totalMag;
      const fy = _diff.y * totalMag;
      const fz = _diff.z * totalMag;

      if (!na.pinned) {
        na.force.x += fx;
        na.force.y += fy;
        na.force.z += fz;
      }
      if (!nb.pinned) {
        nb.force.x -= fx;
        nb.force.y -= fy;
        nb.force.z -= fz;
      }

      // Smoothed normalized tension metric for visualization & acoustic pitch
      if (!settling) {
        const rawRatio = springMag / Math.max(0.015, e.baselineTension);
        const clamped = Math.min(2.4, Math.max(0, rawRatio));
        e.tension += (clamped - e.tension) * Math.min(1, dt * 14);
      }
    }

    // 3. Symplectic Euler integration with gentle aerodynamic air drag
    const airDrag = settling ? 0.84 : Math.exp(-dt * 2.15);
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (n.pinned) continue;

      const invM = 1 / n.mass;
      n.vel.x = (n.vel.x + n.force.x * invM * dt) * airDrag;
      n.vel.y = (n.vel.y + n.force.y * invM * dt) * airDrag;
      n.vel.z = (n.vel.z + n.force.z * invM * dt) * airDrag;

      // Clamp velocity against extreme numerical spikes
      const speedSq = n.vel.lengthSq();
      if (speedSq > 22) {
        n.vel.multiplyScalar(Math.sqrt(22 / speedSq));
      }

      n.pos.x += n.vel.x * dt;
      n.pos.y += n.vel.y * dt;
      n.pos.z += n.vel.z * dt;

      if (!settling) {
        const speed = Math.sqrt(speedSq);
        const instantEnergy = Math.min(1, speed * 1.45);
        n.vibration = Math.max(n.vibration * Math.exp(-dt * 3.2), instantEnergy);
      }
    }
  }

  /**
   * Finds the closest intact silk strand to a 3D pointer ray.
   */
  public pickClosestEdge(ray: THREE.Ray, maxDistance = 0.085): PickResult | null {
    let bestIndex = -1;
    let bestDist = maxDistance;
    let bestT = 0.5;
    const bestPoint = new THREE.Vector3();

    for (let i = 0; i < this.edges.length; i++) {
      const e = this.edges[i];
      if (!e.intact) continue;

      const p1 = this.nodes[e.a].pos;
      const p2 = this.nodes[e.b].pos;

      // Closest point between ray (origin + u*dir) and segment (p1 + t*(p2-p1))
      _segDir.subVectors(p2, p1);
      const segLenSq = _segDir.lengthSq();
      if (segLenSq < 1e-8) continue;

      _w0.subVectors(ray.origin, p1);
      const a = 1.0; // ray.direction is normalized
      const b = ray.direction.dot(_segDir);
      const c = segLenSq;
      const d = ray.direction.dot(_w0);
      const f = _segDir.dot(_w0);
      const denom = a * c - b * b;

      let u: number;
      let t: number;

      if (denom < 1e-6) {
        u = 0;
        t = THREE.MathUtils.clamp(f / c, 0, 1);
      } else {
        u = Math.max(0, (b * f - c * d) / denom);
        t = THREE.MathUtils.clamp((a * f - b * d) / denom, 0, 1);
        // Recompute u for clamped t
        _closestSeg.copy(p1).addScaledVector(_segDir, t);
        u = Math.max(0, _closestSeg.clone().sub(ray.origin).dot(ray.direction));
      }

      _closestRay.copy(ray.origin).addScaledVector(ray.direction, u);
      _closestSeg.copy(p1).addScaledVector(_segDir, t);
      const dist = _closestRay.distanceTo(_closestSeg);

      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = i;
        bestT = t;
        bestPoint.copy(_closestSeg);
      }
    }

    if (bestIndex === -1) return null;
    return {
      edgeIndex: bestIndex,
      point: bestPoint,
      t: bestT,
      distance: bestDist,
    };
  }

  /**
   * Applies a tactile physical pluck impulse to an edge, creating damped wave propagation through the web.
   */
  public pluckEdge(
    edgeIndex: number,
    impulseDirection: THREE.Vector3,
    strength = 1.25
  ): { tension: number; length: number; type: SilkStrandType } | null {
    const e = this.edges[edgeIndex];
    if (!e || !e.intact) return null;

    const na = this.nodes[e.a];
    const nb = this.nodes[e.b];

    // Push primarily transverse to the web plane so wave propagation reads clearly
    const dir = impulseDirection.clone();
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
    dir.normalize();

    const impA = strength * 1.15;
    const impB = strength * 1.15;

    if (!na.pinned) {
      na.vel.addScaledVector(dir, impA);
      na.vibration = 1.0;
    }
    if (!nb.pinned) {
      nb.vel.addScaledVector(dir, impB);
      nb.vibration = 1.0;
    }

    // Gentle local coupling to immediate 1-hop neighbors for smooth organic wave launch
    for (let i = 0; i < this.edges.length; i++) {
      const other = this.edges[i];
      if (!other.intact || i === edgeIndex) continue;
      if (other.a === e.a || other.a === e.b) {
        const neighbor = this.nodes[other.b];
        if (!neighbor.pinned) {
          neighbor.vel.addScaledVector(dir, strength * 0.42);
          neighbor.vibration = Math.max(neighbor.vibration, 0.7);
        }
      } else if (other.b === e.a || other.b === e.b) {
        const neighbor = this.nodes[other.a];
        if (!neighbor.pinned) {
          neighbor.vel.addScaledVector(dir, strength * 0.42);
          neighbor.vibration = Math.max(neighbor.vibration, 0.7);
        }
      }
    }

    return {
      tension: e.tension,
      length: e.restLength,
      type: e.type,
    };
  }

  /**
   * Triggers a clean mechanical pulse on a mid-radial strand (accessible for buttons/keyboard).
   */
  public triggerVibrationPulse(): { tension: number; length: number; type: SilkStrandType } | null {
    const candidates = this.edges.filter(
      (e) => e.intact && (e.type === 'radial' || e.type === 'spiral')
    );
    if (candidates.length === 0) return null;

    // Pick a visually prominent upper-right or mid-left radial/spiral
    const idx = Math.floor(
      ((Math.sin(this.windTime * 7.13) * 0.5 + 0.5) * 0.7 + 0.15) * candidates.length
    );
    const chosen = candidates[Math.min(candidates.length - 1, idx)];
    const dir = new THREE.Vector3(0.18, -0.14, 1.0).normalize();
    return this.pluckEdge(chosen.id, dir, 1.55);
  }

  /**
   * Severs a silk strand and imparts realistic elastic recoil to its detached ends,
   * triggering tension redistribution across neighboring intact radials and frame lines.
   */
  public ruptureEdge(edgeIndex: number): boolean {
    const e = this.edges[edgeIndex];
    if (!e || !e.intact) return false;

    const na = this.nodes[e.a];
    const nb = this.nodes[e.b];
    const dir = nb.pos.clone().sub(na.pos).normalize();

    e.intact = false;
    e.repairAlpha = 0;
    e.recoilPhase = 1.0;

    // Elastic snap-back recoil on freed endpoints
    const recoilForce = e.type === 'radial' || e.type === 'frame' || e.type === 'anchor' ? 1.6 : 0.85;
    if (!na.pinned) {
      na.vel.addScaledVector(dir, -recoilForce);
      na.vel.z += 0.35;
      na.vibration = 1.0;
    }
    if (!nb.pinned) {
      nb.vel.addScaledVector(dir, recoilForce);
      nb.vel.z += 0.35;
      nb.vibration = 1.0;
    }

    this.updateMetrics();
    return true;
  }

  /**
   * Snaps a prominent load-bearing radial strand (used by the accessible "Simular ruptura" action)
   * so the user immediately witnesses structural load redistribution.
   */
  public triggerRepresentativeRupture(): boolean {
    // Prefer an intact mid-outer radial strand where load redistribution is dramatic & educational
    const radialCandidates = this.edges.filter((e) => {
      if (!e.intact || e.type !== 'radial') return false;
      const ring = this.nodes[e.b].ringIndex;
      return ring >= 5 && ring <= 12;
    });
    if (radialCandidates.length > 0) {
      const target = radialCandidates[Math.floor(radialCandidates.length * 0.35)];
      // Sever the radial segment and its immediate next segment along the same spoke for unmistakable sag
      const spoke = target.spokeIndex;
      const ring = this.nodes[target.b].ringIndex;
      this.ruptureEdge(target.id);
      const adjacent = this.edges.find(
        (e) =>
          e.intact &&
          e.type === 'radial' &&
          e.spokeIndex === spoke &&
          this.nodes[e.b].ringIndex === ring + 1
      );
      if (adjacent) this.ruptureEdge(adjacent.id);
      return true;
    }
    const anyIntact = this.edges.find((e) => e.intact);
    if (anyIntact) return this.ruptureEdge(anyIntact.id);
    return false;
  }

  /**
   * Smoothly re-weaves all broken strands back into the orb architecture.
   */
  public startRepair(): boolean {
    const hasBroken = this.edges.some((e) => !e.intact);
    if (!hasBroken) return false;
    this.isRepairing = true;
    this.repairTimer = 0;
    return true;
  }

  /**
   * Immediately restores the web to its original calm dawn state.
   */
  public reset(): void {
    this.isRepairing = false;
    this.repairTimer = 0;
    for (const n of this.nodes) {
      n.pos.copy(n.restPos);
      n.vel.set(0, 0, 0);
      n.force.set(0, 0, 0);
      n.vibration = 0;
    }
    for (const e of this.edges) {
      e.intact = true;
      e.repairAlpha = 1.0;
      e.recoilPhase = 0;
      e.tension = 1.0;
    }
    this.updateMetrics();
  }

  private updateMetrics(): void {
    let intact = 0;
    let peakTension = 0;
    let vibSum = 0;

    for (let i = 0; i < this.edges.length; i++) {
      const e = this.edges[i];
      if (e.intact) {
        intact++;
        if (e.tension > peakTension) peakTension = e.tension;
      }
    }
    for (let i = 0; i < this.nodes.length; i++) {
      vibSum += this.nodes[i].vibration;
    }

    this.metrics.totalStrands = this.edges.length;
    this.metrics.intactStrands = intact;
    this.metrics.rupturedStrands = this.edges.length - intact;
    this.metrics.peakTension = peakTension;
    this.metrics.avgVibration = Math.min(1, vibSum / Math.max(1, this.nodes.length) * 3.5);
  }
}
