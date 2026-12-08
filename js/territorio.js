// Análisis territorial de una candidatura, de la Suma o de una agrupación de Ideología (funciones puras, sin DOM).
// UN solo cálculo alimenta tablas y mapa. Las secciones sin votos válidos NO se tratan como secciones con 0 votos: se excluyen.
import { totals, votesOf } from './calc.js?v=11';
import { classify } from './strength.js?v=11';

export function profile(secs, cods) {
  const rows = []; let V = 0, BV = 0, total = 0;
  for (const [id, s] of Object.entries(secs)) { total++; const t = totals(s); if (t.validos <= 0) continue; const v = votesOf(s, cods); rows.push({ id, v, validos: t.validos }); V += v; BV += t.validos; }
  const counts = { fuerte: 0, medio: 0, debil: 0, na: 0 }, byId = {}; let withVotes = 0, above = 0;
  for (const r of rows) {
    const c = classify(r.v, r.validos, V, BV);   // índice = (v/válidos de la sección) / (V/BV): misma base, comparación exacta con enteros
    r.pct = r.v / r.validos * 100; r.idx = c.idx; r.cat = c.cat; r.peso = V > 0 ? r.v / V * 100 : null; r.above = V > 0 && r.v * BV > r.validos * V;
    counts[c.cat]++; if (r.v > 0) withVotes++; if (r.above) above++; byId[r.id] = r;
  }
  const n = rows.length, sorted = [...rows].sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
  const top5 = n >= 5 && V > 0 ? { rows: sorted.slice(0, 5), share: sorted.slice(0, 5).reduce((a, r) => a + r.v, 0) / V * 100 } : null;
  const hhi = V > 0 ? rows.reduce((a, r) => a + (r.v / V) ** 2, 0) : null;                 // HHI = Σ (votos de la sección / votos de la candidatura)²
  const hhiRef = BV > 0 ? rows.reduce((a, r) => a + (r.validos / BV) ** 2, 0) : null;      // referencia: mismo cálculo con TODOS los votos válidos (cómo se reparte el electorado)
  return { rows, byId, V, BV, n, total, excluidas: total - n, pctMuni: BV > 0 ? V / BV * 100 : null, counts, withVotes, aboveMean: above, top5, hhi, hhiRef, hhiRel: hhi != null && hhiRef ? hhi / hhiRef : null,
    hhiMin: n > 0 ? 1 / n : null, nEff: hhi ? 1 / hhi : null, sorted };
}

// Comparación territorial entre dos conjuntos de candidaturas (dos candidaturas, dos agrupaciones, o una de cada).
export function compare(secs, codsA, codsB) {
  const A = profile(secs, codsA), B = profile(secs, codsB);
  if (A.V === 0 || B.V === 0) return { A, B, na: true, rows: [] };
  const rows = A.rows.map(a => { const b = B.byId[a.id]; return { id: a.id, a, b, idxA: a.idx, idxB: b.idx, diff: a.idx - b.idx, fA: a.cat === 'fuerte', fB: b.cat === 'fuerte' }; });
  const by = (f, key, dir = -1) => rows.filter(f).sort((x, y) => dir * (key(x) - key(y)) || (x.id < y.id ? -1 : 1));
  const both = by(r => r.fA && r.fB, r => Math.min(r.idxA, r.idxB)), onlyA = by(r => r.fA && !r.fB, r => r.idxA), onlyB = by(r => !r.fA && r.fB, r => r.idxB);
  return { A, B, na: false, rows, n: rows.length, both, onlyA, onlyB, neither: rows.length - both.length - onlyA.length - onlyB.length,
    bothAbove: rows.filter(r => r.a.above && r.b.above).length, aHigher: by(r => r.diff > 0, r => r.diff), bHigher: by(r => r.diff < 0, r => -r.diff), equal: rows.filter(r => r.diff === 0).length };
}
export const compCat = (r, criterio) => criterio === 'mayor' ? (r.diff > 0 ? 'A' : r.diff < 0 ? 'B' : 'igual') : (r.fA && r.fB ? 'ambas' : r.fA ? 'A' : r.fB ? 'B' : 'ninguna');
