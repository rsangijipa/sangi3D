// Sangi3D Shared Procedural Glass — presets calibrados para WebGL (MeshPhysicalMaterial).
// Propriedade de recursos: retorna um novo material por chamada; o chamador deve chamar mat.dispose().

/**
 * Cria material de vidro calibrado para legibilidade interna nos perfis 'alta'/'ultra' e 'leve'/'equilibrada'.
 */
export function createGlassMaterial(THREE, {
  quality = 'alta',
  highColor = '#FFFFFF',
  attenuationColor = '#D6ECE2',
  lowColor = '#CBE2D8',
  thickness = 0.08,
  lowOpacity = 0.20,
} = {}) {
  const high = quality === 'ultra' || quality === 'alta';
  if (high) {
    return new THREE.MeshPhysicalMaterial({
      color: highColor,
      transmission: 0.96,
      opacity: 1,
      transparent: false,
      roughness: 0.03,
      ior: 1.5,
      thickness,
      envMapIntensity: 0.72,
      clearcoat: 0.85,
      clearcoatRoughness: 0.03,
      attenuationColor: new THREE.Color(attenuationColor),
      attenuationDistance: 8.5,
      side: THREE.FrontSide,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: lowColor,
    transparent: true,
    opacity: lowOpacity,
    roughness: 0.04,
    envMapIntensity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}
