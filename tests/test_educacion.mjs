// Nivel educativo (Socioeconómica, INE 1/1/2023): funciones puras de js/educacion.js, datos REALES de data/educacion/2023 y la app
// completa (módulos reales con DOM y Leaflet simulados, como tests/test_socioeconomica.mjs).
// Uso: node tests/test_educacion.mjs [carpeta con los CSV originales del INE]   (con la carpeta, compara TODAS las secciones con el original)
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
import * as ED from '../js/educacion.js';

// ===== 1) Funciones puras =====
const e = [[200, 30, 70, 40, 60], 'C'];
assert.equal(ED.pctOf(e, 'sup'), 30); assert.equal(ED.pctOf(e, 'pri'), 15); assert.equal(ED.pctOf([[200, 30, 70, 40, 60], 'P'], 'sup'), 30);
for (const x of [[null, 'N'], [null, 'S'], [[200, 30, 70, 40, 60], 'N'], [[200, 30, 70, 40, 60], 'S'], [[0, 0, 0, 0, 0], 'C'], [[200, 30, 70, 40, 61], 'C'], [[200, 30, 70, 40], 'C'], [[200, 30.5, 69.5, 40, 60], 'C'], [[200, -1, 101, 40, 60], 'C'], undefined, null, [[200, 30, 70, 40, 60], 'Z']])
  { assert.equal(ED.pctOf(x, 'sup'), null, JSON.stringify(x) + ' → sin valor (nunca cero)'); assert.equal(ED.pctOf(x, 'pri'), null); }
assert.equal(ED.small([[99, 10, 30, 30, 29], 'C']), true); assert.equal(ED.small([[100, 10, 30, 30, 30], 'C']), false); assert.equal(ED.small([null, 'S']), false);
assert.equal(ED.ineCode([[1, 1, 0, 0, 0], 'C', '0608304014'], '0608304013'), '0608304014'); assert.equal(ED.ineCode(e, 'x'), null);
assert.equal(ED.pct(12.345), '12,3 %'); assert.equal(ED.pct(null), '—'); assert.equal(ED.pctCounts([50, 5, 10, 15, 20], 'sup'), 40); assert.equal(ED.pctCounts(null, 'sup'), null);
{ const s = ED.summary({ a: [[100, 10, 30, 30, 30], 'C'], b: [[50, 25, 5, 10, 10], 'P'], c: [null, 'N'], d: [null, 'S'], f: [[200, 20, 60, 60, 60], 'C'] }, ['a', 'b', 'c', 'd', 'f', 'g'], 'sup');
  assert.deepEqual(s.n, { C: 2, P: 1, N: 1, S: 1, X: 1 }); assert.equal(s.conValor, 3); assert.equal(s.peq, 1); assert.equal(s.min, 20); assert.equal(s.max, 30); assert.equal(s.mediana, 30); }
assert.deepEqual(Object.keys(ED.IND), ['sup', 'pri']); assert.equal(ED.IND.sup.categoria, 'Educación superior'); assert.equal(ED.IND.pri.categoria, 'Educación primaria e inferior');
console.log('OK funciones puras: porcentajes, ausentes nunca cero, base pequeña, recuentos inválidos rechazados, resumen');

// ===== 2) Datos reales: correspondencia, configuración y lectura =====
const cfg = JSON.parse(fs.readFileSync('config/educacion.json')), idx = JSON.parse(fs.readFileSync('data/educacion/index.json'));
assert.deepEqual(ED.NIVELES, cfg.categorias, 'mismas categorías que la configuración'); assert.equal(ED.BASE_MIN, cfg.umbrales.base_minima);
for (const k of Object.keys(ED.IND)) assert.equal(ED.IND[k].categoria, cfg.indicadores[k].categoria);
for (const n of cfg.categorias) assert.ok(Array.isArray(cfg.agrupacion[n]) && cfg.agrupacion[n].length, 'agrupación documentada: ' + n);
const ELS = JSON.parse(fs.readFileSync('data/elections.json')).elections;
assert.deepEqual(ELS.filter(x => x.educacion).map(x => x.id).sort(), ['generales-2023', 'municipales-2023'], 'solo las convocatorias de 2023');
assert.deepEqual(idx.anios['2023'].convocatorias, ['municipales-2023', 'generales-2023']); assert.equal(idx.anios['2023'].fecha_referencia, '2023-01-01');
const corr = JSON.parse(fs.readFileSync('config/insumos/educacion/correspondencia_2023.json'));
assert.equal(corr.resumen.seccionado_renta, 'SECC_CE_20230101'); assert.equal(corr.resumen.cartografia_electoral, '2023');
let nGeo = 0, nC = 0, nS = 0, nVal = 0; const D = {};
for (const f of fs.readdirSync('data/geo/2023').filter(f => /^\d\d\.json$/.test(f))) {
  const p = f.slice(0, 2), ids = JSON.parse(fs.readFileSync('data/geo/2023/' + f)).features.map(x => x.properties.id), d = JSON.parse(fs.readFileSync(`data/educacion/2023/${p}.json`)); D[p] = d;
  assert.deepEqual(Object.keys(d.s).sort(), [...ids].sort(), p + ': una entrada por sección de la cartografía del Atlas 2023');
  for (const id of ids) { nGeo++; const c = corr.secciones[id]; assert.ok(c && c[2] === 'C' && c[0] === id, id + ': correspondencia C con el mismo código');
    const x = d.s[id]; if (x[1] === 'C') { nC++; assert.ok(ED.countsOf(x), id + ': recuentos válidos'); nVal++; } else { nS++; assert.deepEqual(x, [null, 'S'], id); } } }
