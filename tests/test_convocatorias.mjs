// Pruebas de la arquitectura v16-v19 (convocatorias por fecha/tipo/cartografía, geometría compartida, comparabilidad por cartografía).
// Uso: node tests/test_convocatorias.mjs   (lee data/ real; no modifica nada)
import fs from 'node:fs'; import assert from 'node:assert/strict';
const seen = []; let blocked = new Set();
globalThis.fetch = async u => { seen.push(u); const f = String(u).split('?')[0], ok = !blocked.has(f) && fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(f)) }; };
const C = await import('../js/convocatorias.js?v=19'), E = await import('../js/evolucion.js?v=19');
const J = f => JSON.parse(fs.readFileSync(f));

// 1. Metadatos: toda convocatoria lleva tipo, fecha (de los ficheros 02) y cartografía registrada
const all = J('data/elections.json').elections, cartos = J('data/cartografias.json').cartografias;
const els = all.filter(e => e.tipo === 'municipales'), gen = all.filter(e => e.tipo === 'generales');   // municipales: rutas anteriores y tablas por convocatoria
for (const e of all) {
  assert.ok(['municipales', 'generales'].includes(e.tipo), e.id + ' tipo'); assert.match(e.date, /^\d{4}-\d\d-\d\d$/, e.id + ' fecha');
  assert.ok(cartos.some(c => c.id === e.cartografia && c.estado === 'disponible'), e.id + ' cartografía disponible');
  assert.ok(fs.existsSync(`data/${e.id}/res`), e.id + ' resultados');
  if (e.tipo === 'municipales') assert.ok(fs.existsSync(`data/${e.id}/geo`), e.id + ' rutas anteriores intactas');
  else assert.ok(!fs.existsSync(`data/${e.id}/geo`), e.id + ': sin geometría duplicada (usa data/geo/<cartografía>)');
}
assert.deepEqual(Object.fromEntries(els.map(e => [e.id, e.date])), { 'municipales-2023': '2023-05-28', 'municipales-2019': '2019-05-26', 'municipales-2015': '2015-05-24', 'municipales-2011': '2011-05-22', 'municipales-2007': '2007-05-27' });
const prev = J('config/convocatorias_previstas.json'); const pv = prev.convocatorias || prev;
assert.deepEqual(pv.map(c => [c.id, c.date, c.cartografia]), [['generales-2008', '2008-03-09', '2008'], ['generales-2011', '2011-11-20', '2011'], ['generales-2015', '2015-12-20', '2015'], ['generales-2016', '2016-06-26', '2016'], ['generales-2019-04', '2019-04-28', '2019'], ['generales-2019-11', '2019-11-10', '2019'], ['generales-2023', '2023-07-23', '2023']]);

// 2. Orden por fecha, no por año: tres convocatorias de 2019 (metadatos simulados, sin datos de generales)
C.register([...els, ...pv.map(c => ({ ...c }))], cartos);
const ids = ['generales-2019-11', 'municipales-2019', 'generales-2019-04', 'generales-2016', 'municipales-2015', 'generales-2015'];
assert.deepEqual([...ids].sort(C.byDate), ['municipales-2015', 'generales-2015', 'generales-2016', 'generales-2019-04', 'municipales-2019', 'generales-2019-11']);
assert.deepEqual(C.pairOf('generales-2019-11', 'generales-2019-04'), ['generales-2019-04', 'generales-2019-11']);
assert.ok(C.timeOf('generales-2019-04') < C.timeOf('municipales-2019') && C.timeOf('municipales-2019') < C.timeOf('generales-2019-11') && C.timeOf('generales-2019-11') < 2020, 'ejes temporales sin superposición');
assert.equal(C.yearOf('generales-2019-04'), 2019); assert.equal(C.tipoOf('generales-2019-04'), 'generales'); assert.equal(C.cartoOf('generales-2016'), '2016');
assert.deepEqual(C.cartoPair('2023', '2007'), ['2007', '2023']); assert.deepEqual(C.cartoPair('2016', '2015'), ['2015', '2016']);
assert.ok(C.cartoReady('2016') && C.cartoReady('2008') && C.cartoReady('2019'), 'v19: las cartografías de 2008 y 2016 están disponibles');
// v16: «date» es el único campo de fecha; ni «fecha» ni «short» en los metadatos
for (const e of [...els, ...pv]) { assert.ok(!('fecha' in e) && !('short' in e), e.id + ': sin campos de fecha duplicados'); assert.match(e.date, /^\d{4}-\d\d-\d\d$/); }
// Las 12 convocatorias (5 municipales + 7 generales previstas) en orden cronológico
assert.deepEqual([...els, ...pv].map(e => e.id).sort(C.byDate), ['municipales-2007', 'generales-2008', 'municipales-2011', 'generales-2011', 'municipales-2015', 'generales-2015', 'generales-2016', 'generales-2019-04', 'municipales-2019', 'generales-2019-11', 'municipales-2023', 'generales-2023']);
// Rótulo corto derivado de date: año; mes y año si otra convocatoria registrada comparte año
assert.deepEqual(['generales-2019-04', 'municipales-2019', 'generales-2019-11', 'generales-2016'].map(C.shortOf), ['abr 2019', 'may 2019', 'nov 2019', '2016']);
assert.equal(C.timeOf({ id: 'x', date: '2019-11-10' }), 2019 + 10 / 12); assert.equal(C.timeOf('generales-2019-04'), 2019 + 3 / 12);
C.register(els, cartos); assert.deepEqual(els.map(e => C.shortOf(e.id)), ['2023', '2019', '2015', '2011', '2007'], 'solo municipales: rótulos como antes');
// Sin metadatos: comportamiento anterior (año del id)
C.register([], []); assert.deepEqual(C.pairOf('municipales-2023', 'municipales-2007'), ['municipales-2007', 'municipales-2023']); assert.equal(C.cartoOf('municipales-2023'), null);

