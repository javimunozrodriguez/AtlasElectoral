import assert from 'node:assert/strict'; import fs from 'node:fs';
import { profile, compare, compCat } from '../js/territorio.js';
const near = (a, b, e = 1e-12) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);
// caso construido a mano: 7 secciones con datos válidos (100 válidos cada una) + 1 sin datos válidos
const mk = v => [200, 0, 0, 100, { X: v, Y: 100 - v }], votes = [50, 30, 10, 10, 5, 5, 0], secs = Object.fromEntries(votes.map((v, i) => ['s' + i, mk(v)])); secs.vacia = [200, 0, 0, 0, {}];
const P = profile(secs, ['X']);
assert.equal(P.n, 7); assert.equal(P.excluidas, 1, 'la sección sin votos válidos se excluye (no cuenta como 0 votos)'); assert.equal(P.V, 110); assert.equal(P.BV, 700); near(P.pctMuni, 110 / 700 * 100);
near(P.hhi, 3650 / 12100); near(P.top5.share, 105 / 110 * 100); near(P.hhiMin, 1 / 7); near(P.hhiRef, 7 * (1 / 7) ** 2);   // referencia: 7 secciones iguales -> 1/7
assert.deepEqual(P.counts, { fuerte: 2, medio: 2, debil: 3, na: 0 }); assert.equal(P.aboveMean, 2); assert.equal(P.withVotes, 6);
near(P.byId.s0.idx, 50 * 7 / 110); near(P.byId.s0.peso, 50 / 110 * 100); near(P.rows.reduce((a, r) => a + r.peso, 0), 100);
assert.equal(P.byId.vacia, undefined, 'sin entrada para secciones sin datos');
// menos de 5 secciones: no hay top 5; candidatura sin votos: todo no aplicable, nada se inventa
assert.equal(profile({ a: mk(10), b: mk(20) }, ['X']).top5, null); const Z = profile(secs, ['NOEXISTE']); assert.equal(Z.V, 0); assert.equal(Z.hhi, null); assert.equal(Z.top5, null); assert.equal(Z.counts.na, 7); assert.equal(Z.aboveMean, 0);
// HHI: reparto idéntico a los votos válidos -> HHI = referencia (índice relativo 1); todo en una sección -> 1
const eq = Object.fromEntries([10, 10, 10, 10, 10].map((v, i) => ['q' + i, [100, 0, 0, 50, { X: 25, Y: 25 }]])); near(profile(eq, ['X']).hhiRel, 1);
near(profile({ a: mk(0), b: mk(100), c: mk(0) }, ['X']).hhi, 1);
// comparación
const sB = Object.fromEntries(votes.map((v, i) => ['s' + i, [200, 0, 0, 100, { X: v, Y: [0, 5, 60, 20, 5, 5, 5][i] }]])); const C = compare(sB, ['X'], ['Y']);
assert.equal(C.na, false); assert.equal(C.n, 7); assert.equal(C.both.length + C.onlyA.length + C.onlyB.length + C.neither, 7); assert.ok(C.aHigher.length + C.bHigher.length + C.equal === 7);
for (const r of C.rows) { assert.equal(compCat(r, 'fuerte') === 'ambas', r.fA && r.fB); assert.ok(['A', 'B', 'igual'].includes(compCat(r, 'mayor'))); }
assert.equal(compare(sB, ['X'], ['NOEXISTE']).na, true);
// datos reales (Burgos): pesos suman 100, recuentos de fortaleza = los del índice, HHI entre su mínimo y 1, mapa = tabla
const res = JSON.parse(fs.readFileSync('data/municipales-2023/res/09.json')), m = res.muni['09059'], cod = s => Object.keys(m.off).find(c => res.cands[c] === s);
const R = profile(m.s, [cod('PSOE')]); near(R.rows.reduce((a, r) => a + r.peso, 0), 100, 1e-9); assert.deepEqual([R.counts.fuerte, R.counts.medio, R.counts.debil], [0, 143, 4]); assert.equal(R.n, 147); assert.ok(R.hhi >= R.hhiMin && R.hhi <= 1);
assert.equal(R.V, Object.values(m.s).reduce((a, s) => a + (s[4][cod('PSOE')] || 0), 0), 'los votos por sección suman los votos de la candidatura'); assert.equal(R.V, m.off[cod('PSOE')][0], 'y coinciden con el total municipal oficial (Burgos)');
console.log('OK pruebas territoriales (HHI, top 5, pesos, recuentos, exclusión de secciones sin datos, comparación)');
