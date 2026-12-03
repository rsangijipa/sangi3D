/**
 * Biologically plausible Atta sexdens (Leafcutter Ant) instanced renderer
 * with articulated head, thorax, gaster, compound eyes, mandibles,
 * mobile antennae, 6 segmented legs (tripod gait), and caste scaling/tinting.
 */

export function buildAntRenderer(T, scene, maxAnts, leafTex) {
  // Chitin micro-textured material
  const chitinMat = new T.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.34,
    metalness: 0.08,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28
  });

  const eyeMat = new T.MeshStandardMaterial({
    color: '#0e0c0c',
    roughness: 0.12,
    metalness: 0.2
  });

  const leafCargoMat = new T.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.35,
    side: T.DoubleSide,
    roughness: 0.6
  });

  const soilCargoMat = new T.MeshStandardMaterial({
    color: '#9c714d',
    roughness: 0.94
  });

  // Shared geometries
  const segGeo = new T.SphereGeometry(1, 10, 8);
  const legGeo = new T.CylinderGeometry(0.0055, 0.0085, 1, 5);
  const antGeo = new T.CylinderGeometry(0.003, 0.004, 1, 4);
  const mandGeo = new T.ConeGeometry(0.008, 0.036, 4);
  mandGeo.rotateZ(-Math.PI / 2);
  const leafGeo = new T.PlaneGeometry(0.11, 0.11);
  const soilGeo = new T.DodecahedronGeometry(0.028, 0);

  // Instanced meshes
  const bodies = new T.InstancedMesh(segGeo, chitinMat, maxAnts * 3); // head, thorax, gaster
  const eyes = new T.InstancedMesh(segGeo, eyeMat, maxAnts * 2);
  const mandibles = new T.InstancedMesh(mandGeo, chitinMat, maxAnts * 2);
  const antennae = new T.InstancedMesh(antGeo, chitinMat, maxAnts * 2);
  const legs = new T.InstancedMesh(legGeo, chitinMat, maxAnts * 6);
  const leafCargo = new T.InstancedMesh(leafGeo, leafCargoMat, maxAnts);
  const soilCargo = new T.InstancedMesh(soilGeo, soilCargoMat, maxAnts);

  bodies.castShadow = true;
  bodies.receiveShadow = true;

  scene.add(bodies, eyes, mandibles, antennae, legs, leafCargo, soilCargo);

  // Set per-instance colors for castes
  const colQueen = new T.Color('#1c1412');
  const colMajorHead = new T.Color('#8c3824'); // reddish-ferruginous soldier head (Photo 1)
  const colWorker = new T.Color('#3b2218');
  const colMinor = new T.Color('#5a3624');

  const dummy = new T.Object3D();
  const up = new T.Vector3(0, 1, 0);
  const tmpVec = new T.Vector3();

  function setPart(inst, idx, x, y, z, sx, sy, sz, rotZ, col) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, rotZ);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
    if (col && inst.instanceColor) inst.setColorAt(idx, col);
  }

  function setLimb(inst, idx, ax, ay, az, bx, by, bz, col) {
    tmpVec.set(bx - ax, by - ay, bz - az);
    const len = tmpVec.length() || 0.001;
    dummy.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    dummy.quaternion.setFromUnitVectors(up, tmpVec.normalize());
    dummy.scale.set(1, len, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
    if (col && inst.instanceColor) inst.setColorAt(idx, col);
  }

  // Initialize instanceColor arrays
  for (let i = 0; i < maxAnts * 3; i++) bodies.setColorAt(i, colWorker);
  for (let i = 0; i < maxAnts * 2; i++) {
    mandibles.setColorAt(i, colWorker);
    antennae.setColorAt(i, colWorker);
  }
  for (let i = 0; i < maxAnts * 6; i++) legs.setColorAt(i, colWorker);

  return {
    update(sim, nodes, camDist) {
      const highDetail = camDist < 11.5; // LOD threshold for fine mandibles/eyes/antennae
      eyes.visible = highDetail;
      mandibles.visible = highDetail;
      antennae.visible = highDetail;

      for (let i = 0; i < sim.ants.length; i++) {
        const a = sim.ants[i];
        const p = sim.position(a);
        let angle = a.angle;
        if (a.edge >= 0) {
          const e = sim.edges[a.edge];
          const n0 = nodes[a.from];
          const n1 = nodes[e.a === a.from ? e.b : e.a];
          angle = Math.atan2(n1.y - n0.y, n1.x - n0.x);
          a.angle = angle;
        }

        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const nx = -dy;
        const ny = dx;
        const z = p.z + 0.14;

        // Caste morphological scale
        let scale = 1.0;
        let bodyCol = colWorker;
        let headCol = colWorker;
        if (a.caste === 'queen') {
          scale = 2.45;
          bodyCol = headCol = colQueen;
        } else if (a.caste === 'major') {
          scale = 1.38;
          headCol = colMajorHead;
        } else if (a.caste === 'minor') {
          scale = 0.78;
          bodyCol = headCol = colMinor;
        }

        // Gaster (abdomen), Thorax, Head
        const gasterOff = -0.068 * scale;
        const headOff = 0.058 * scale;
        setPart(bodies, i * 3,     p.x + dx * gasterOff, p.y + dy * gasterOff, z, 0.056 * scale, 0.038 * scale, 0.042 * scale, angle, bodyCol);
        setPart(bodies, i * 3 + 1, p.x,                  p.y,                  z, 0.038 * scale, 0.026 * scale, 0.028 * scale, angle, bodyCol);
        setPart(bodies, i * 3 + 2, p.x + dx * headOff,   p.y + dy * headOff,   z, 0.036 * scale * (a.caste === 'major' ? 1.25 : 1), 0.032 * scale, 0.032 * scale, angle, headCol);

        // Compound eyes + mandibles + mobile antennae (High/Medium LOD)
        if (highDetail) {
          const hx = p.x + dx * headOff;
          const hy = p.y + dy * headOff;
          for (let s = 0; s < 2; s++) {
            const side = s === 0 ? 1 : -1;
            setPart(eyes, i * 2 + s, hx + nx * side * 0.02 * scale, hy + ny * side * 0.02 * scale, z + 0.014 * scale, 0.008 * scale, 0.008 * scale, 0.008 * scale, 0, null);

            const jawOpen = a.carry !== 'none' ? 0.15 : Math.sin(sim.time * 6 + i) * 0.22;
            const mx = hx + dx * 0.032 * scale + nx * side * 0.012 * scale;
            const my = hy + dy * 0.032 * scale + ny * side * 0.012 * scale;
            setPart(mandibles, i * 2 + s, mx, my, z - 0.004, scale, scale, scale, angle + side * (0.3 + jawOpen), headCol);

            // Antennae sweeping in front
            const antSweep = Math.sin(sim.time * 9 + i * 1.3 + s) * 0.018 * scale;
            const ax0 = hx + dx * 0.022 * scale + nx * side * 0.012 * scale;
            const ay0 = hy + dy * 0.022 * scale + ny * side * 0.012 * scale;
            const ax1 = ax0 + dx * 0.055 * scale + nx * side * (0.032 * scale + antSweep);
            const ay1 = ay0 + dy * 0.055 * scale + ny * side * (0.032 * scale + antSweep);
            setLimb(antennae, i * 2 + s, ax0, ay0, z + 0.01, ax1, ay1, z + 0.025 * scale, headCol);
          }
        }

        // 6 segmented legs with alternating tripod gait
        const speedMul = a.edge >= 0 ? 18 : 2;
        for (let j = 0; j < 6; j++) {
          const side = j % 2 ? 1 : -1;
          const pair = Math.floor(j / 2); // 0=rear, 1=mid, 2=front
          const off = (pair - 1) * 0.026 * scale;
          const tripod = ((pair + (side > 0 ? 0 : 1)) % 2 === 0) ? 1 : -1;
          const stride = Math.sin(sim.time * speedMul + i + tripod * Math.PI * 0.5) * 0.028 * scale;

          const ax = p.x + dx * off;
          const ay = p.y + dy * off;
          const bx = ax + nx * side * 0.075 * scale + dx * stride;
          const by = ay + ny * side * 0.075 * scale + dy * stride;
          setLimb(legs, i * 6 + j, ax, ay, z, bx, by, z - 0.042 * scale, bodyCol);
        }

        // Leaf cargo held upright above head (Photo 2)
        if (a.carry === 'leaf') {
          dummy.position.set(p.x + dx * 0.065 * scale, p.y + dy * 0.065 * scale + 0.04, z + 0.055);
          dummy.rotation.set(0.25, angle * 0.3, angle - 0.5);
          dummy.scale.setScalar(scale * 1.15);
          dummy.updateMatrix();
          leafCargo.setMatrixAt(i, dummy.matrix);
        } else {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          leafCargo.setMatrixAt(i, dummy.matrix);
        }

        // Excavated soil pellet cargo
        if (a.carry === 'soil') {
          dummy.position.set(p.x + dx * 0.08 * scale, p.y + dy * 0.08 * scale, z + 0.015);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          soilCargo.setMatrixAt(i, dummy.matrix);
        } else {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          soilCargo.setMatrixAt(i, dummy.matrix);
        }
      }

      bodies.instanceMatrix.needsUpdate = true;
      if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
      legs.instanceMatrix.needsUpdate = true;
      if (legs.instanceColor) legs.instanceColor.needsUpdate = true;
      leafCargo.instanceMatrix.needsUpdate = true;
      soilCargo.instanceMatrix.needsUpdate = true;
      if (highDetail) {
        eyes.instanceMatrix.needsUpdate = true;
        mandibles.instanceMatrix.needsUpdate = true;
        if (mandibles.instanceColor) mandibles.instanceColor.needsUpdate = true;
        antennae.instanceMatrix.needsUpdate = true;
        if (antennae.instanceColor) antennae.instanceColor.needsUpdate = true;
      }
    }
  };
}