assert.deepEqual([nGeo, nC, nS], [36462, 35889, 573], 'cobertura comprobada en la auditoría');
console.log('OK correspondencia (36.462 secciones C, mismo código) y cobertura (35.889 con dato, 573 «Sin dato en el INE»)');
// Lectura: comparación con los CSV originales (todas las secciones y municipios) si se indica la carpeta
const ORIG = process.argv[2];
if (ORIG) { const num = s => (['', '.', '..', '""'].includes(s.trim()) ? null : +s.trim().replace(/\./g, '')), O = { s: {}, m: {} }, order = ['Total', ...cfg.categorias];
  for (const f of fs.readdirSync(ORIG).filter(f => f.endsWith('.csv'))) for (const line of fs.readFileSync(path.join(ORIG, f), 'utf8').replace(/^﻿/, '').split('\n').slice(1)) {
    const c = line.split(';'); if (c.length < 7 || c[3] !== 'Total' || c[5] !== '2023') continue; const sec = c[2].trim().split(' ')[0], mun = c[1].trim().split(' ')[0];
    const [lvl, k] = sec ? ['s', sec] : mun ? ['m', mun] : [null]; if (!lvl) continue; (O[lvl][k] ??= [null, null, null, null, null])[order.indexOf(c[4])] = num(c[6]); }
  let ns = 0, nm = 0;
  for (const [p, d] of Object.entries(D)) { for (const [id, x] of Object.entries(d.s)) { const o = O.s[id]; ns++;
      if (o && o[0] != null) assert.deepEqual(x, [o, 'C'], id + ': igual que el original'); else assert.deepEqual(x, [null, 'S'], id + ': vacío en el original → S, nunca cero'); }
    for (const [m, v] of Object.entries(d.m)) { nm++; const o = O.m[m]; assert.deepEqual(v, o[0] == null ? null : o, m + ': fila municipal igual que la del INE'); } }
  console.log(`OK lectura: ${ns} secciones y ${nm} municipios idénticos a los CSV originales del INE`);
}
{ const x = D['06'].s['0608301004'], o = ED.countsOf(x); assert.equal(ED.pctOf(x, 'sup'), 100 * o[4] / o[0]); assert.equal(ED.pctOf(x, 'pri'), 100 * o[1] / o[0]); }

// ===== 3) App completa con datos reales =====
const BASE = 'https://usuario.github.io/atlas/', els = {}, rec = { layers: [], legend: { innerHTML: '', hidden: true } };
const el = k => els[k] ??= { innerHTML: '', value: '', hidden: false, dataset: {}, style: {}, checked: true };
const mkLS = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };
globalThis.localStorage = mkLS(); globalThis.location = { protocol: 'https:', href: BASE + 'index.html' };
globalThis.fetch = async u => { const f = new URL(u, location.href).pathname.slice(7), ok = fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(f)) }; };
globalThis.document = { querySelector: s => el(s), getElementById: s => el('#' + s), body: { dataset: {} } }; globalThis.window = { addEventListener() {} };
globalThis.L = { map: () => ({ setView() { return this; }, fitBounds() {}, removeLayer() {}, invalidateSize() {} }), tileLayer: () => ({ addTo() { return this; } }), control: () => ({ addTo() { this.onAdd(); return this; } }), DomUtil: { create: () => rec.legend },
  geoJSON: (fc, o) => { const ls = fc.features.map(f => { const l = { f, feature: f, bindTooltip(fn) { this.tip = fn; }, bindPopup(fn) { this.pop = fn; }, on() {}, setStyle() {}, getBounds() { return f.properties.id; }, openPopup() {} }; o.onEachFeature(f, l); l.style = o.style(f); return l; }); rec.layers = ls; return { addTo() { return this; }, getBounds() {}, resetStyle() {}, eachLayer(fn) { ls.forEach(fn); }, setStyle(fn) { ls.forEach(l => l.style = fn(l.f)); } }; } };
