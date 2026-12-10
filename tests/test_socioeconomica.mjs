// Socioeconómica (v20): funciones puras de js/renta.js, Voto y renta (js/votorenta.js) y la app completa (módulos REALES con DOM y
// Leaflet simulados, como tests/test_app.mjs). La renta es SIMULADA: tests/test_renta_pipeline.py genera, con valores FICTICIOS, los
// ficheros de Badajoz (06) para 2023 y 2019 en una carpeta temporal; aquí las peticiones a data/renta/ se sirven desde esa carpeta.
// Nada de esto se escribe en data/. Uso: node tests/test_socioeconomica.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process';
import * as RX from '../js/renta.js'; import * as X from '../js/cruce.js'; import { analyzeVR, classify } from '../js/votorenta.js';

// ===== 1) Funciones puras =====
assert.equal(RX.valueOf([12000.5, 'C']), 12000.5); assert.equal(RX.valueOf([11000, 'P']), 11000);
for (const e of [[null, 'N'], [null, 'A'], [null, 'S'], [0, 'C'], [-5, 'C'], [NaN, 'P'], [15000, 'N'], [15000, 'A'], undefined, null, [15000, 'Z']]) assert.equal(RX.valueOf(e), null, JSON.stringify(e) + ' → sin valor (nunca cero)');
assert.equal(RX.stateOf([null, 'A']), 'A'); assert.equal(RX.stateOf(undefined), null); assert.equal(RX.stateOf([1, 'Z']), null);
assert.equal(RX.ineCode([1, 'C', '0608304014'], '0608304013'), '0608304014'); assert.equal(RX.ineCode([1, 'C'], '0608304013'), null);
{ const s = RX.summary({ a: [10, 'C'], b: [30, 'P'], c: [null, 'N'], d: [null, 'A'], e: [null, 'S'], f: [20, 'C'] }, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert.deepEqual(s.n, { C: 2, P: 1, N: 1, A: 1, S: 1, X: 1 }); assert.equal(s.conValor, 3); assert.equal(s.min, 10); assert.equal(s.max, 30); assert.equal(s.mediana, 20); }
const ELS = JSON.parse(fs.readFileSync('data/elections.json')).elections;
assert.deepEqual(RX.years(ELS).map(y => y.year), ['2023', '2019', '2016', '2015'], 'años de renta: solo desde 2015 y con municipales o generales');
assert.deepEqual(RX.years(ELS).find(y => y.year === '2019').els.map(e => e.id), ['generales-2019-04', 'municipales-2019', 'generales-2019-11'], 'las tres convocatorias de 2019 comparten el año de renta');
assert.ok(!ELS.some(e => e.renta && e.renta !== e.date.slice(0, 4)), 'cada convocatoria usa la renta de su mismo año');
assert.ok(!ELS.some(e => e.renta && +e.renta < 2015), 'sin renta antes de 2015');
assert.equal(RX.electionFor('2019', ELS, 'municipales-2023', 'municipales'), 'municipales-2019'); assert.equal(RX.electionFor('2019', ELS, 'generales-2023', 'generales'), 'generales-2019-11', 'la más reciente del mismo tipo');
assert.equal(RX.electionFor('2016', ELS, 'municipales-2023', 'municipales'), 'generales-2016', 'sin municipales en 2016: la generales'); assert.equal(RX.electionFor('2023', ELS, 'generales-2023', 'generales'), 'generales-2023');
assert.equal(RX.electionFor('2011', ELS, 'municipales-2023', 'municipales'), null);
assert.match(RX.AVISO_EUROS, /^Los importes están expresados en euros corrientes de cada año\. No son directamente comparables entre distintos años, ya que no se ha aplicado ningún ajuste por inflación/);
console.log('OK funciones puras (estados, sin ceros, recuento, años y convocatorias vinculadas)');

// ===== 2) Voto y renta (sin interfaz): solo C y P, P marcada, N/A/S fuera, nunca cero; sin datos suficientes → sin conclusión =====
{ const t = (c, e) => [c, e, 0, 0, { '1': e }];   // sección: [censo, votos a candidaturas, blancos, nulos, {cand: votos}]
  const secs = { a: t(100, 50), b: t(100, 60), c: t(100, 70), d: t(100, 80), e: t(100, 90), f: t(100, 40) };
  const renta = { year: '2023', data: { a: [10000, 'C'], b: [12000, 'P'], c: [null, 'N'], d: [null, 'A'], e: [null, 'S'], f: [14000, 'C'] } };
  const V = analyzeVR({ secs, cods: ['1'], name: 'X', renta });
  assert.deepEqual([V.n, V.nC, V.nP, V.fuera], [3, 2, 1, { N: 1, A: 1, S: 1, X: 0 }]); assert.deepEqual(V.points.map(p => [p.id, p.x, p.st]), [['a', 10000, 'C'], ['b', 12000, 'P'], ['f', 14000, 'C']]);
  assert.equal(V.na, 'pocas'); assert.match(V.long, /no hay datos suficientes/); assert.ok(!/mejores|mayor en las secciones/.test(V.long + V.short), 'sin conclusión con pocas secciones');
  assert.equal(analyzeVR({ secs, cods: ['1'], name: 'X', renta: { year: '2016', data: null } }).na, 'sin-fichero'); assert.equal(analyzeVR({ secs, cods: ['1'], name: 'X', renta: { year: null } }).na, 'sin-renta');
  // 30 secciones sintéticas: voto creciente, decreciente y sin relación con la renta
  const mk = f => { const s = {}, d = {}; for (let i = 0; i < 30; i++) { const id = 'z' + String(i).padStart(2, '0'), v = f(i); s[id] = [1000, 1000, 0, 0, { '1': v, '2': 1000 - v }]; d[id] = [8000 + i * 300, i % 7 ? 'C' : 'P']; } return { s, d }; };
  const up = mk(i => 200 + i * 10), A = analyzeVR({ secs: up.s, cods: ['1'], name: 'X', renta: { year: '2023', data: up.d } }), B = analyzeVR({ secs: up.s, cods: ['2'], name: 'Y', renta: { year: '2023', data: up.d } });
  assert.equal(A.cls, 'alta+'); assert.match(A.long, /^X obtiene claramente mejores resultados en las secciones con mayor renta/); assert.match(A.quant, /tercio de secciones con menor renta.*24,5 %.*tercio con mayor renta.*44,5 %.*20,0 puntos más/);
  assert.equal(B.cls, 'baja+'); assert.match(B.long, /El apoyo a Y es claramente mayor en las secciones de menor renta/); assert.notEqual(A.short, B.short, 'la conclusión cambia con la candidatura');
  const flat = mk(i => [300, 310, 295, 305][i % 4]), F = analyzeVR({ secs: flat.s, cods: ['1'], name: 'X', renta: { year: '2023', data: flat.d } });
  assert.ok(['nula', 'debil'].includes(F.cls), F.cls); assert.ok(!/mejores|claramente/.test(F.long));
  assert.equal(classify(0.6, 0.4), 'pequena-alta', 'r alta pero diferencia < 1 punto: diferencia pequeña'); assert.equal(classify(0.6, -3), 'nula', 'tendencia y tercios en sentidos opuestos: sin conclusión'); assert.equal(classify(0.2, 5), 'debil'); assert.equal(classify(null, 5), 'nula');
  assert.equal(A.sens, 'igual'); assert.ok(A.points.every(p => p.x > 0 && Number.isFinite(p.y)));
  const P = analyzeVR({ secs: up.s, renta: { year: '2023', data: up.d }, measure: 'part' }); assert.equal(P.cls, 'nula', 'participación constante: sin relación');
  assert.ok(!X.KINDS.some(k => k[0] === 'renta'), 'la renta ya no es una variable de Cruces');
  console.log('OK Voto y renta: C/P, P marcada, N/A/S fuera, conclusiones, pocas secciones, diferencia pequeña'); }

// ===== 3) App completa con renta simulada =====
const FIX = fs.mkdtempSync(path.join(os.tmpdir(), 'sx_')); execFileSync('python3', ['tests/test_renta_pipeline.py', '--keep', FIX], { stdio: 'pipe' });
const BASE = 'https://usuario.github.io/atlas/', els = {}, rec = { layers: [], legend: { innerHTML: '', hidden: true } }, raw = [];
const el = k => els[k] ??= { innerHTML: '', value: '', hidden: false, dataset: {}, style: {}, checked: true };
const mkLS = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };
globalThis.localStorage = mkLS(); globalThis.location = { protocol: 'https:', href: BASE + 'index.html' };
globalThis.fetch = async u => { raw.push(u); const url = new URL(u, location.href); let f = url.pathname.slice(7); if (f.startsWith('data/renta/')) f = path.join(FIX, f.slice(5)); const ok = fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(f)) }; };
globalThis.document = { querySelector: s => el(s), getElementById: s => el('#' + s), body: { dataset: {} } }; globalThis.window = { addEventListener() {} };
globalThis.L = { map: () => ({ setView() { return this; }, fitBounds() {}, removeLayer() {}, invalidateSize() {} }), tileLayer: () => ({ addTo() { return this; } }), control: () => ({ addTo() { this.onAdd(); return this; } }), DomUtil: { create: () => rec.legend },
  geoJSON: (fc, o) => { const ls = fc.features.map(f => { const l = { f, feature: f, bindTooltip(fn) { this.tip = fn; }, bindPopup(fn) { this.pop = fn; }, on() {}, setStyle() {}, getBounds() { return f.properties.id; }, openPopup() {} }; o.onEachFeature(f, l); l.style = o.style(f); return l; }); rec.layers = ls; return { addTo() { return this; }, getBounds() {}, resetStyle() {}, eachLayer(fn) { ls.forEach(fn); }, setStyle(fn) { ls.forEach(l => l.style = fn(l.f)); } }; } };
