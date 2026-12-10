// Diagnóstico › Voto y educación: lógica (js/votoeducacion.js, núcleo común con Voto y renta), Síntesis y la app completa con datos
// REALES (data/educacion/2023, módulos reales con DOM y Leaflet simulados). Uso: node tests/test_votoeducacion.mjs
import fs from 'node:fs'; import assert from 'node:assert/strict';
import { analyzeVE, IND_TXT } from '../js/votoeducacion.js'; import { analyzeVR, VCRIT } from '../js/votorenta.js'; import { regression } from '../js/cruce.js';
import * as ED from '../js/educacion.js'; import * as DG from '../js/diagnostico.js';

// ===== 1) Lógica =====
const t = (val, v1) => [1000, val, 0, 0, { '1': v1, '2': val - v1 }];   // sección: [censo, votos a candidaturas, blancos, nulos, {cand: votos}]
const mk = (n, f, g) => { const s = {}, d = {}, r = {}; for (let i = 0; i < n; i++) { const id = 'z' + String(i).padStart(2, '0'), tot = 400 + i * 10, sup = g(i, tot);
  s[id] = t(800, f(i)); d[id] = [[tot, tot - sup - 100 - 50, 100, 50, sup], i % 7 ? 'C' : 'P']; r[id] = [10000 + 100 * ED.pctOf(d[id], 'sup'), i % 7 ? 'C' : 'P']; } return { s, d, r }; };
const up = mk(30, i => 100 + i * 10, (i, tot) => Math.round(tot * (0.1 + i * 0.015)));
const A = analyzeVE({ secs: up.s, cods: ['1'], name: 'X', edu: { year: '2023', data: up.d }, ind: 'sup' });
assert.equal(A.cls, 'alta+'); assert.equal(A.long, 'X obtiene claramente mejores resultados en las secciones con mayor porcentaje de población con estudios superiores.');
// Mismo criterio que Voto y renta: con la misma ordenación de secciones, el % de voto, la r y los tercios coinciden
const B = analyzeVR({ secs: up.s, cods: ['1'], name: 'X', renta: { year: '2023', data: up.r } });
assert.deepEqual(A.points.map(p => [p.id, p.y, p.num, p.den]), B.points.map(p => [p.id, p.y, p.num, p.den]), 'mismo % de voto (votos ÷ válidos) que Voto y renta');
assert.ok(Math.abs(A.r - B.r) < 1e-9 && Math.abs(A.low.pct - B.low.pct) < 1e-9 && Math.abs(A.high.pct - B.high.pct) < 1e-9 && A.cls === B.cls, 'misma r, mismos tercios y misma clase');
assert.ok(Math.abs(A.r - regression(A.points.map(p => p.x), A.points.map(p => p.y)).r) < 1e-12, 'r de Pearson');
assert.equal(A.nP, 5); assert.equal(A.n, 30);
const P = analyzeVE({ secs: up.s, cods: ['1'], name: 'X', edu: { year: '2023', data: up.d }, ind: 'pri' });
assert.ok(P.points.every(p => Math.abs(p.x - ED.pctOf(up.d[p.id], 'pri')) < 1e-12), 'x = % con primaria o inferiores');
const Y = analyzeVE({ secs: up.s, cods: ['2'], name: 'Y', edu: { year: '2023', data: up.d }, ind: 'sup' });
assert.equal(Y.cls, 'baja+'); assert.equal(Y.long, 'Y obtiene claramente mejores resultados en las secciones con menor porcentaje de población con estudios superiores.', 'correlación negativa');
// Primaria o inferiores en sentido positivo
{ const q = mk(30, i => 100 + i * 10, () => 0); for (const [id, e] of Object.entries(q.d)) { const i = +id.slice(1), tot = e[0][0], pri = Math.round(tot * (0.05 + i * 0.01)); q.d[id] = [[tot, pri, tot - pri - 20, 20, 0], 'C']; }
  const Q = analyzeVE({ secs: q.s, cods: ['1'], name: 'X', edu: { year: '2023', data: q.d }, ind: 'pri' });
  assert.match(Q.long, /^X obtiene (claramente )?mejores resultados en las secciones con mayor porcentaje de población con estudios de primaria o inferiores\.$/); }