globalThis.ResizeObserver = class { observe() {} };
const errors = []; const oerr = console.error; console.error = (...a) => { errors.push(a.join(' ')); oerr(...a); };
const tick = (ms = 400) => new Promise(r => setTimeout(r, ms)), pick = async m => { els['#results'].onclick({ target: { closest: () => ({ dataset: { m } }) } }); await tick(); };
const page = v => els['.main-nav'].onclick({ target: { closest: () => ({ dataset: { view: v } }) } }), dxSub = k => els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: k } }) } });
const layer = id => rec.layers.find(l => l.f.properties.id === id), sx = () => els['#sx'].innerHTML;
const ind = async v => { await els['#sx'].onchange({ target: { id: 'sxInd', value: v } }); await tick(); };
const elec = async v => { els['#elec'].value = v; await els['#elec'].onchange({ target: { value: v } }); await tick(); };
await import('../js/main.js'); await tick();

// Mérida, municipales 2023: Socioeconómica → indicador educativo en el mapa, panel, ficha y etiqueta
els['#q'].oninput({ target: { value: 'mérida' } }); await pick('06083'); page('socioeconomica'); await tick();
assert.ok(sx().includes('id="sxInd"') && sx().includes('Año de renta') && rec.legend.innerHTML.includes('Renta'), 'Socioeconómica abre con la renta (sin cambios) y el selector de indicador');
assert.ok(sx().includes('Nivel educativo de la población de 15 y más años') && sx().includes('Censo Anual de Población') && sx().includes('1 de enero de 2023') && sx().includes('15 y más años'), 'fuente, fecha y universo');
assert.ok(sx().includes(ED.AVISO_EDAD) && sx().includes(ED.AVISO_ECOLOGICA) && sx().includes('Analfabetos') && sx().includes('Doctorado universitario'), 'aviso de edad, sin causalidad y agrupaciones');
const S06 = D['06'].s, M06 = D['06'].m, ids = () => rec.layers.map(l => l.f.properties.id);
const mv = M06['06083']; assert.ok(sx().includes(ED.pct(100 * mv[4] / mv[0])) && sx().includes(ED.pct(100 * mv[1] / mv[0])), 'dato municipal del INE');
const R = ED.summary(S06, ids(), 'sup'); assert.ok(sx().includes(`Con dato (C y P): ${R.conValor} de ${R.total}`), 'recuento de secciones');
await ind('sup'); const lg = rec.legend.innerHTML;
assert.ok(lg.includes('Población con estudios superiores') && / %/.test(lg) && /Base pequeña/.test(lg) && /Sin dato en el INE/.test(lg), 'leyenda educativa');
const id1 = '0608301004', L1 = layer(id1), x1 = S06[id1];
assert.ok(L1.tip().includes(ED.pct(ED.pctOf(x1, 'sup'))) && !/€/.test(L1.tip()), 'etiqueta: % de superiores');
const p1 = L1.pop(); assert.ok(p1.includes(ED.pct(ED.pctOf(x1, 'sup'))) && p1.includes(ED.pct(ED.pctOf(x1, 'pri'))) && p1.includes('Dato directo') && p1.includes('Renta neta media'), 'ficha en Socioeconómica: educación + renta');
{ const R06 = JSON.parse(fs.readFileSync('data/renta/2023/06.json')); assert.ok(p1.includes(Math.round(R06[id1][0]).toLocaleString('es-ES') + ' €'), 'la ficha muestra el importe de renta correcto con un indicador educativo en el mapa'); }
assert.ok(new Set(ids().map(id => layer(id).style.fillColor)).size >= 3, 'escala con varios tonos');
const fsup = layer(id1).style.fillColor; await ind('pri'); assert.ok(rec.legend.innerHTML.includes('primaria o inferiores') && layer(id1).tip().includes(ED.pct(ED.pctOf(x1, 'pri'))), 'cambio de indicador: primaria o inferiores');
console.log('OK Mérida 2023: panel, leyenda, etiquetas, ficha y cambio de indicador');