globalThis.ResizeObserver = class { observe() {} };
const tick = (ms = 500) => new Promise(r => setTimeout(r, ms)), pick = m => { els['#results'].onclick({ target: { closest: () => ({ dataset: { m } }) } }); return tick(); };
const page = v => els['.main-nav'].onclick({ target: { closest: () => ({ dataset: { view: v } }) } }), dxSub = k => els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: k } }) } });
const layer = id => rec.layers.find(l => l.f.properties.id === id), sx = () => els['#sx'].innerHTML, year = async y => { els['#sx'].value = y; await els['#sx'].onchange({ target: { id: 'rxYear', value: y } }); await tick(); };
await import('../js/main.js'); await tick();
const R23 = JSON.parse(fs.readFileSync(path.join(FIX, 'renta/2023/06.json')));

// Sin datos de renta generados para la provincia vista (Burgos): mensaje, sin valores sustitutos
els['#q'].oninput({ target: { value: 'burgos' } }); await pick('09059'); page('socioeconomica'); await tick();
assert.equal(els['#sx'].hidden, false); assert.equal(els['main'].hidden, false, 'Socioeconómica usa el mapa'); for (const k of ['#hx', '#cx', '#dh', '#toolbar', '#dx']) assert.equal(els[k].hidden, true, k + ' oculto');
assert.ok(sx().includes('Año de renta') && sx().includes('2023 · ') && rec.legend.innerHTML.includes('Renta'), 'panel y leyenda de renta');
assert.ok(!/€/.test(rec.layers.map(l => l.tip()).join('')), 'Burgos sin fichero de renta: ningún importe');

