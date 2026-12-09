// Pruebas del Diagnóstico (js/diagnostico.js y js/diagnostico_view.js) con datos reales y cálculos independientes.
// Uso: node tests/test_diagnostico.mjs            (añade --todos para recorrer todos los municipios de todas las convocatorias)
import fs from 'node:fs'; import assert from 'node:assert/strict';
import * as D from '../js/diagnostico.js'; import * as V from '../js/diagnostico_view.js'; import { secLabel } from '../js/ui.js';
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);
const load = (e, p) => JSON.parse(fs.readFileSync(`data/${e}/res/${p}.json`));
const GROUPS = [{ id: 'izq', name: 'Izquierdas' }, { id: 'der', name: 'Derechas' }, { id: 'na', name: 'No alineadas' }];
const gOf = s => ['PSOE'].includes(s) || /PODEMOS|IU\b|IU-|EQUO/.test(s) ? 'izq' : ['PP', 'VOX', 'CS'].includes(s) ? 'der' : null;
const diag = (m, cands, cod, o = {}) => D.diagnose({ m, cands, cod, groupOf: gOf, groups: GROUPS, secLabel, ...o });

// ---------- Burgos 2023, PODEMOS-IU-AV: todo recalculado a mano
const r09 = load('municipales-2023', '09'), bur = r09.muni['09059'], cod = Object.keys(bur.off).find(c => r09.cands[c] === 'PODEMOS-IU-AV');
const R = diag(bur, r09.cands, cod), validos = bur.t[3] + bur.t[1], vo = bur.off[cod][0];
// 1 · situación (totales oficiales)
assert.equal(R.SIT.sel.votos, vo); near(R.SIT.sel.pct, vo / validos * 100);
assert.equal(R.SIT.rank, Object.values(bur.off).filter(([v]) => v > vo).length + 1);
for (const o of R.SIT.others) { assert.equal(o.dv, vo - bur.off[o.cod][0]); near(o.dp, (vo - bur.off[o.cod][0]) / validos * 100); }
const izq = Object.keys(bur.off).filter(c => gOf(r09.cands[c]) === 'izq'), vIzq = izq.reduce((a, c) => a + bur.off[c][0], 0);
near(R.SIT.bloque.share, vo / vIzq * 100); assert.equal(R.SIT.bloque.n, izq.length);
console.log(`OK situación: ${R.SIT.rank}.ª de ${R.SIT.n}, ${vo} votos, ${R.SIT.bloque.share.toFixed(2)} % de su bloque`);
// 2 · secciones: media, desviación típica ponderada, z y clasificación
const secs = Object.entries(bur.s).filter(([, s]) => s[3] + s[1] > 0), P = secs.map(([id, s]) => ({ id, v: s[4][cod] || 0, w: s[3] + s[1] }));
const V0 = P.reduce((a, x) => a + x.v, 0), W = P.reduce((a, x) => a + x.w, 0), pm = V0 / W * 100;
const sd = Math.sqrt(P.reduce((a, x) => a + x.w * (x.v / x.w * 100 - pm) ** 2, 0) / W);
near(R.SX.pm, pm); near(R.SX.sd, sd, 1e-9); assert.equal(R.SX.n, P.length);
near(P.reduce((a, x) => a + x.w * x.v / x.w * 100, 0) / W, pm, 1e-9);   // la media municipal es la media ponderada de los % de sección
for (const x of P) { const r = R.SX.rows.find(q => q.id === x.id), z = (x.v / x.w * 100 - pm) / sd; near(r.z, z, 1e-9);
  assert.equal(r.cat, z >= 1 ? 'fd' : z <= -1 ? 'dd' : x.v * W > x.w * V0 ? 'enc' : x.v * W < x.w * V0 ? 'deb' : 'med'); }
