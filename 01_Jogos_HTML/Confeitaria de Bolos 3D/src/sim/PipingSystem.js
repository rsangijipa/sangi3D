import { clamp } from '../core/Utils.js';

export function createPipingSystem(THREE) {
  // Builds continuous extruded cream ribbons/tubes along a 3D path with tip-specific cross-sections
  // Supports all 12 piping tips: Pitanga, Estrela aberta, Estrela fechada, Perlê, Pétala, Folha,
  // Babado, Cesta, Roseta, Chuveirinho, Russo floral, Circular fino.

  function getTipProfile(tipName, tAngle) {
    switch (tipName) {
      case 'Pitanga':
        return 0.72 + 0.28 * Math.cos(tAngle * 6);
      case 'Estrela aberta':
        return 0.68 + 0.32 * Math.cos(tAngle * 5);
      case 'Estrela fechada':
        return 0.62 + 0.38 * Math.cos(tAngle * 8);
      case 'Perlê':
        return 1.0;
      case 'Pétala':
        return 0.55 + 0.45 * Math.abs(Math.cos(tAngle));
      case 'Folha':
        return 0.45 + 0.55 * Math.pow(Math.abs(Math.cos(tAngle)), 1.6);
      case 'Babado':
        return 0.6 + 0.4 * Math.sin(tAngle * 3);
      case 'Cesta':
        return 0.65 + 0.35 * Math.cos(tAngle * 4);
      case 'Roseta':
        return 0.75 + 0.25 * Math.cos(tAngle * 7);
      case 'Chuveirinho':
        return 0.52 + 0.48 * Math.abs(Math.sin(tAngle * 10));
      case 'Russo floral':
        return 0.6 + 0.4 * Math.cos(tAngle * 9);
      case 'Circular fino':
        return 0.55;
      default:
        return 0.85;
    }
  }

  function buildStrokeGeometry(stroke) {
    const pts = stroke.points;
    if (!pts || pts.length < 2) return null;

    const vectors = pts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const curve = new THREE.CatmullRomCurve3(vectors);
    const segments = Math.min(180, Math.max(12, pts.length * 4));
    const radial = 14;
    const frames = curve.computeFrenetFrames(segments, false);

    const positions = [];
    const indices = [];
    const uvs = [];
    const baseRadius = clamp(stroke.size ?? 0.08, 0.02, 0.22) * 0.55;
    const pressure = clamp(stroke.pressure ?? 0.8, 0.3, 1.5);

    const p = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const binormal = new THREE.Vector3();

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      curve.getPointAt(u, p);
      const N = frames.normals[i];
      const B = frames.binormals[i];

      // Natural taper at start and end when pressure is released
      const startTaper = Math.min(1, 0.25 + u * 8);
      const endTaper = Math.min(1, 0.12 + (1 - u) * 7);
      const waveMod = stroke.tip === 'Babado' ? 1 + 0.22 * Math.sin(u * Math.PI * 10) : 1;
      const rScale = baseRadius * pressure * Math.min(startTaper, endTaper) * waveMod;

      for (let j = 0; j <= radial; j++) {
        const v = j / radial;
        const theta = v * Math.PI * 2;
        const profile = getTipProfile(stroke.tip, theta + u * 5.0);
        const rad = rScale * profile;

        normal.copy(N).multiplyScalar(Math.cos(theta) * rad);
        binormal.copy(B).multiplyScalar(Math.sin(theta) * rad);
        positions.push(p.x + normal.x + binormal.x, p.y + normal.y + binormal.y, p.z + normal.z + binormal.z);
        uvs.push(u, v);

        if (i < segments && j < radial) {
          const a = i * (radial + 1) + j;
          const b = (i + 1) * (radial + 1) + j;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  return { buildStrokeGeometry, getTipProfile };
}
