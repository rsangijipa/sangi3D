import * as THREE from 'three';
import { WORKBENCH_Y } from '../world/FloristWorld.js';

export const TOOLS = [
  { id: 'select', nome: 'Selecionar / Mover', desc: 'Seleciona, arrasta e ajusta hastes individuais.' },
  { id: 'scissors', nome: 'Tesoura articulada', desc: 'Corta a haste no ponto escolhido com lâminas articuladas.' },
  { id: 'pruner', nome: 'Tesoura de poda', desc: 'Corta hastes grossas e galhos em ângulo de 45°.' },
  { id: 'pliers', nome: 'Alicate floral', desc: 'Modela curvatura da haste e ajusta suportes.' },
  { id: 'knife', nome: 'Estilete', desc: 'Corte chanfrado de precisão para melhor absorção.' },
  { id: 'ruler', nome: 'Régua milimetrada', desc: 'Mede e nivela o comprimento das hastes.' },
  { id: 'tape', nome: 'Fita métrica', desc: 'Mede a altura e o diâmetro total do arranjo.' },
  { id: 'spray', nome: 'Borrifador', desc: 'Borrife névoa de água para hidratar pétalas.' },
  { id: 'watering_can', nome: 'Regador', desc: 'Adiciona água fresca ao recipiente selecionado.' },
  { id: 'tweezers', nome: 'Pinça de precisão', desc: 'Ajuste fino de flores delicadas e pétalas.' },
  { id: 'leaf_stripper', nome: 'Removedor de folhas', desc: 'Remove folhas inferiores da haste antes da água.' },
  { id: 'thorn_remover', nome: 'Removedor de espinhos', desc: 'Limpa espinhos das hastes de rosas.' },
  { id: 'cloth', nome: 'Pano de limpeza', desc: 'Limpa resíduos e gotas da bancada.' },
];

// Sistema de ferramentas funcionais com tesoura mecânica articulada e segmentos cortados com queda física.
export class ToolSystem {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.activeTool = 'select';
    this.cutFraction = 0.20;
    this.fallingSegments = [];
    this.mistParticles = [];

    this.scissorsGroup = this._buildArticulatedScissors();
    this.scissorsGroup.position.set(0.75, WORKBENCH_Y + 0.015, 0.38);
    this.scissorsGroup.rotation.y = -0.35;
    this.scene.add(this.scissorsGroup);

