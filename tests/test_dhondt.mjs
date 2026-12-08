import assert from 'node:assert/strict'; import fs from 'node:fs';
import { distribute, simulate, votesNeeded, formulaX, umbralVotos, cumple } from '../js/dhondt.js';
// --- casos de libro
let d = distribute([{ cod: 'A', votos: 340000 }, { cod: 'B', votos: 280000 }, { cod: 'C', votos: 160000 }, { cod: 'D', votos: 60000 }, { cod: 'E', votos: 15000 }], 855000, 7);
assert.deepEqual(d.seats, { A: 3, B: 3, C: 1, D: 0 }); assert.deepEqual(d.excluded.map(c => c.cod), ['E']);   // E: 1,75 % < 5 %
// barrera: exactamente 5 % entra; 4,99 % no; blancos cuentan en el denominador, nulos no
assert.ok(cumple(50, 1000) && !cumple(49, 1000)); assert.equal(umbralVotos(1000), 50); assert.equal(umbralVotos(1001), 51);
// excluida por 5 % aunque tendría cociente ganador sin barrera
d = distribute([{ cod: 'A', votos: 940 }, { cod: 'B', votos: 49 }], 1000, 3); assert.deepEqual(d.seats, { A: 3 });
// empate de cocientes: gana más votos
d = distribute([{ cod: 'A', votos: 300 }, { cod: 'B', votos: 200 }], 500, 3);   // A/1=300,B/1=200,A/2=150... B/1=200 vs A/2=150
assert.deepEqual(d.seats, { A: 2, B: 1 });
d = distribute([{ cod: 'A', votos: 400 }, { cod: 'B', votos: 200 }, { cod: 'C', votos: 100 }], 700, 3);   // A/2=200 empata con B/1=200: gana A (más votos)
assert.equal(d.seats.A, 2); assert.equal(d.seats.B, 1); assert.equal(d.seats.C, 0);
d = distribute([{ cod: 'A', votos: 400 }, { cod: 'B', votos: 200 }, { cod: 'C', votos: 100 }], 700, 2); assert.ok(d.tie && !d.tie.sorteo && d.seats.A === 2);   // empate en el corte resuelto por votos
d = distribute([{ cod: 'A', votos: 200 }, { cod: 'B', votos: 200 }], 400, 3); assert.ok(d.tie && d.tie.sorteo);   // 3 escaños, A y B idénticos: el empate del corte (A/2 vs B/2) es de sorteo
d = distribute([{ cod: 'A', votos: 200 }, { cod: 'B', votos: 200 }], 400, 1); assert.ok(d.tie.sorteo);   // 1 escaño, votos idénticos -> sorteo
// votos necesarios: exacto y minimal
const cs = [{ cod: 'A', votos: 5000 }, { cod: 'B', votos: 3000 }, { cod: 'C', votos: 1900 }, { cod: 'D', votos: 700 }]; const V = 10600, N = 7;
const r = votesNeeded(cs, V, N, 'C'); const before = distribute(cs, V, N).seats.C;
assert.ok(simulate(cs, V, N, 'C', r.x).seats.C > before); assert.ok(simulate(cs, V, N, 'C', r.x - 1).seats.C <= before, 'x-1 no basta');
assert.ok(r.lost.length >= 1);
// Caso real (Burgos): con 2.072 votos más el PP igualaría al PSOE (29.651 = 29.651) y el concejal dependería de un sorteo; el primero seguro es 2.073
const bu = JSON.parse(fs.readFileSync('data/municipales-2023/res/09.json')).muni['09059'], bc = Object.entries(bu.off).map(([cod, [votos]]) => ({ cod, votos })), pp = bc.find(c => c.votos === 27579).cod;
assert.equal(votesNeeded(bc, bu.t[3] + bu.t[1], bu.t[4], pp).x, 2073); assert.ok(simulate(bc, bu.t[3] + bu.t[1], bu.t[4], pp, 2072).tie?.sorteo, 'a 2.072 hay empate absoluto');
// la fórmula directa coincide con la búsqueda cuando no hay efectos de barrera
for (const cod of ['A', 'B', 'C', 'D']) { const b = distribute(cs, V, N), c = cs.find(x => x.cod === cod), f = formulaX(c, b.seats[cod] || 0, b.last), s = votesNeeded(cs, V, N, cod); if (f != null && s) assert.equal(f, s.x, cod); }
// simulación respeta barrera con nuevo total: D (700/10600=6,6 %) cae por debajo del 5 % si C suma muchos votos
const sim = simulate(cs, V, N, 'C', 5000); assert.ok(sim.excluded.some(c => c.cod === 'D') && sim.validos === V + 5000);
// --- reparto oficial: todos los municipios con mesas (otra elección: ELEC=municipales-2019 node tests/test_dhondt.mjs)
const ELEC = process.env.ELEC || 'municipales-2023';
let ok = 0, bad = []; let tot = 0;
for (const f of fs.readdirSync(`data/${ELEC}/res`)) { const j = JSON.parse(fs.readFileSync(`data/${ELEC}/res/` + f));
  for (const [m, x] of Object.entries(j.muni)) { if (x.small || !x.off) continue; tot++; const cands = Object.entries(x.off).map(([cod, [v]]) => ({ cod, votos: v })); const d = distribute(cands, x.t[3] + x.t[1], x.t[4]);
    const diff = Object.entries(x.off).filter(([c, [, conc]]) => (d.seats[c] || 0) !== conc);
    diff.length ? bad.push({ m, n: x.n, N: x.t[4], diff: diff.map(([c, [v, k]]) => `${j.cands[c]} oficial ${k} calc ${d.seats[c] || 0}`), tie: !!d.tie, diffcand: x.t[3] - cands.reduce((a, c) => a + c.votos, 0) }) : ok++; } }
