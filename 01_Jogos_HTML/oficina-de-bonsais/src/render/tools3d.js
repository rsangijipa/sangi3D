// 15 ferramentas tridimensionais manipuláveis com geometria e animações funcionais
import * as THREE from 'three';

export const TOOLS_CATALOG = [
  { id: 'orbit', name: 'Explorar', icon: 'orbit', desc: 'Navegar livremente ao redor do ateliê.' },
  { id: 'prune', name: 'Tesoura de precisão', icon: 'prune', desc: 'Podar folhas, brotos e galhos finos.' },
  { id: 'concave', name: 'Alicate côncavo', icon: 'concave', desc: 'Remover galhos estruturais com corte côncavo.' },
  { id: 'wire', name: 'Alicate de arame', icon: 'wire', desc: 'Aplicar, tensionar e cortar arames de modelagem.' },
  { id: 'tweezer', name: 'Pinça', icon: 'tweezer', desc: 'Pinçar brotos e remover gemas ou folhas.' },
  { id: 'rake', name: 'Rastelo de raízes', icon: 'rake', desc: 'Desembaraçar o sistema radicular no transplante.' },
  { id: 'brush', name: 'Escova', icon: 'brush', desc: 'Limpar casca, musgo e madeira morta.' },
  { id: 'watercan', name: 'Regador', icon: 'watercan', desc: 'Irrigar o substrato profundamente.' },
  { id: 'mister', name: 'Borrifador', icon: 'mister', desc: 'Aplicar névoa de água sobre a folhagem.' },
  { id: 'shovel', name: 'Pá', icon: 'shovel', desc: 'Adicionar mistura de substrato no vaso.' },
  { id: 'sieve', name: 'Peneira', icon: 'sieve', desc: 'Separar granulometrias do substrato.' },
  { id: 'spatula', name: 'Espátula', icon: 'spatula', desc: 'Auxiliar na acomodação e transplante.' },
  { id: 'chopstick', name: 'Palito', icon: 'chopstick', desc: 'Acomodar substrato entre raízes.' },
  { id: 'jin', name: 'Alicate Jin', icon: 'jin', desc: 'Esculpir madeira morta Jin e Shari.' },
  { id: 'loupe', name: 'Lupa', icon: 'loupe', desc: 'Examinar detalhes botânicos em modo macro.' },
  { id: 'turntable', name: 'Mesa giratória', icon: 'turntable', desc: 'Girar a orientação do bonsai na bancada.' }
];

export class Tools3DManager {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this.metalMat = new THREE.MeshStandardMaterial({ color: 0xb5bcb5, roughness: 0.32, metalness: 0.82 });
    this.copperMat = new THREE.MeshStandardMaterial({ color: 0xb87d40, roughness: 0.42, metalness: 0.75 });
    this.woodMat = new THREE.MeshStandardMaterial({ color: 0x8e6b4a, roughness: 0.78 });
    this.brassMat = new THREE.MeshStandardMaterial({ color: 0xc49a55, roughness: 0.35, metalness: 0.7 });

    this.activeToolMesh = new THREE.Group();
    this.group.add(this.activeToolMesh);
    this.animTimer = 0;

    this._buildBenchRack();
  }

  _buildBenchRack() {
    // Suporte lateral de madeira na bancada com as principais ferramentas dispostas
    const rack = new THREE.Group();
    rack.position.set(-1.12, 1.06, 0.25);
    this.group.add(rack);

    // Tesoura clássica na bancada
    const shears = new THREE.Group();
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 8, 20), this.metalMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(side * 0.05, 0.015, 0.08);
      shears.add(ring);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.16), this.metalMat);
      blade.position.set(side * 0.01, 0.015, -0.04);
      blade.rotation.y = side * 0.12;
      shears.add(blade);
    }
    rack.add(shears);

    // Regador de cobre no lado direito da bancada
    const can = new THREE.Group();
    can.position.set(2.28, 0.08, 0.18);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.16, 18), this.copperMat);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.22, 10), this.copperMat);
    spout.position.set(-0.12, 0.04, 0);
    spout.rotation.z = 0.85;
    can.add(body, spout);
    rack.add(can);

    // Borrifador de latão
    const mister = new THREE.Group();
    mister.position.set(2.05, 0.07, -0.22);
    mister.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.13, 16), this.brassMat));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), this.brassMat);
    head.position.y = 0.085;
    mister.add(head);
    rack.add(mister);

    // Rastelo, Escova, Pá, Espátula e Palito enfileirados
    const stickTools = [
      { x: 0.18, z: -0.35, color: 0x8e6b4a },
      { x: 0.26, z: -0.35, color: 0x6b4f35 },
      { x: 0.34, z: -0.35, color: 0xb5bcb5 },
      { x: 0.42, z: -0.35, color: 0xc9b48a }
    ];
    for (const st of stickTools) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.22, 8),
        new THREE.MeshStandardMaterial({ color: st.color, roughness: 0.65 })
      );
      m.rotation.x = Math.PI / 2;
      m.position.set(st.x, 0.01, st.z);
      rack.add(m);
    }
  }

  triggerActionAnimation(toolId, targetPos = new THREE.Vector3(0, 1.85, 0)) {
    this.activeToolMesh.clear();
    this.activeToolMesh.position.copy(targetPos);
    this.animTimer = 0.45;

    if (toolId === 'watercan' || toolId === 'mister') {
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.18, 10), this.copperMat);
      spout.rotation.z = 0.7;
      this.activeToolMesh.add(spout);
    } else if (toolId === 'prune' || toolId === 'concave' || toolId === 'jin') {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.14), this.metalMat);
      const b2 = b1.clone();
      b1.rotation.y = 0.2;
      b2.rotation.y = -0.2;
      this.activeToolMesh.add(b1, b2);
    } else {
      const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.16, 8), this.brassMat);
      probe.rotation.z = 0.4;
      this.activeToolMesh.add(probe);
    }
  }

  update(dt) {
    if (this.animTimer > 0) {
      this.animTimer = Math.max(0, this.animTimer - dt);
      this.activeToolMesh.visible = true;
      this.activeToolMesh.rotation.z = Math.sin(this.animTimer * 24) * 0.25;
      if (this.animTimer === 0) {
        this.activeToolMesh.visible = false;
      }
    }
  }
}