// Sin relación, débil, pocas secciones
{ const flat = mk(30, i => [300, 310, 295, 305][i % 4], (i, tot) => Math.round(tot * (0.1 + i * 0.015))), F = analyzeVE({ secs: flat.s, cods: ['1'], name: 'X', edu: { year: '2023', data: flat.d } });
  assert.ok(['nula', 'debil'].includes(F.cls)); assert.ok(F.cls === 'nula' ? F.long.startsWith('No se observa una relación clara') : F.long.includes('es débil'), F.long); assert.ok(!/mejores resultados/.test(F.long)); }
assert.ok(analyzeVE({ secs: up.s, cods: ['1'], name: 'X', edu: { year: '2023', data: up.d } }).quant.includes('menor porcentaje de población con estudios superiores (hasta '));
{ const few = {}, fd = {}; for (const id of Object.keys(up.s).slice(0, 9)) { few[id] = up.s[id]; fd[id] = up.d[id]; }
  const F = analyzeVE({ secs: few, cods: ['1'], name: 'X', edu: { year: '2023', data: fd } }); assert.equal(F.na, 'pocas'); assert.match(F.long, /Solo hay 9 secciones con dato educativo válido.*no hay datos suficientes/); assert.ok(!F.cls); }
// Ausentes: N, S, recuentos inválidos y sin entrada quedan fuera; nunca como cero
{ const d = { ...up.d, z00: [null, 'N'], z01: [null, 'S'], z02: [[0, 0, 0, 0, 0], 'C'] }; delete d.z03;
  const N = analyzeVE({ secs: up.s, cods: ['1'], name: 'X', edu: { year: '2023', data: d } });
  assert.equal(N.n, 26); assert.deepEqual(N.fuera, { N: 1, S: 1, X: 2 }); assert.ok(!N.points.some(p => ['z00', 'z01', 'z02', 'z03'].includes(p.id)), 'N, S, recuentos inválidos y sin entrada: fuera del análisis, nunca como cero'); }
// Sin año (otras convocatorias) y sin fichero
{ const S0 = analyzeVE({ secs: up.s, cods: ['1'], name: 'X', edu: { year: null } }); assert.equal(S0.na, 'sin-educacion'); assert.match(S0.long, /^No existen datos educativos para esta convocatoria/); assert.equal(S0.n, 0);
  assert.equal(analyzeVE({ secs: up.s, cods: ['1'], name: 'X', edu: { year: '2023', data: null } }).na, 'sin-fichero'); }
assert.deepEqual(Object.keys(IND_TXT), ['sup', 'pri']);
console.log('OK lógica: mismo criterio que Voto y renta, Pearson, signo, primaria, sin relación/débil, pocas secciones, ausentes fuera, sin datos');

// ===== 2) Diagnóstico y Síntesis (datos reales de Mérida, municipales 2023) =====
const res = JSON.parse(fs.readFileSync('data/municipales-2023/res/06.json')), m = res.muni['06083'], E06 = JSON.parse(fs.readFileSync('data/educacion/2023/06.json')).s;
const cods = Object.keys(m.off), base = { m, cands: res.cands, groupOf: () => null, groups: [], secLabel: id => id };
const R1 = DG.diagnose({ ...base, cod: cods[0], educacion: { year: '2023', data: E06, ind: 'sup' } });
const it = R1.SYN.items.find(i => i.id === 'educacion'); assert.ok(it && it.it[0].startsWith(R1.VE.short), 'Síntesis: misma conclusión breve que Voto y educación');
const conE = Object.keys(m.s).filter(id => ED.pctOf(E06[id], 'sup') != null && m.s[id][1] + m.s[id][2] > 0).length; assert.equal(R1.VE.n, conE, 'n = secciones con resultados y dato educativo');
const R2 = DG.diagnose({ ...base, cod: cods[0], educacion: { year: '2023', data: E06, ind: 'pri' } }); assert.notEqual(R1.VE.r, R2.VE.r, 'el indicador cambia el análisis');
assert.notEqual(R2.SYN.items.find(i => i.id === 'educacion').ind[0], it.ind[0], 'la Síntesis cambia con el indicador');
const R0 = DG.diagnose({ ...base, cod: cods[0], educacion: { year: null, data: null, ind: 'sup' } }); assert.ok(R0.SYN.items.find(i => i.id === 'educacion').obs[0].includes('no tiene datos educativos'));
assert.ok(!DG.diagnose({ ...base, cod: cods[0] }).SYN.items.some(i => i.id === 'educacion'), 'sin parámetro educativo: la Síntesis no cambia');
console.log('OK Diagnóstico y Síntesis con datos reales', { n: R1.VE.n, r: +R1.VE.r.toFixed(3), cls: R1.VE.cls });