// 3. Correspondencia identidad (misma cartografía)
const D = await import('../js/data.js?v=19');
const idx = E.matchIndex(D.IDENTITY, true); assert.deepEqual(E.matchOf(idx, '0905901001'), { other: '0905901001', iou: 1, lvl: 'C' });

// 4. Carga real con data.js: geometría compartida, comparabilidad por cartografía y respaldos
await D.init(); seen.length = 0;
const geo = await D.geometry('municipales-2019', '09'); assert.ok(seen.includes('data/geo/2019/09.json') && geo.features.length > 0, 'geometría compartida');
const old = J('data/municipales-2019/geo/09.json'), byId = new Map(geo.features.map(f => [f.id ?? f.properties?.id, f]));
for (const f of old.features) { const id = f.id ?? f.properties?.id; assert.deepEqual(byId.get(id)?.geometry, f.geometry, 'misma geometría ' + id); }
seen.length = 0; const r = await D.comparabilityFor('municipales-2023', 'municipales-2019', '09');
assert.ok(seen.includes('data/comparabilidad/2019__2023/09.json') && r.oldSide === false && r.table, 'ruta nueva por cartografía');
assert.deepEqual(r.table, J('data/comparabilidad/municipales-2019__municipales-2023/09.json'), 'tabla idéntica a la anterior');
const r2 = await D.comparabilityFor('municipales-2007', 'municipales-2023', '09'); assert.equal(r2.oldSide, true);
// Respaldo: sin la tabla por cartografía se usa la ruta anterior; sin data/geo/<c> se usa data/<elección>/geo
blocked = new Set(['data/comparabilidad/2011__2015/28.json', 'data/geo/2011/28.json']); seen.length = 0;
const r3 = await D.comparabilityFor('municipales-2011', 'municipales-2015', '28'); assert.ok(r3.table && seen.includes('data/comparabilidad/municipales-2011__municipales-2015/28.json'), 'respaldo comparabilidad');
const g3 = await D.geometry('municipales-2011', '28'); assert.ok(g3.features.length && seen.includes('data/municipales-2011/geo/28.json'), 'respaldo geometría');
blocked = new Set();
// Misma cartografía (convocatoria simulada): identidad sin pedir ninguna tabla
C.register([...J('data/elections.json').elections, { id: 'generales-2019-04', tipo: 'generales', date: '2019-04-28', cartografia: '2019' }], cartos);
seen.length = 0; const r4 = await D.comparabilityFor('municipales-2019', 'generales-2019-04', '09');
assert.ok(r4.table === D.IDENTITY && r4.same && !seen.some(u => u.includes('comparabilidad')), 'identidad por cartografía compartida');

// 5. Compatibilidad de identificadores: toda sección con resultados que tenía polígono en la geometría anterior lo tiene en la
//    compartida (ninguna se pierde). Las que ya no lo tenían (no están en la cartografía de origen) se cuentan, no se inventan.
let nSec = 0; const sinPoligono = {};
for (const e of els) for (const f of fs.readdirSync(`data/${e.id}/res`)) {
  const ids = fc => new Set(fc.features.map(x => x.id ?? x.properties?.id));
  const res = J(`data/${e.id}/res/${f}`), g = ids(J(`data/geo/${e.cartografia}/${f}`)), gl = ids(J(`data/${e.id}/geo/${f}`));
  for (const m of Object.values(res.muni)) for (const s of Object.keys(m.s || {})) {
    nSec++; assert.equal(g.has(s), gl.has(s), `${e.id} ${f}: ${s} cambia de cobertura`); if (!g.has(s)) sinPoligono[e.id] = (sinPoligono[e.id] || 0) + 1;
  }
}
assert.ok(nSec > 150000, 'secciones comprobadas: ' + nSec);
console.log('  secciones con resultados sin polígono (ya en v14, sin cambios):', JSON.stringify(sinPoligono));
// 6. Tablas por cartografía = tablas por convocatoria (byte a byte)
let nTab = 0; const asc = [...els].sort((a, b) => a.date < b.date ? -1 : 1);
for (let i = 0; i < asc.length; i++) for (let j = i + 1; j < asc.length; j++) {
  const a = asc[i], b = asc[j], n = `data/comparabilidad/${a.cartografia}__${b.cartografia}`, o = `data/comparabilidad/${a.id}__${b.id}`;
  assert.ok(fs.existsSync(o) && fs.existsSync(n), 'existen ' + o + ' y ' + n);
  for (const f of fs.readdirSync(o)) { nTab++; assert.ok(fs.readFileSync(`${n}/${f}`).equals(fs.readFileSync(`${o}/${f}`)), `${n}/${f}`); }
}
assert.ok(nTab >= 10 * 52, 'tablas comparadas: ' + nTab);
// 7. Generales (fase 2): metadatos, orden, CERA, municipios pequeños y secciones sin polígono
assert.deepEqual(gen.map(e => [e.id, e.label, e.date, e.cartografia]).sort(), [['generales-2008', 'Generales 2008', '2008-03-09', '2008'], ['generales-2011', 'Generales 2011', '2011-11-20', '2011'], ['generales-2015', 'Generales 2015', '2015-12-20', '2015'], ['generales-2016', 'Generales 2016', '2016-06-26', '2016'],
  ['generales-2019-04', 'Generales abril 2019', '2019-04-28', '2019'], ['generales-2019-11', 'Generales noviembre 2019', '2019-11-10', '2019'], ['generales-2023', 'Generales 2023', '2023-07-23', '2023']]);
