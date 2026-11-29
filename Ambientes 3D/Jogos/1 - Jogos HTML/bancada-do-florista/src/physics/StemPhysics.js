import * as THREE from 'three';
import { WORKBENCH_Y } from '../world/FloristWorld.js';

// Simulação física de hastes flexíveis via XPBD / Verlet com restrições de distância,
// rigidez por espécie, massa da flor, ponto de amarração, colisões com bancada e vasos.
export class StemPhysics {
  constructor() {
    this.gravity = -9.8;
    this.damping = 0.88;
    this.airBreeze = 0;
    this.tiePoint = new THREE.Vector3(0, WORKBENCH_Y + 0.16, 0.22);
    this.tieRadius = 0.085;
    this.containerCollider = null; // { center: Vector3, radius: number, height: number, bottomY: number }
    this._impulse = 0;
    this._stepCount = 0;
  }

  setContainerCollider(collider) {
    this.containerCollider = collider;
  }

  setTieRadius(radius) {
    this.tieRadius = Math.max(0.028, Math.min(0.18, radius));
  }

  triggerSway(strength = 0.04) {
    this._impulse = Math.max(this._impulse, strength);
  }

  step(entities, dt, time = 0, reducedMotion = false) {
    if (!entities.length) return;
    const clampedDt = Math.min(0.033, Math.max(0.004, dt));
    const dt2 = clampedDt * clampedDt;

    if (this._impulse > 0.0005) {
      this._impulse *= Math.pow(0.15, clampedDt);
    } else {
      this._impulse = 0;
    }

    const breeze = reducedMotion ? 0 : Math.sin(time * 1.4) * 0.012 + this._impulse;

    for (let eIdx = 0; eIdx < entities.length; eIdx++) {
      const ent = entities[eIdx];
      const nodes = ent.nodes;
      const prevs = ent.prevNodes;
      const n = nodes.length;
      if (n < 2) continue;

      const segLen = ent.stemLength / (n - 1);
      const stiff = ent.def.stiffness * (0.7 + 0.3 * ent.hydration);
      const headMass = ent.def.headMass;
      const anchor = new THREE.Vector3(...ent.position);
      const restDir = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...ent.rotation)).normalize();

      // 1. Integração Verlet com gravidade e brisa suave
      for (let i = 1; i < n; i++) {
        const cur = nodes[i];
        const prev = prevs[i];
        const vx = (cur.x - prev.x) * this.damping;
        const vy = (cur.y - prev.y) * this.damping;
        const vz = (cur.z - prev.z) * this.damping;
        prev.copy(cur);

        const tipWeight = i === n - 1 ? 1 + headMass * 3.5 : 1.0;
        const fx = breeze * (i / n) * (1.15 - stiff * 0.6) * Math.cos(eIdx * 1.7 + time);
        const fy = this.gravity * 0.14 * tipWeight * (1.05 - stiff * 0.88);
        const fz = breeze * (i / n) * (1.15 - stiff * 0.6) * Math.sin(eIdx * 1.3 + time);

        cur.x += vx + fx * dt2;
        cur.y += vy + fy * dt2;
        cur.z += vz + fz * dt2;

        // Retorno elástico em direção à postura alvo da haste
        const targetPos = anchor.clone().addScaledVector(restDir, i * segLen);
        const bendOffset = Math.sin((i / (n - 1)) * Math.PI) * ent.curvature * 0.10;
        targetPos.x += bendOffset * Math.cos(ent.rotation[1]);
        targetPos.z += bendOffset * Math.sin(ent.rotation[1]);
        cur.lerp(targetPos, Math.min(0.45, stiff * 0.35));
      }

      // 2. Restrições de distância, ponto de amarração e colisões (3 iterações XPBD)
      for (let iter = 0; iter < 3; iter++) {
        nodes[0].copy(anchor);
        for (let i = 0; i < n - 1; i++) {
          const a = nodes[i];
          const b = nodes[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dy, dz) || 0.0001;
          const diff = (dist - segLen) / dist;
          if (i === 0) {
            b.x -= dx * diff;
            b.y -= dy * diff;
            b.z -= dz * diff;
          } else {
            a.x += dx * diff * 0.5;
            a.y += dy * diff * 0.5;
            a.z += dz * diff * 0.5;
            b.x -= dx * diff * 0.5;
            b.y -= dy * diff * 0.5;
            b.z -= dz * diff * 0.5;
          }
        }

        // Restrição no aro de amarração / gargalo
        const tieIdx = Math.min(n - 2, Math.max(1, Math.floor(n * 0.34)));
        const tieNode = nodes[tieIdx];
        const tdx = tieNode.x - this.tiePoint.x;
        const tdz = tieNode.z - this.tiePoint.z;
        const tDist = Math.hypot(tdx, tdz);
        if (tDist > this.tieRadius && tDist > 0.0001) {
          const pull = (tDist - this.tieRadius) / tDist;
          tieNode.x -= tdx * pull * 0.65;
          tieNode.z -= tdz * pull * 0.65;
        }

        // Colisões com a bancada e paredes do vaso
        for (let i = 0; i < n; i++) {
          const p = nodes[i];
          if (p.y < WORKBENCH_Y + 0.015) p.y = WORKBENCH_Y + 0.015;
          if (this.containerCollider && p.y < this.containerCollider.bottomY + this.containerCollider.height) {
            const c = this.containerCollider.center;
            const rMax = this.containerCollider.radius - 0.012;
            const cx = p.x - c.x;
            const cz = p.z - c.z;
            const cd = Math.hypot(cx, cz);
            if (cd > rMax && cd > 0.0001) {
              p.x = c.x + (cx / cd) * rMax;
              p.z = c.z + (cz / cd) * rMax;
            }
            if (p.y < this.containerCollider.bottomY + 0.015) {
              p.y = this.containerCollider.bottomY + 0.015;
            }
          }
        }
      }

      // Atualiza malha da haste em taxa controlada para performance mobile
      if (this._stepCount % 2 === 0 || this._impulse > 0.01) {
        ent.rebuildStemMesh();
      } else {
        ent.syncMeshesFromNodes();
      }
    }
    this._stepCount++;
  }
}
