// Sangi3D Shared Procedural Foliage — sem dependência direta de caminho de Three.js.
// Propriedade de recursos: o chamador é dono da geometria retornada e responsável pelo dispose().

/**
 * Deforma uma geometria de folha plana (ShapeGeometry no plano XY, base em y=0)
 * com arco longitudinal, dobra na nervura central e torção orgânica.
 */
export function curveLeafGeometry(geo, { arch = 0.006, cup = 0.0025, twist = 0.003, length = 0.036 } = {}) {
  const pos = geo.attributes?.position;
  if (!pos) return geo;
  const safeLen = Math.max(1e-5, length);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / safeLen));
    const z = Math.sin(t * Math.PI) * arch - t * t * arch * 0.55 - Math.abs(x) * cup + x * t * twist;
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}