console.log(`${ELEC} · municipios: ${tot} | reparto idéntico al oficial: ${ok} | discrepancias: ${bad.length}`); if (bad.length) console.log(JSON.stringify(bad.slice(0, 12)));
fs.writeFileSync('/tmp/dhondt_bad.json', JSON.stringify(bad));
console.log('OK pruebas D\'Hondt (casos de libro)');

// ===== Ampliación: votos necesarios, margen, tramos de simulación y mayorías contra implementaciones independientes =====
import { votesToLose, timeline, majorities, mayoria, analysis } from '../js/dhondt.js';
const naiveSeats = (votes, V, N, against) => { const e = Object.entries(votes).filter(([, v]) => v * 100 >= 5 * V && v > 0), s = Object.fromEntries(e.map(([c]) => [c, 0]));
  for (let i = 0; i < N; i++) { let b = null; for (const [c, v] of e) { const d = b ? v * (s[b.c] + 1) - b.v * (s[c] + 1) : 1; if (!b || d > 0 || (d === 0 && (v > b.v || (v === b.v && b.c === against)))) b = { c, v }; } s[b.c]++; } return s; };
const bsearch = (pred, hi) => { let lo = 0; while (!pred(hi)) { lo = hi; hi *= 2; if (hi > 1e9) return null; } while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); pred(m) ? hi = m : lo = m; } return hi; };
let nChecked = 0, nLose = 0;
const files = fs.readdirSync('data/municipales-2023/res').slice(0, 6);
for (const f of files) { const j = JSON.parse(fs.readFileSync('data/municipales-2023/res/' + f)); let k = 0;
  for (const x of Object.values(j.muni)) { if (x.small || !x.off || k++ % 4) continue; const V = x.t[3] + x.t[1], N = x.t[4], cs = Object.entries(x.off).map(([cod, [votos, conc]]) => ({ cod, votos, conc })), votes = Object.fromEntries(cs.map(c => [c.cod, c.votos])), base = naiveSeats(votes, V, N);
    for (const c of cs) { const s0 = base[c.cod] || 0;
      // votos necesarios: primer x en que gana un concejal aunque los empates absolutos se resuelvan en su contra
      if (s0 < N) { const nx = bsearch(xx => (naiveSeats({ ...votes, [c.cod]: c.votos + xx }, V + xx, N, c.cod)[c.cod] || 0) > s0, 1), r = votesNeeded(cs, V, N, c.cod); assert.equal(r ? r.x : null, nx, `necesarios ${x.n} ${c.cod}`); nChecked++; }
      // margen: primer x en que pierde (o queda a sorteo) un concejal
      if (s0 > 0) { let lo = 0, hi = c.votos; const lost = xx => (naiveSeats({ ...votes, [c.cod]: c.votos - xx }, V - xx, N, c.cod)[c.cod] || 0) < s0; while (hi - lo > 1) { const m = (lo + hi) >> 1; lost(m) ? hi = m : lo = m; } const r = votesToLose(cs, V, N, c.cod); assert.equal(r.x, lost(hi) ? hi : null, `margen ${x.n} ${c.cod}`); nLose++; } } } }
