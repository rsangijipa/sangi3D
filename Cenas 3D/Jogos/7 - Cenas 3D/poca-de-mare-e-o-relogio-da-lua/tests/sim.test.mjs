/** Testes determinísticos da simulação — node tests/sim.test.mjs */
import {
  SIM, seaLevel, tideRange, poolLevel, exposedState, solarPhaseOffset,
  rockWetness, anemoneOpen, crabHidden, recentExtremes, tideSeries,
} from '../sim.mjs';

let failed = 0;
function check(name, cond, detail = '') {
  if (cond) console.log(`PASSOU  ${name}`);
  else { failed++; console.error(`FALHOU  ${name} ${detail}`); }
}

// 1) Amplitude em sizígia (nova/cheia) maior que em quadratura
const rSizigia = tideRange(0.0), rQuad = tideRange(0.25);
check('sizígia > quadratura', rSizigia > rQuad, `${rSizigia.toFixed(3)} vs ${rQuad.toFixed(3)}`);
check('sizígia usa soma total', Math.abs(rSizigia - 2 * (SIM.Am + SIM.As)) < 1e-9);
check('quadratura cancela parcialmente', Math.abs(rQuad - 2 * Math.abs(SIM.Am - SIM.As)) < 1e-3, `${rQuad.toFixed(3)}`);

// 2) Dois máximos por dia lunar no modelo nominal.
//    Janela de 24,84 h iniciada 0,5 h após um por-mar (exclui o máximo de referência e
//    o artefato de borda do batimento M2+S2 — maré mista real também oscila entre 2 e 3).
function countPeaks(t0, phaseP) {
  const step = 0.02, start = t0 + 0.5, end = start + 24.84;
  const n = Math.ceil((end - start) / step);
  const v = Array.from({ length: n + 1 }, (_, i) => seaLevel(start + i * step, phaseP));
  let peaks = 0;
  for (let i = 1; i < n; i++) if (v[i] > v[i - 1] && v[i] > v[i + 1]) peaks++;
  return peaks;
}
check('2 máximos/24,84 h (nominal)', countPeaks(0, 0.5) === 2, `=${countPeaks(0, 0.5)}`);
function countPeaksLong(t0, phaseP, days = 4) {
  const step = 0.02, start = t0 + 0.5, end = start + 24.84 * days;
  const n = Math.ceil((end - start) / step);
  const v = Array.from({ length: n + 1 }, (_, i) => seaLevel(start + i * step, phaseP));
  let peaks = 0;
  for (let i = 1; i < n; i++) if (v[i] > v[i - 1] && v[i] > v[i + 1]) peaks++;
  return peaks;
}
// taxa ≈ 2 por dia lunar (batimento M2+S2 admite 7–9 picos em 4 dias lunares)
const pNom = countPeaksLong(0, 0.5), pQuad = countPeaksLong(0, 0.25);
check('taxa semidiurna nominal ≈2/dia lunar', pNom >= 7 && pNom <= 9, `=${pNom}/4 dias`);
check('taxa semidiurna quadratura ≈2/dia lunar', pQuad >= 7 && pQuad <= 9, `=${pQuad}/4 dias`);

// 3) Fase solar relativa: alinhada em nova/cheia, oposta nos quartos (Δφ mod 2π)
const mod2pi = (x) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
check('Δφ nova = 0', mod2pi(solarPhaseOffset(0)) < 1e-12);
check('Δφ cheia = 0', mod2pi(solarPhaseOffset(0.5)) < 1e-12);
check('Δφ quarto = π', Math.abs(mod2pi(solarPhaseOffset(0.25)) - Math.PI) < 1e-12);

// 4) Poça retida quando o mar está abaixo da soleira
//    procura um momento de sizígia em que mar < soleira - histerese
let tLow = 0;
for (let t = 0; t < 24; t += 0.01) {
  if (seaLevel(t, 0.5) < SIM.sillZ - SIM.hyst - SIM.As - SIM.Am * 0.98) { tLow = t; break; }
}
const seaAt = seaLevel(tLow, 0.5);
const poolAt = poolLevel(tLow, 0.5);
check('mar baixo encontrado na sizígia', seaAt < SIM.sillZ - SIM.hyst, `sea=${seaAt.toFixed(3)}`);
check('poça retida acima do mar', poolAt > seaAt + 0.05, `pool=${poolAt.toFixed(3)} sea=${seaAt.toFixed(3)}`);
check('poça nunca abaixo do piso', poolLevel(6, 0.25) >= SIM.drainFloor - 1e-6);

// 5) Histerese de exposição: sem oscilação na borda
const e1 = exposedState(3.0, 0.5, 0, -0.30);
const e2 = exposedState(3.0 + 1 / 60, 0.5, 0, -0.30);
check('exposição contínua no tempo', Math.abs(e1 - e2) < 0.05, `${e1.toFixed(3)} vs ${e2.toFixed(3)}`);

// 6) Determinismo no scrub (chamadas repetidas idênticas)
const a = poolLevel(11.37, 0.312, 0), b = poolLevel(11.37, 0.312, 0);
check('scrub determinístico', a === b, `${a} vs ${b}`);
const c = anemoneOpen(7.77, 0.62, 0, -0.15), d = anemoneOpen(7.77, 0.62, 0, -0.15);
check('anêmona determinística', c === d);

// 7) Umidificação monotônica
check('wetness 0 acima do máx. recente', rockWetness(0.4, 0.6) === 0);
check('wetness 1 bem abaixo', rockWetness(0.9, -0.2) > 0.99);
check('wetness intermediária', rockWetness(0.5, 0.3) > 0 && rockWetness(0.5, 0.3) < 1);

// 8) Caranguejo esconde quando exposto
check('caranguejo visível submerso', crabHidden(2, 0.5, 0, -0.2) < 0.2);

// 9) Janela retroativa coerente
const r = recentExtremes(5, 0.5, 0);
check('recentExtremes ordena', r.max >= r.min);
check('recentExtremes contém nível atual', seaLevel(5, 0.5, 0) <= r.max + 1e-9 && seaLevel(5, 0.5, 0) >= r.min - 1e-9);

// 10) tideSeries ≈ poolLevel (mesma regra, passe direto)
const series = tideSeries(0.5, 24, 48);
const pl = poolLevel(36, 0.5), ps = series.poolAt(36);
check('série ≈ integração reversa (±5 cm)', Math.abs(pl - ps) < 0.05, `${pl.toFixed(3)} vs ${ps.toFixed(3)}`);
check('série determinística', tideSeries(0.5, 24, 48).poolAt(36) === ps);

if (failed) { console.error(`\n${failed} teste(s) FALHARAM`); process.exit(1); }
console.log('\nTodos os testes da simulação PASSARAM.');