// ===== 3) App completa =====
const BASE = 'https://usuario.github.io/atlas/', els = {}, rec = { layers: [], legend: { innerHTML: '', hidden: true } };
const el = k => els[k] ??= { innerHTML: '', value: '', hidden: false, dataset: {}, style: {}, checked: true };
const mkLS = () => { const mm = new Map(); return { getItem: k => mm.has(k) ? mm.get(k) : null, setItem: (k, v) => mm.set(k, String(v)) }; };
globalThis.localStorage = mkLS(); globalThis.location = { protocol: 'https:', href: BASE + 'index.html' };
globalThis.fetch = async u => { const f = new URL(u, location.href).pathname.slice(7), ok = fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(f)) }; };
globalThis.document = { querySelector: s => el(s), getElementById: s => el('#' + s), body: { dataset: {} } }; globalThis.window = { addEventListener() {} };
globalThis.L = { map: () => ({ setView() { return this; }, fitBounds() {}, removeLayer() {}, invalidateSize() {} }), tileLayer: () => ({ addTo() { return this; } }), control: () => ({ addTo() { this.onAdd(); return this; } }), DomUtil: { create: () => rec.legend },
  geoJSON: (fc, o) => { const ls = fc.features.map(f => { const l = { f, feature: f, bindTooltip(fn) { this.tip = fn; }, bindPopup(fn) { this.pop = fn; }, on() {}, setStyle() {}, getBounds() { return f.properties.id; }, openPopup() {} }; o.onEachFeature(f, l); l.style = o.style(f); return l; }); rec.layers = ls; return { addTo() { return this; }, getBounds() {}, resetStyle() {}, eachLayer(fn) { ls.forEach(fn); }, setStyle(fn) { ls.forEach(l => l.style = fn(l.f)); } }; } };
