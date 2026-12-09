// Evolución entre convocatorias (js/evolucion.js) con datos reales 2019 y 2023. Uso: node tests/test_evolucion.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../js/evolucion.js'; import { totals, pct, votesOf, sumSections } from '../js/calc.js';
const J = p => JSON.parse(fs.readFileSync(p)), P = 'data/comparabilidad/municipales-2019__municipales-2023';
assert.deepEqual(E.pairOf('municipales-2023', 'municipales-2019'), ['municipales-2019', 'municipales-2023'], 'pareja: antigua → reciente');
// 1) todas las tablas: niveles coherentes con los umbrales; una sección reciente no puede tener dos parejas
let n = 0;
for (const pair of fs.readdirSync('data/comparabilidad').filter(p => fs.statSync('data/comparabilidad/' + p).isDirectory())) { const PP = 'data/comparabilidad/' + pair; let m = 0; const used = new Set();
  for (const f of fs.readdirSync(PP).filter(f => /^\d\d\.json$/.test(f))) for (const [k, [o, iou, lv, why]] of Object.entries(J(`${PP}/${f}`))) { m++;
    if (why === 'A') { assert.equal(lv, 'N', 'alerta de alineación (2007) => no comparable ' + k); continue; }   // conserva su IoU/pareja solo como información
    if (lv === 'C') assert.ok(iou >= 0.98 && o); else if (lv === 'P') assert.ok(iou >= 0.95 && iou < 0.98 && o); else assert.ok(o === null && (iou === null || iou < 0.95), k);
    if (o) { assert.ok(!used.has(o), 'pareja única ' + o); used.add(o); } }
  const R = J(`${PP}/resumen.json`); assert.equal(m, R.secciones_a, pair); assert.equal(R.comparables + R.cautela + R.no_comparables, m); if (pair === 'municipales-2019__municipales-2023') n = m; }
// 2) índice en ambos sentidos
const t09 = J(`${P}/09.json`), iOld = E.matchIndex(t09, true), iNew = E.matchIndex(t09, false);
for (const [k, m] of Object.entries(iOld)) if (m.lvl !== 'N') assert.equal(iNew[m.other].other, k, 'inversa');
assert.equal(E.matchOf(iNew, '09999999999').lvl, 'N', 'sección desconocida: no comparable');
// 3) Burgos: variaciones = cálculo directo; no comparables sin variación
const m19 = J('data/municipales-2019/res/09.json').muni['09059'], m23 = J('data/municipales-2023/res/09.json').muni['09059'];
const top = m => Object.entries(m.off).sort((a, b) => b[1][0] - a[1][0])[0][0];
const ctx = { idx: iNew, curSecs: m23.s, refSecs: m19.s, curCods: [top(m23)], refCods: [top(m19)], viewIsOld: false };
let c = { C: 0, P: 0, N: 0 }, checked = 0;
for (const id of Object.keys(m23.s)) { const x = E.sectionDelta(id, ctx, 'sel'); c[x.lvl]++;
  if (x.lvl === 'N') { assert.equal(x.d, null, 'no comparable: sin variación'); continue; }
  const a = m23.s[id], b = m19.s[x.other]; if (!b) { assert.equal(x.d, null); continue; }
  const exp = pct(votesOf(a, ctx.curCods), totals(a).validos) - pct(votesOf(b, ctx.refCods), totals(b).validos);
  assert.ok(Math.abs(x.d - exp) < 1e-9); checked++;
  const y = E.sectionDelta(x.other, { ...ctx, idx: iOld, curSecs: m19.s, refSecs: m23.s, curCods: ctx.refCods, refCods: ctx.curCods, viewIsOld: true }, 'sel');
  assert.ok(Math.abs(y.d - x.d) < 1e-9, 'misma variación (reciente − antigua) desde cualquiera de los dos años'); }
// 4) fila municipal: suma de mesas y concejales oficiales; <250 excluido; ausente = no disponible
const r = E.muniRow({ id: 'municipales-2019', label: '2019', muni: m19, cods: [top(m19)] }), b = sumSections(m19.s);
assert.equal(r.votos, b[4][top(m19)]); assert.equal(r.conc, m19.off[top(m19)][1]);
assert.ok(E.muniRow({ id: 'x', label: 'x', muni: { small: 1 }, cods: [] }).na.includes('250')); assert.ok(E.muniRow({ id: 'x', label: 'x', muni: null, cods: [] }).na.includes('no disponibles'));
assert.equal(E.muniDelta(r, E.muniRow({ id: 'x', label: 'x', muni: null, cods: [] })), null, 'sin variación si falta un año');
console.log(`OK evolución: ${n} secciones 2019 en la tabla · Burgos 2023→2019: ${JSON.stringify(c)}, ${checked} variaciones contrastadas`);