// Mérida (06083), municipales 2023: C, C con otro código del INE, N, A y S
els['#q'].oninput({ target: { value: 'mérida' } }); await pick('06083'); await tick();
assert.ok(sx().includes('Mérida') && sx().includes('Secciones del municipio'), 'resumen del municipio');
const ids = rec.layers.map(l => l.f.properties.id), n = RX.summary(R23, ids).n;
for (const k of 'CPNAS') assert.ok(sx().includes(`lv-${k}">${k}</span> ${RX.ESTADOS[k]}</td><td class="r">${n[k]}<`), 'recuento ' + k + ' = ' + n[k]);
assert.deepEqual([n.N, n.A, n.S], [2, 2, 2], 'Mérida: 2 N, 2 A, 2 S');
assert.ok(sx().includes(RX.AVISO_EUROS) && sx().includes(RX.AVISO_ECOLOGICA) && sx().includes('INE') && sx().includes('Año de referencia: renta de 2023; secciones y población a 1 de enero de 2024'), 'fuente, año de referencia y avisos');
const lg = rec.legend.innerHTML; assert.ok(/ €/.test(lg) && /cautela/i.test(lg) && /correspondencia/i.test(lg) && /asignado/i.test(lg) && /Sin dato/i.test(lg), 'leyenda: tramos en euros + P, N, A, S');
const C1 = layer('0608301004'); assert.ok(C1.tip().includes(RX.euros(R23['0608301004'][0])) && C1.pop().includes('Renta directa') && C1.pop().includes('euros corrientes'.replace('euros', 'Euros')), 'C: valor y estado');
assert.ok(layer('0608304013').pop().includes('0608304014'), 'C con otro código: se indica la sección del INE');
for (const [id, st] of [['0608303010', 'N'], ['0608306008', 'N'], ['0608301001', 'A'], ['0608301003', 'A'], ['0608302001', 'S'], ['0608302002', 'S']]) {
  const L = layer(id); assert.ok(L.pop().includes('no disponible') && L.pop().includes(RX.ESTADOS[st]) && !/\d €/.test(L.pop()), id + ' ' + st + ': no disponible, sin importe');
  assert.ok(!/\d €/.test(L.tip()), id + ' sin importe en la etiqueta'); }
const fills = st => new Set(ids.filter(id => RX.stateOf(R23[id]) === st).map(id => layer(id).style.fillColor + '|' + (layer(id).style.dashArray || '')));
assert.ok(fills('C').size >= 3, 'escala con varios tonos'); for (const st of 'NAS') assert.ok(![...fills(st)].some(x => [...fills('C')].includes(x)), st + ' se distingue de C');
console.log('OK mapa de Mérida: recuento, leyenda, fichas y etiquetas', n);