globalThis.ResizeObserver = class { observe() {} };
const errors = []; const oerr = console.error; console.error = (...a) => { errors.push(a.join(' ')); oerr(...a); };
const tick = (ms = 400) => new Promise(r => setTimeout(r, ms)), pick = async c => { els['#results'].onclick({ target: { closest: () => ({ dataset: { m: c } }) } }); await tick(); };
const page = v => els['.main-nav'].onclick({ target: { closest: () => ({ dataset: { view: v } }) } }), dxSub = async k => { els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: k } }) } }); await tick(); };
const elec = async v => { els['#elec'].value = v; await els['#elec'].onchange({ target: { value: v } }); await tick(); };
const dxh = () => els['#dx'].innerHTML, concl = () => (dxh().match(/data-ve="concl"[^>]*>([^<]+)</) || [])[1];
const cand = c => els['#dxnav'].onchange({ target: { id: 'dxCand', value: c } }), indSel = async v => { els['#dx'].onchange({ target: { id: 'veInd', value: v, dataset: {} } }); await tick(); };
await import('../js/main.js'); await tick();
await pick('06083'); page('diagnostico'); await tick(); assert.ok(els['#dxnav'].innerHTML.includes('data-dxsub="votoeducacion"') && els['#dxnav'].innerHTML.includes('Voto y educación'), 'pestaña Voto y educación');
assert.ok(els['#dxnav'].innerHTML.indexOf('votorenta') < els['#dxnav'].innerHTML.indexOf('votoeducacion'), 'después de Voto y renta');
await dxSub('votoeducacion'); assert.equal(els['#dx'].hidden, false); assert.equal(els['main'].hidden, false, 'usa el mapa');
assert.ok(dxh().includes('id="veInd"') && dxh().includes('r de Pearson') && dxh().includes('falacia ecológica') && dxh().includes('15 y más años') && dxh().includes('estructura de edad'), 'selector, medida, avisos');
const cod0 = els['#dxnav'].innerHTML.match(/<option value="(\d+)" selected/)[1], RV = DG.diagnose({ ...base, cod: cod0, educacion: { year: '2023', data: E06, ind: 'sup' } }).VE;
assert.equal(+dxh().match(/data-ve="n">(\d+)/)[1], RV.n, 'número de secciones'); assert.equal((dxh().match(/<circle/g) || []).length, RV.n, 'un punto por sección'); assert.equal(concl(), RV.long.replace(/&/g, '&amp;'));
assert.ok(rec.legend.innerHTML.includes('estudios superiores'), 'mapa del indicador');
const c1 = concl(); await indSel('pri'); assert.ok(rec.legend.innerHTML.includes('primaria o inferiores') && dxh().includes('value="pri" selected'), 'cambio de indicador: mapa y selector');
const RP = DG.diagnose({ ...base, cod: cod0, educacion: { year: '2023', data: E06, ind: 'pri' } }).VE; assert.equal(concl(), RP.long.replace(/&/g, '&amp;'), 'conclusión del nuevo indicador');
assert.ok(dxh().includes('class="warn">⚠ Por sección el INE no publica la edad'), 'aviso de edad destacado con primaria o inferiores');
const other = Object.keys(m.off).find(c => { cand(c); return concl() !== RP.long; }); assert.ok(other, 'la conclusión cambia con la candidatura');
await dxSub('sintesis'); assert.ok(dxh().includes('¿Cómo se relaciona su voto con el nivel educativo de las secciones?') && dxh().includes('primaria o inferiores'), 'Síntesis con el indicador elegido');
const syn1 = dxh(); cand(cod0); await tick(); assert.notEqual(dxh(), syn1, 'Síntesis se actualiza con la candidatura'); await indSel('sup'); await dxSub('sintesis'); assert.ok(dxh().includes('Población con estudios superiores (% de la población de 15 y más años)'), 'Síntesis se actualiza con el indicador');
await dxSub('votoeducacion'); assert.ok(rec.legend.innerHTML.includes('estudios superiores'));
const L = rec.layers.find(l => l.f.properties.id === '0608301004'); assert.ok(L.pop().includes('Nivel educativo de las personas') && !L.pop().includes('Renta neta'), 'ficha en Voto y educación: solo educación');
// Generales 2023: también; 2019 y 2011: mensaje claro, sin puntos ni conclusión
await elec('generales-2023'); await pick('06083'); await tick(); assert.ok(dxh().includes('Voto y educación') && (dxh().match(/<circle/g) || []).length > 10, 'generales 2023 con análisis');
for (const e of ['municipales-2019', 'generales-2019-11', 'municipales-2011']) { await elec(e); await pick('06083'); await tick();
  assert.ok(dxh().includes('No existen datos educativos para esta convocatoria') && !(dxh().match(/<circle/g) || []).length && !/mejores resultados/.test(dxh()), e + ': sin datos educativos');
  assert.ok(rec.legend.innerHTML.includes('Sin datos educativos'), e + ': mapa sin datos'); }
await dxSub('sintesis'); assert.ok(dxh().includes('Esta convocatoria no tiene datos educativos'), 'Síntesis 2011: sin datos educativos');
await dxSub('votorenta'); assert.ok(dxh().includes('Voto y renta') && rec.legend.innerHTML.includes('Renta'), 'Voto y renta sigue igual');
assert.deepEqual(errors, [], 'sin errores');
console.log('OK app: pestaña, gráfico, n, indicador, candidatura, Síntesis, mapa, ficha, convocatorias sin datos, Voto y renta intacto\ntest_votoeducacion: todo OK');