assert.equal(Object.values(R.SX.counts).reduce((a, b) => a + b, 0), R.SX.n, 'cada sección en una sola categoría');
assert.ok(R.SX.fuertes.every((r, i, a) => r.cat === 'fd' && (!i || a[i - 1].pct >= r.pct)), 'fuertes ordenadas de mayor a menor %');
assert.ok(R.SX.debiles.every((r, i, a) => r.cat === 'dd' && (!i || a[i - 1].pct <= r.pct)), 'débiles ordenadas de menor a mayor %');
console.log(`OK fortalezas y debilidades: media ${pm.toFixed(3)} %, desviación típica ${sd.toFixed(3)} p., ${JSON.stringify(R.SX.counts)}`);
// 3 · implantación
const half = vals => { const v = vals.filter(x => x > 0).sort((a, b) => b - a), T = v.reduce((a, b) => a + b, 0); let acc = 0; for (let i = 0; i < v.length; i++) { acc += v[i]; if (2 * acc >= T) return i + 1; } };
assert.equal(R.IMP.half, half(P.map(x => x.v))); assert.equal(R.IMP.halfRef, half(P.map(x => x.w)));
near(R.IMP.cv, sd / pm, 1e-12);
const dsum = R.IMP.dists.reduce((a, d) => a + d.v, 0); assert.equal(dsum, V0, 'los distritos suman los votos'); near(R.IMP.dists.reduce((a, d) => a + d.peso, 0), 100, 1e-9);
assert.equal(D.halfCount([5, 3, 2]), 1); assert.equal(D.halfCount([3, 3, 2, 2]), 2); assert.equal(D.halfCount([0, 0]), null);
console.log(`OK implantación: CV ${R.IMP.cv.toFixed(3)}, mitad de sus votos en ${R.IMP.half} secciones (electorado: ${R.IMP.halfRef}), ${R.IMP.dists.length} distritos`);
// 4 · competitividad
const C = R.COMP; assert.equal(C.nearest.cod, R.SIT.others.reduce((b, o) => Math.abs(o.dp) < Math.abs(b.dp) ? o : b).cod);
assert.equal(Object.values(C.ranks.dist).reduce((a, b) => a + b, 0), P.length);
const M = C.R, rv = C.rival; near(M.dm, (V0 - secs.reduce((a, [, s]) => a + (s[4][rv] || 0), 0)) / W * 100, 1e-9);
for (const r of M.rows) { const s = bur.s[r.id]; near(r.d, ((s[4][cod] || 0) - (s[4][rv] || 0)) / (s[3] + s[1]) * 100); assert.equal(r.near, Math.abs(r.d) <= D.CRIT.thr); }
assert.equal(M.ahead + M.behind + M.tie, M.n); assert.ok(M.muchAhead.every(r => r.d < 0 && r.z <= -1));
const M2 = D.rivalRows(bur.s, cod, rv, D.CRIT, 1); assert.ok(M2.near.length <= M.near.length && M2.near.every(r => Math.abs(r.d) <= 1), 'margen de proximidad ajustable');
for (const a of C.terr) assert.ok(a.above + a.below <= a.n);
assert.ok(C.lead.every(r => r.gap > 0) && C.lead.every((r, i, a) => !i || a[i - 1].gap >= r.gap));
console.log(`OK competitividad: más próxima ${C.nearest.siglas} (${C.nearest.dp.toFixed(2)} p.), competidora directa más frecuente ${C.terr[0].siglas}, ${M.near.length} secciones a ≤ ${D.CRIT.thr} p.`);
// 5 · síntesis: preguntas, separación dato / indicador / interpretación, sin causalidad
const Y = R.SYN; assert.deepEqual(Y.items.map(i => i.id), ['posicion', 'fortalezas', 'debilidades', 'distribucion', 'proximidad']);
for (const it of Y.items) assert.ok(it.obs.length && it.ind.length && it.it.length, 'cada respuesta tiene dato, indicador e interpretación: ' + it.id);
const txt = JSON.stringify(Y); assert.ok(!/porque|debido a|provoca|se explica por|transfier/i.test(txt), 'sin afirmaciones causales ni de transferencia');
assert.ok(!/concejal|D'Hondt|escaño|barrera/.test(txt), 'la síntesis no habla de concejales');
near(R.PA.r, (() => { const xs = [], ys = []; for (const [, s] of secs) { xs.push((s[1] + s[2] + s[3]) / s[0] * 100); ys.push((s[4][cod] || 0) / (s[3] + s[1]) * 100); } const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; let a = 0, b = 0, c = 0; xs.forEach((x, i) => { a += (x - mx) * (ys[i] - my); b += (x - mx) ** 2; c += (ys[i] - my) ** 2; }); return a / Math.sqrt(b * c); })(), 1e-9);
console.log('OK síntesis:', Y.items.length, 'preguntas,', Y.att.length, 'aspectos señalados');

// ---------- Interfaz: cada subapartado se pinta sin «NaN»/«undefined» y sin concejales
const S = { muni: bur, cands: r09.cands, provName: 'Burgos', elLabel: 'Municipales 2023', info: {}, dx: { sub: 'situacion', cod, thr: 5, cat: '', dist: '', sort: { k: 'pct', dir: -1 }, all: false } };
for (const sub of ['situacion', 'fortalezas', 'competitividad', 'sintesis']) {
  S.dx.sub = sub; const h = V.html(S, R); assert.ok(h.length > 1500, sub); assert.ok(!/NaN|undefined|Infinity|\[object/.test(h), 'valores ausentes bien formateados en ' + sub);
  assert.ok(!/D'Hondt|D&#39;Hondt|escaño|barrera/.test(h), 'sin D\'Hondt ni escaños en ' + sub);
  assert.ok(!(h.match(/concejal/gi) || []).length || /no calcula concejales|no aparecen concejales/.test(h), 'concejales solo en el aviso de ' + sub);
  assert.ok(!Object.keys(bur.s).some(id => h.includes('>' + id + '<')), 'sin códigos CUSEC visibles en ' + sub);
}
S.dx.sub = 'fortalezas'; S.dx.cat = 'fd'; let h = V.html(S, R); assert.equal((h.match(/<tr data-dxsec/g) || []).length, 10 + 5 + 5 + R.SX.counts.fd + Math.min(10, R.SX.debiles.length), 'filtro por clasificación');
S.dx.cat = ''; S.dx.sort = { k: 'v', dir: -1 }; h = V.html(S, R); const tb = h.slice(h.indexOf('dx-sec')); const first = tb.match(/data-dxsec="(\d+)"/)[1]; assert.equal(first, [...P].sort((a, b) => b.v - a.v)[0].id, 'tabla ordenable por votos');
S.dx.dist = '01'; h = V.html(S, R); assert.equal((h.slice(h.indexOf('dx-sec')).match(/<tr data-dxsec/g) || []).length, R.SX.rows.filter(r => r.dist === '01').length, 'filtro por distrito');
console.log('OK interfaz: cuatro subapartados, tabla ordenable y filtrable, sin concejales ni códigos internos');

// ---------- Sin bloque asignado, municipio pequeño y candidatura sin votos en secciones
{ const R2 = D.diagnose({ m: bur, cands: r09.cands, cod, groupOf: () => null, groups: GROUPS, secLabel }); assert.equal(R2.SIT.bloque, null); assert.equal(R2.SIT.assigned, false);
  S.dx.sub = 'situacion'; S.dx.dist = ''; assert.ok(V.html(S, R2).includes('este indicador no se calcula'), 'bloque: se indica que no se calcula'); }
{ const small = Object.values(r09.muni).find(m => m.small); assert.ok(V.html({ ...S, muni: small }, null).includes('menos de 250 habitantes')); }
console.log('OK casos límite');

// ---------- Evolución: series con selección manual por convocatoria (js/diag_evolucion.js)
{ const EV = await import('../js/diag_evolucion.js'), Y = [2007, 2011, 2015, 2019, 2023], id = y => 'municipales-' + y, RR = Object.fromEntries(Y.map(y => [y, load(id(y), '09')]));
  const ent = (y, re) => { const r = RR[y], m = r.muni['09059'], c = re ? Object.keys(m.off).find(k => re.test(r.cands[k])) : null; return { id: id(y), label: 'Municipales ' + y, muni: m, cands: r.cands, names: r.names, cod: c || '' }; };
  const es = [ent(2007, /^IU/), ent(2011, /^IU/), ent(2015, null), ent(2019, /^PODEMOS$/), ent(2023, /^PODEMOS-IU-AV$/)];
  const mp = es.map(EV.muniPoint);
  for (const p of mp.filter(p => p.ok)) { const m = RR[p.year].muni['09059']; let v = 0, w = 0; for (const s of Object.values(m.s)) { v += s[4][p.cod] || 0; w += s[3] + s[1]; } assert.equal(p.votos, v); near(p.pct, v / w * 100); }
  assert.equal(mp[2].ok, false); assert.equal(mp[2].pct, undefined, 'sin selección: sin valor (no 0)');
  assert.ok(new Set(mp.filter(p => p.ok).map(p => p.siglas)).size === 4, 'una candidatura distinta por año');
  // secciones: nivel = tabla de comparabilidad directa entre la convocatoria vista (2023) y cada una
  for (const e of es) e.idx = e.id === id(2023) ? null : EV.corrIndex(id(2023), e.id, JSON.parse(fs.readFileSync(`data/comparabilidad/${e.id}__${id(2023)}/09.json`)));
  let nC = 0, nP = 0, nN = 0;
  for (const sid of Object.keys(bur.s)) for (const e of es.filter(e => e.id !== id(2023) && e.cod)) {
    const T = JSON.parse(fs.readFileSync(`data/comparabilidad/${e.id}__${id(2023)}/09.json`)), hit = Object.entries(T).find(([, [o, , l]]) => o === sid && l !== 'N');
    const p = EV.sectionPoint(e, sid, id(2023), bur, e.idx);
    if (!hit) { assert.equal(p.ok, false); assert.equal(p.pct, undefined); nN++; continue; }
    const s = e.muni.s[hit[0]]; assert.equal(p.lvl, hit[1][2]); assert.equal(p.other, hit[0]); if (s) { near(p.pct, (s[4][e.cod] || 0) / (s[3] + s[1]) * 100); p.lvl === 'C' ? nC++ : nP++; }
  }
  assert.ok(nC > 0 && nP > 0 && nN > 0);
  // reglas de la lectura automática (series sintéticas)
  const sp = (y, pct, extra = {}) => ({ year: y, label: '' + y, ok: true, lvl: 'self', pct, votos: pct * 100, siglas: 'A', ...extra });
  assert.match(EV.interpret([sp(2011, 10), sp(2015, 10.5)], 'Municipio').it[0], /^Estabilidad/);
  assert.match(EV.interpret([sp(2011, 10), sp(2015, 14)], 'Municipio').it.join(' '), /Crecimiento.*Cambios importantes.*2011→2015 \+4,00 p\./);
  assert.match(EV.interpret([sp(2011, 10), sp(2015, 6), sp(2019, 9)], 'Municipio').it.join(' '), /Retroceso.*Recuperación tras una caída: baja 4,00 puntos en 2011→2015 y sube 3,00 puntos en 2015→2019/);
  assert.match(EV.interpret([sp(2011, 10), { year: 2015, label: '2015', ok: false, why: 'Sin candidatura seleccionada.' }], 'Sección').it[0], /No hay al menos dos convocatorias/);
  assert.match(EV.interpret([sp(2011, 10, { lvl: 'P' }), sp(2015, 10, { siglas: 'B' })], 'Sección').it.join(' '), /denominaciones distintas \(A, B\).*Con cautela: en 2011/);
  // v15 · varias series: mismas funciones que la principal; eje temporal preparado para otras arenas
  assert.equal(EV.timeOf({ id: 'municipales-2019' }), 2019); assert.ok(EV.timeOf({ id: 'generales-2019-04' }) < EV.timeOf({ id: 'generales-2019-11' }), 'dos convocatorias del mismo año, ordenadas por mes');
  assert.ok(Math.abs(EV.timeOf({ id: 'x', date: '2019-11-10' }) - (2019 + 10 / 12)) < 1e-9, 'fecha de elections.json');
  const ps = EV.seriesPoints(es, i => es.find(e => e.id === i).cod, 'muni'); assert.deepEqual(ps.map(p => [p.ok, p.pct]), mp.map(p => [p.ok, p.pct]), 'seriesPoints = muniPoint');
  const cs = EV.seriesPoints(es, () => '', 'muni'); assert.ok(cs.every(p => !p.ok && p.pct === undefined), 'serie sin selección: todo n/d, nunca 0');
  assert.match(EV.compareRead([sp(2011, 10), sp(2015, 12)].map(p => ({ ...p, id: p.label, xl: p.label, t: p.year })), [sp(2011, 15), sp(2015, 13)].map(p => ({ ...p, id: p.label, xl: p.label, t: p.year })), 'A', 'B').it[0], /se reduce en 4,00 puntos/);
  assert.match(EV.compareRead([sp(2011, 10)].map(p => ({ ...p, id: 'a', t: 2011 })), [{ id: 'a', ok: false }], 'A', 'B').it[0], /no coinciden con datos/);
  console.log(`OK Evolución: porcentajes municipales = suma de mesas, secciones según la tabla de comparabilidad (${nC} C, ${nP} P, ${nN} sin correspondencia), lectura automática`); }

// ---------- Recorrido completo (opcional): ningún municipio rompe el cálculo ni la interfaz
if (process.argv.includes('--todos')) {
  const els = JSON.parse(fs.readFileSync('data/elections.json')).elections; let n = 0, t0 = Date.now(), worst = 0;
  for (const e of els) for (const f of fs.readdirSync(`data/${e.id}/res`)) {
    const r = load(e.id, f.slice(0, 2));
    for (const m of Object.values(r.muni)) { if (m.small || !m.off || !Object.keys(m.off).length) continue;
      for (const c of Object.keys(m.off)) { const t = Date.now(), x = diag(m, r.cands, c); worst = Math.max(worst, Date.now() - t); n++;
        if (n % 7 === 0) for (const sub of ['situacion', 'fortalezas', 'competitividad', 'sintesis']) { const hh = V.html({ ...S, muni: m, cands: r.cands, dx: { ...S.dx, sub, cod: c } }, x); assert.ok(!/NaN|undefined|\[object/.test(hh), `${e.id} ${m.n} ${r.cands[c]} ${sub}`); } } }
  }
  console.log(`OK recorrido completo: ${n} diagnósticos (todas las candidaturas de todos los municipios y convocatorias) en ${((Date.now() - t0) / 1000).toFixed(0)} s; el más lento ${worst} ms`);
}
console.log('OK pruebas del Diagnóstico');