C.register(all, cartos);
assert.deepEqual([...all].map(e => e.id).sort(C.byDate), ['municipales-2007', 'generales-2008', 'municipales-2011', 'generales-2011', 'municipales-2015', 'generales-2015', 'generales-2016', 'generales-2019-04', 'municipales-2019', 'generales-2019-11', 'municipales-2023', 'generales-2023']);
assert.deepEqual(all.map(e => e.id), [...all].map(e => e.id).sort(C.byDate).reverse(), 'elections.json: de la más reciente a la más antigua');
assert.ok(!C.hasConcejales('generales-2023') && C.hasConcejales('municipales-2023'), 'concejales solo en municipales');
const SINPOL = { 'generales-2008': 57, 'generales-2011': 32, 'generales-2015': 15, 'generales-2016': 3, 'generales-2019-04': 0, 'generales-2019-11': 15, 'generales-2023': 47 };
// v19: incidencias de origen documentadas (no se corrigen): 2015 usa la suma del 10 (campo del 09 distinto en 26.353 mesas); 2008, Salduero (mesa a 0 votos)
const INC0910 = { 'generales-2015': 26353 }, D0610 = { 'generales-2008': 3 }, SMALL_SINMAPA = { 'generales-2008': 5 }, SINRES = { 'generales-2008': 69 };
for (const e of gen) {
  const v = J(`data/${e.id}/validation.json`), ix = J(`data/${e.id}/index.json`);
  assert.equal(v.resultados_sin_poligono.length, SINPOL[e.id], e.id + ' secciones con resultados sin polígono');
  assert.ok(v.cera_excluido && v.cera_excluido.registros_09 > 0, e.id + ': exclusión CERA registrada');
  assert.equal(INC0910[e.id] ? v.mesas_inconsistentes_09_10.n : v.mesas_inconsistentes_09_10.length, INC0910[e.id] || 0, e.id + ' mesas 09/10'); assert.equal(v.pares_municipio_candidatura_06_vs_10_distintos, D0610[e.id] || 0, e.id + ' 06/10');
  assert.equal(v.municipios_menores_250, 0, e.id + ': sin filtro de municipios pequeños');
  let small = 0, smallMap = 0, cera = 0;
  for (const f of fs.readdirSync(`data/${e.id}/res`)) {
    const res = J(`data/${e.id}/res/${f}`), g = new Set(J(`data/geo/${e.cartografia}/${f}`).features.map(x => x.properties.id));
    for (const [m, d] of Object.entries(res.muni)) {
      if (m.slice(2) === '999' || f === '99.json') cera++;
      assert.ok(!d.small, m + ' no marcado como pequeño');
      if (d.pob < 250) { small++; if (Object.keys(d.s || {}).some(k => g.has(k))) smallMap++; }
      for (const c of Object.keys(d.off || {})) assert.ok(res.cands[c] && res.names[c] !== undefined, m + ' candidatura ' + c);
    }
  }
  assert.equal(cera, 0, e.id + ': CERA fuera de municipios y secciones'); assert.ok(small > 1000 && smallMap === small - (SMALL_SINMAPA[e.id] || 0), `${e.id}: ${smallMap}/${small} municipios < 250 hab. con mapa`);
  assert.ok(ix.every(x => x[3] === 2 || x[3] === 3 || (SINRES[e.id] && x[3] === 0)), e.id + ': todos los municipios con mapa o sin cartografía');
  assert.equal(ix.filter(x => x[3] === 0).length, SINRES[e.id] || 0, e.id + ': polígonos de la cartografía sin mesas (2008: 69 municipios de la cartografía sin mesas en estas generales)');
}
console.log(`OK convocatorias v19 (${nSec} secciones, ${nTab} tablas):`+' metadatos y fechas, orden por fecha (2019-04 < 2019-05 < 2019-11), identidad por cartografía, geometría compartida = anterior, rutas anteriores como respaldo, identificadores compatibles, tablas migradas idénticas');