// Sección sin dato del INE (Zarautz 2007902012): gris, «no disponible», sin porcentaje
els['#q'].oninput({ target: { value: 'zarautz' } }); await pick('20079'); await tick();
{ const L = layer('2007902012'); assert.deepEqual(D['20'].s['2007902012'], [null, 'S']); assert.equal(L.style.fillColor, '#e0e0e0'); assert.ok(L.pop().includes('no disponible') && L.pop().includes('Sin dato en el INE') && !/\d,\d %/.test(L.pop().split('<hr>')[0]), 'S: no disponible');
  assert.ok(!/\d %/.test(L.tip()), 'S: sin porcentaje en la etiqueta'); assert.ok(sx().includes('Sin dato: 1'), 'S cuenta como sin dato');
  const vals = ids().map(id => ED.pctOf(D['20'].s[id], 'pri')).filter(v => v != null); assert.equal(vals.length, ids().length - 1, 'la sección S no entra en el cálculo'); }
console.log('OK sección sin dato del INE (S)');

// Base pequeña (1011501002): se muestra con aviso, no se excluye
{ const id = '1011501002'; els['#q'].oninput({ target: { value: id.slice(0, 5) } }); await pick(id.slice(0, 5)); await tick();
  const L = layer(id), x = D['10'].s[id]; assert.ok(x[0][0] < 100); assert.ok(L.pop().includes('Base pequeña') && L.tip().includes('base pequeña') && L.style.dashArray === '1 3', 'aviso de base pequeña en ficha, etiqueta y mapa');
  assert.ok(L.tip().includes(ED.pct(ED.pctOf(x, 'pri'))), 'base pequeña: se conserva el valor'); assert.ok(/base pequeña/i.test(sx()), 'recuento de base pequeña en el panel'); }
console.log('OK base pequeña: aviso sin excluir');

// Municipio de menos de 250 habitantes sin dato del INE: sin mapa, dato municipal no disponible
els['#q'].oninput({ target: { value: 'avellaneda' } }); await pick('05018'); await tick();
assert.equal(D['05'].m['05018'], null); assert.ok(sx().includes('El INE no publica el nivel educativo de este municipio'), 'municipio sin dato del INE');

// Otras convocatorias: sin datos educativos, nunca los de otro año
await elec('municipales-2019'); els['#q'].oninput({ target: { value: 'mérida' } }); await pick('06083'); await tick();
assert.ok(sx().includes('no tiene datos educativos') && rec.legend.innerHTML.includes('Sin datos educativos para esta convocatoria') && !rec.layers.some(l => /\d %/.test(l.tip())), '2019: sin datos educativos');
assert.ok(new Set(ids().map(id => layer(id).style.fillColor)).size === 1, '2019: todo gris');
await elec('generales-2023'); await tick(); assert.ok(rec.layers.some(l => /\d,\d %/.test(l.tip())) && sx().includes('Generales 2023'), 'generales 2023: mismos datos educativos');
await ind('renta'); assert.ok(rec.legend.innerHTML.includes('Renta neta media') && /\d €/.test(layer(id1).tip()), 'vuelta a la renta');
console.log('OK convocatorias: 2019 sin datos educativos; generales 2023 con datos; vuelta a la renta');

// Ficha del Mapa (resultados): bloque educativo breve solo con datos de 2023
page('mapa'); await tick(); assert.equal(els['#sx'].hidden, true); assert.ok(!els['#mode'].value.startsWith('edu'), 'Mapa vuelve a su modo');
{ const p = layer(id1).pop(); assert.ok(p.includes('Censo electoral') && p.includes('Nivel educativo de las personas de 15 y más años (INE, 1/1/2023)') && p.includes(ED.pct(ED.pctOf(x1, 'sup'))), 'ficha del Mapa con educación'); }
await elec('municipales-2019'); await pick('06083'); assert.ok(!layer(id1).pop().includes('Nivel educativo'), 'ficha del Mapa 2019: sin bloque educativo');
await elec('municipales-2023'); await pick('06083');

// Resto de módulos: Diagnóstico › Voto y renta sigue con la renta; Histórico y Concejales cargan
page('diagnostico'); dxSub('votorenta'); await tick(); assert.ok(rec.legend.innerHTML.includes('Renta neta media') && !els['#dx'].innerHTML.includes('Nivel educativo'), 'Voto y renta sin educación');
assert.ok(!layer(id1).pop().includes('Nivel educativo'), 'la ficha de Voto y renta no cambia');
page('historico'); await tick(); assert.equal(els['#hx'].hidden, false); page('concejales'); await tick(); assert.equal(els['#dh'].hidden, false);
page('socioeconomica'); await tick(); assert.ok(sx().includes('Nivel educativo'));
assert.deepEqual(errors, [], 'sin errores en consola');
console.log('OK resto de módulos (Voto y renta, Histórico, Concejales) sin cambios ni errores\ntest_educacion: todo OK');