console.log(`OK votos necesarios (${nChecked}) y margen para perder concejal (${nLose}) = implementación independiente en municipios reales`);
// tramos de simulación: cambios del reparto = barrido exhaustivo de x (aleatorio, reproducible)
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; let nTl = 0, nEv = 0;
for (let t = 0; t < 250; t++) { const nc = 3 + Math.floor(rnd() * 6), N = 5 + 2 * Math.floor(rnd() * 12), cs = Array.from({ length: nc }, (_, i) => ({ cod: 'c' + i, votos: 20 + Math.floor(rnd() ** 2 * 4000), conc: 0 })), V = cs.reduce((a, c) => a + c.votos, 0) + Math.floor(rnd() * 100), cod = 'c' + Math.floor(rnd() * nc), H = 1 + Math.floor(rnd() * 2500);
  const ev = timeline(cs, V, N, cod, H, 1e9), brute = []; let prev = distribute(cs, V, N).seats;
  for (let x = 1; x <= H; x++) { const s = simulate(cs, V, N, cod, x).seats, ks = new Set([...Object.keys(prev), ...Object.keys(s)]); if ([...ks].some(c => (prev[c] || 0) !== (s[c] || 0))) { brute.push(x); prev = s; } }
  assert.deepEqual(ev.map(e => e.x), brute, `tramos caso ${t}`); nTl++; nEv += brute.length; }
console.log(`OK tramos de simulación: ${nTl} casos aleatorios, ${nEv} cambios; coinciden con el barrido exhaustivo`);
// mayorías: Burgos (27 concejales, mayoría 14): PSOE 12, PP 11, VOX 4 -> ningún partido solo; combinaciones mínimas PSOE+PP, PSOE+VOX, PP+VOX
assert.equal(mayoria(27), 14); assert.equal(mayoria(7), 4); assert.equal(mayoria(5), 3);
let mj = majorities([{ cod: 'a', seats: 12 }, { cod: 'b', seats: 11 }, { cod: 'c', seats: 4 }], 27); assert.equal(mj.singles.length, 0); assert.deepEqual(mj.combos.map(c => c.members.map(m => m.cod).sort().join('+')).sort(), ['a+b', 'a+c', 'b+c']);
mj = majorities([{ cod: 'a', seats: 14 }, { cod: 'b', seats: 8 }, { cod: 'c', seats: 5 }], 27); assert.deepEqual(mj.singles.map(s => s.cod), ['a']); assert.equal(mj.combos.length, 0, '8 + 5 = 13 < 14: no hay combinación mínima de dos o más sin el partido que ya tiene mayoría');
// contraste por fuerza bruta con subconjuntos aleatorios
for (let t = 0; t < 200; t++) { const n = 2 + Math.floor(rnd() * 7), N = 3 + 2 * Math.floor(rnd() * 14), seats = Array.from({ length: n }, () => Math.floor(rnd() * 9)); let tot = seats.reduce((a, b) => a + b, 0); if (!tot) continue;
  const list = seats.map((s, i) => ({ cod: 'k' + i, seats: s })), got = majorities(list, N), M = mayoria(N), want = new Set(), reps = list.filter(s => s.seats > 0);
  for (let mask = 1; mask < (1 << reps.length); mask++) { const m = reps.filter((_, i) => mask & (1 << i)), sum = m.reduce((a, s) => a + s.seats, 0); if (m.length >= 2 && sum >= M && m.every(s => sum - s.seats < M)) want.add(m.map(s => s.cod).sort().join('+')); }
  assert.deepEqual(new Set(got.combos.map(c => c.members.map(m => m.cod).sort().join('+'))), want); }
console.log('OK mayorías: combinaciones mínimas = enumeración exhaustiva');
// análisis completo de Burgos
const bu2 = JSON.parse(fs.readFileSync('data/municipales-2023/res/09.json')).muni['09059'], an = analysis(Object.entries(bu2.off).map(([cod, [votos, conc]]) => ({ cod, votos, conc })), bu2.t[3] + bu2.t[1], bu2.t[4]);
assert.equal(an.maj.M, 14); assert.equal(an.rows[0].calc, 12); assert.ok(an.closest.length === 5 && an.closest[0].need <= an.closest[1].need); assert.ok(an.narrow.length > 0 && an.narrow[0].margin.x <= an.narrow.at(-1).margin.x);
console.log('OK análisis Burgos | más cerca de un concejal:', an.closest.slice(0, 3).map(r => r.cod + ':' + r.need).join(', '));