// P: Fregenal de la Sierra (06050)
els['#q'].oninput({ target: { value: 'fregenal' } }); await pick('06050'); await tick();
const P1 = layer('0605002001'); assert.ok(P1.tip().includes('con cautela') && P1.pop().includes('Renta con cautela') && P1.pop().includes(RX.euros(R23['0605002001'][0])), 'P: valor con cautela');
assert.ok(P1.style.color !== layer(rec.layers.find(l => l !== P1).f.properties.id).style.color || P1.style.dashArray, 'P con borde distinto');
console.log('OK sección con cautela (P)');

// Año de renta → convocatoria: 2019 abre las municipales 2019 (mismo tipo); 2016 abre las generales 2016 (no generadas); 2023 vuelve
await year('2019'); assert.equal(els['#elec'].value, 'municipales-2019'); assert.ok(sx().includes('Municipales 2019') && sx().includes('renta de 2019'), 'año 2019');
assert.ok(rec.layers.some(l => /\d €/.test(l.tip())), 'renta 2019 en el mapa');
await year('2016'); assert.equal(els['#elec'].value, 'generales-2016'); assert.ok(sx().includes('todavía no se han generado') && !rec.layers.some(l => /\d €/.test(l.tip())), '2016 sin datos: no se sustituye por otro año');
await year('2023'); assert.equal(els['#elec'].value, 'generales-2023', 'vuelve a 2023 con el tipo actual (generales)');
els['#elec'].value = 'municipales-2011'; await els['#elec'].onchange({ target: { value: 'municipales-2011' } }); await tick();
assert.ok(sx().includes('no tiene datos de renta') && !rec.layers.some(l => /\d €/.test(l.tip())), '2011: sin renta (la serie empieza en 2015)');
els['#elec'].value = 'municipales-2023'; await els['#elec'].onchange({ target: { value: 'municipales-2023' } }); await tick();
console.log('OK selector de año vinculado a las convocatorias');

// Diagnóstico › Voto y renta (Mérida) y Cruces sin renta
els['#q'].oninput({ target: { value: 'mérida' } }); await pick('06083'); page('diagnostico'); dxSub('cruces'); await tick();
const cxh = () => els['#cx'].innerHTML; assert.ok(!cxh().includes('value="renta"') && !/Renta y/.test(cxh()), 'Cruces ya no tiene la renta');
dxSub('votorenta'); await tick(); const dxh = () => els['#dx'].innerHTML;
assert.equal(els['#dx'].hidden, false); assert.equal(els['main'].hidden, false, 'Voto y renta usa el mapa'); assert.ok(rec.legend.innerHTML.includes('Renta neta media'), 'mapa de renta');
const res06 = JSON.parse(fs.readFileSync('data/municipales-2023/res/06.json')).muni['06083'].s, conV = Object.keys(res06).filter(id => RX.valueOf(R23[id]) != null);
assert.equal(+dxh().match(/data-vr="n">(\d+)/)[1], conV.length, 'n = secciones con resultados y renta C/P'); assert.ok(conV.length < Object.keys(res06).length, 'N/A/S excluidas');
assert.ok(dxh().includes(RX.AVISO_ECOLOGICA) && /\d €/.test(dxh()) && dxh().includes('data-vr="concl"'), 'conclusión, euros y aviso');
assert.equal((dxh().match(/<circle/g) || []).length, conV.length, 'un punto por sección con renta válida'); assert.ok(!dxh().includes('data-tip="Distrito 03 - Sección 010'), 'la sección N no aparece como punto');
const concl = () => dxh().match(/data-vr="concl"[^>]*>([^<]+)</)[1], c1 = concl(), cands = Object.keys(JSON.parse(fs.readFileSync('data/municipales-2023/res/06.json')).muni['06083'].off);
const other = cands.find(c => { els['#dxnav'].onchange({ target: { id: 'dxCand', value: c } }); return concl() !== c1; }); assert.ok(other, 'la conclusión cambia con la candidatura');
dxSub('sintesis'); await tick(); assert.ok(dxh().includes('¿Cómo se relaciona su voto con la renta de las secciones?'), 'Síntesis con renta');
page('mapa'); assert.equal(els['#sx'].hidden, true); assert.notEqual(els['#mode'].value, 'renta');
fs.rmSync(FIX, { recursive: true });
console.log('OK Voto y renta en la app: n correcto, aviso, conclusión que cambia, Síntesis; Cruces sin renta\ntest_socioeconomica: todo OK');