    this._cutAnimTime = 0;
    this._cutting = false;
  }

  _buildArticulatedScissors() {
    const g = new THREE.Group();
    g.name = 'ArticulatedScissors';
    const steelMat = new THREE.MeshStandardMaterial({ color: '#c4cbcc', metalness: 0.9, roughness: 0.22 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#c9a653', metalness: 0.85, roughness: 0.28 });
    const handleMat = new THREE.MeshStandardMaterial({ color: '#355244', roughness: 0.55 });

    // Duas lâminas independentes com pivô central
    this.bladeA = new THREE.Group();
    this.bladeB = new THREE.Group();

    const bladeGeo = new THREE.BoxGeometry(0.11, 0.004, 0.014);
    const bA = new THREE.Mesh(bladeGeo, steelMat);
    bA.position.set(0.052, 0.002, 0);
    const hA = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 8, 16), handleMat);
    hA.rotation.x = Math.PI / 2;
    hA.position.set(-0.048, 0.002, 0.014);
    this.bladeA.add(bA, hA);

    const bB = new THREE.Mesh(bladeGeo, steelMat);
    bB.position.set(0.052, -0.002, 0);
    const hB = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 8, 16), handleMat);
    hB.rotation.x = Math.PI / 2;
    hB.position.set(-0.048, -0.002, -0.014);
    this.bladeB.add(bB, hB);

    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.012, 10), brassMat);
    g.add(this.bladeA, this.bladeB, pivot);
    return g;
  }

  setTool(toolId) {
    this.activeTool = toolId;
  }

  // Executa corte localizado em uma haste e gera segmento que cai na bancada
  cutEntity(entity, fraction = this.cutFraction) {
    if (!entity) return 0;
    const cutPoint = entity.nodes[0].clone();
    const removedLen = entity.trimAt(fraction);

    // Move e anima a tesoura articulada até o ponto de corte
    this.scissorsGroup.position.copy(cutPoint).add(new THREE.Vector3(0.05, 0.04, 0.04));
    this._cutting = true;
    this._cutAnimTime = 0;

    // Cria segmento cortado que cai sobre a bancada
    const segGeo = new THREE.CylinderGeometry(entity.def.stemRadius, entity.def.stemRadius * 0.9, removedLen, 6);
    const segMat = new THREE.MeshStandardMaterial({ color: '#3f6639', roughness: 0.7 });
    const seg = new THREE.Mesh(segGeo, segMat);
    seg.position.copy(cutPoint);
    seg.castShadow = true;
    this.scene.add(seg);
    this.fallingSegments.push({
      mesh: seg,
      vy: -0.2,
      vx: (Math.random() - 0.5) * 0.25,
      vz: (Math.random() - 0.5) * 0.25,
      settled: false,
    });

    // Mantém no máximo 18 resíduos na bancada
    if (this.fallingSegments.length > 18) {
      const old = this.fallingSegments.shift();
      old.mesh.geometry.dispose();
      old.mesh.material.dispose();
      this.scene.remove(old.mesh);
    }

    this.audio?.play('trim');
    return removedLen;
  }

  clearWorkbenchDebris() {
    while (this.fallingSegments.length) {
      const old = this.fallingSegments.pop();
      old.mesh.geometry.dispose();
      old.mesh.material.dispose();
      this.scene.remove(old.mesh);
    }
    this.audio?.play('leaf');
  }

  spawnMist(center) {
    const geo = new THREE.BufferGeometry();
    const count = 24;
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = center.x + (Math.random() - 0.5) * 0.16;
      pos[i * 3 + 1] = center.y + 0.35 + Math.random() * 0.12;
      pos[i * 3 + 2] = center.z + (Math.random() - 0.5) * 0.16;
      vel.push([(Math.random() - 0.5) * 0.2, -0.08 - Math.random() * 0.1, (Math.random() - 0.5) * 0.2]);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: '#dff4f7', size: 0.015, transparent: true, opacity: 0.75 });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.mistParticles.push({ pts, vel, life: 0.8 });
    this.audio?.play('spray');
  }

  measureArrangement(entities) {
    if (!entities.length) return { heightCm: 0, spreadCm: 0, avgStemCm: 0 };
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = 0, sumLen = 0;
    for (const e of entities) {
      sumLen += e.stemLength;
      const top = e.nodes[e.nodes.length - 1];
      if (top) {
        minX = Math.min(minX, top.x);
        maxX = Math.max(maxX, top.x);
        minZ = Math.min(minZ, top.z);
        maxZ = Math.max(maxZ, top.z);
        maxY = Math.max(maxY, top.y - WORKBENCH_Y);
      }
    }
    return {
      heightCm: Math.round(maxY * 100),
      spreadCm: Math.round(Math.max(maxX - minX, maxZ - minZ) * 100),
      avgStemCm: Math.round((sumLen / entities.length) * 100),
    };
  }

  update(dt) {
    // Animação das lâminas da tesoura articulada
    if (this._cutting) {
      this._cutAnimTime += dt;
      const t = this._cutAnimTime / 0.35;
      if (t >= 1) {
        this._cutting = false;
        this.bladeA.rotation.y = 0.22;
        this.bladeB.rotation.y = -0.22;
        this.scissorsGroup.position.lerp(new THREE.Vector3(0.75, WORKBENCH_Y + 0.015, 0.38), 0.35);
      } else {
        const ang = Math.abs(Math.sin(t * Math.PI)) * 0.36;
        this.bladeA.rotation.y = 0.36 - ang;
        this.bladeB.rotation.y = -0.36 + ang;
      }
    }

    // Queda física dos segmentos de haste cortados
    for (const seg of this.fallingSegments) {
      if (seg.settled) continue;
      seg.vy -= 9.8 * dt;
      seg.mesh.position.x += seg.vx * dt;
      seg.mesh.position.y += seg.vy * dt;
      seg.mesh.position.z += seg.vz * dt;
      seg.mesh.rotation.z += dt * 4;
      if (seg.mesh.position.y <= WORKBENCH_Y + 0.012) {
        seg.mesh.position.y = WORKBENCH_Y + 0.012;
        seg.mesh.rotation.z = Math.PI / 2;
        seg.settled = true;
      }
    }

    // Névoa do borrifador
    for (let i = this.mistParticles.length - 1; i >= 0; i--) {
      const m = this.mistParticles[i];
      m.life -= dt;
      if (m.life <= 0) {
        m.pts.geometry.dispose();
        m.pts.material.dispose();
        this.scene.remove(m.pts);
        this.mistParticles.splice(i, 1);
        continue;
      }
      const pos = m.pts.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        pos.setXYZ(
          k,
          pos.getX(k) + m.vel[k][0] * dt,
          pos.getY(k) + m.vel[k][1] * dt,
          pos.getZ(k) + m.vel[k][2] * dt
        );
      }
      pos.needsUpdate = true;
      m.pts.material.opacity = Math.max(0, m.life);
    }
  }
}
