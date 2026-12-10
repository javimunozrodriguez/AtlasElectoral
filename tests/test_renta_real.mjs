// Renta REAL del INE (data/renta, v20): integridad de los ficheros, vínculo con la cartografía electoral, huecos reales del INE
// (Álava 2015–2019, Gipuzkoa 2015, Navarra 2019, Sevilla 2016), valores asignados de 2023 y la app con esos datos (Pamplona,
// Sevilla, Godella). Uso: node tests/test_renta_real.mjs
import fs from 'node:fs'; import assert from 'node:assert/strict'; import * as RX from '../js/renta.js';
const J = f => JSON.parse(fs.readFileSync(f)), IDX = J('data/renta/index.json'), ELS = J('data/elections.json').elections, CFG = J('config/renta.json');
const YEARS = ['2015', '2016', '2019', '2023'];
assert.deepEqual(Object.keys(IDX.anios).sort(), YEARS); assert.equal(IDX.unidad, 'euros corrientes'); assert.equal(IDX.avisos['RENTA-EUROS'], RX.AVISO_EUROS);
const tot = {}, cnt = (y, p, pre = '') => { const c = { C: 0, P: 0, N: 0, A: 0, S: 0 }; for (const [k, e] of Object.entries(J(`data/renta/${y}/${p}.json`))) if (k.startsWith(pre)) c[e[1]]++; return c; };
for (const y of YEARS) {
  const meta = IDX.anios[y], carto = meta.cartografia, t = tot[y] = { C: 0, P: 0, N: 0, A: 0, S: 0 };
  assert.deepEqual(ELS.filter(e => e.renta === y).map(e => e.id).sort(), [...meta.convocatorias].sort(), y + ': convocatorias vinculadas');
  for (const e of ELS.filter(e => e.renta === y)) assert.equal(e.cartografia, carto, `${e.id} usa la cartografía ${carto}`);
  const geos = fs.readdirSync(`data/geo/${carto}`).filter(f => /^\d\d\.json$/.test(f)), files = fs.readdirSync(`data/renta/${y}`).filter(f => /^\d\d\.json$/.test(f));
  assert.deepEqual(files.sort(), geos.sort(), y + ': un fichero por provincia de la cartografía');
  for (const f of geos) {
    const ids = J(`data/geo/${carto}/${f}`).features.map(x => x.properties.id), d = J(`data/renta/${y}/${f}`);
    assert.deepEqual(Object.keys(d).sort(), [...ids].sort(), `${y}/${f}: una entrada por sección electoral`);
    for (const [k, e] of Object.entries(d)) {
      assert.ok('CPNAS'.includes(e[1]) && e[1].length === 1, k); t[e[1]]++;
      if ('CP'.includes(e[1])) assert.ok(typeof e[0] === 'number' && e[0] > 0 && RX.valueOf(e) === e[0], k + ' C/P con valor > 0');
      else assert.ok(e[0] === null && RX.valueOf(e) === null, k + ' N/A/S = null, nunca cero');
      if (e[1] === 'A') assert.ok(+y >= CFG.asignados_desde, 'A solo desde 2020');
      if (e.length > 2) assert.ok(/^\d{10}$/.test(e[2]) && e[2] !== k);
    }
  }
  assert.deepEqual(t, Object.fromEntries(Object.entries({ C: 0, P: 0, N: 0, A: 0, S: 0, ...meta.estados })), y + ': recuento = resumen');
}
assert.deepEqual(tot['2023'], { C: 34683, P: 43, N: 322, A: 1328, S: 86 }); assert.equal(tot['2015'].A + tot['2016'].A + tot['2019'].A, 0);
// N coincide con la correspondencia auditada
for (const y of YEARS) { const c = J(`config/insumos/renta/correspondencia_${y}.json`).resumen.estados; assert.equal(tot[y].N, c.N, y + ' N'); assert.equal(tot[y].C + tot[y].P + tot[y].A + tot[y].S, c.C + c.P, y + ' C+P de la correspondencia'); }
// Huecos reales del INE
for (const y of ['2015', '2016', '2019']) { const c = cnt(y, '01'); assert.equal(c.C + c.P + c.A, 0, `Álava ${y}: sin renta`); }
assert.equal(cnt('2023', '01').C, 240, 'Álava 2023 completa'); { const c = cnt('2015', '20'); assert.equal(c.C + c.P, 0, 'Gipuzkoa 2015 sin renta'); }
assert.deepEqual(cnt('2019', '31'), { C: 86, P: 0, N: 0, A: 0, S: 476 }, 'Navarra 2019: 86 secciones con renta');
assert.equal(cnt('2016', '41').S, 240, 'Sevilla 2016: 240 secciones electorales sin dato');
console.log('OK ficheros reales:', JSON.stringify(tot));

// ===== App con los datos reales =====
const BASE = 'https://usuario.github.io/atlas/', els = {}, rec = { layers: [], legend: { innerHTML: '', hidden: true } };
const el = k => els[k] ??= { innerHTML: '', value: '', hidden: false, dataset: {}, style: {}, checked: true };
globalThis.localStorage = (() => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; })(); globalThis.location = { protocol: 'https:', href: BASE + 'index.html' };
globalThis.fetch = async u => { const f = new URL(u, location.href).pathname.slice(7), ok = fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => J(f) }; };
globalThis.document = { querySelector: s => el(s), getElementById: s => el('#' + s), body: { dataset: {} } }; globalThis.window = { addEventListener() {} }; globalThis.ResizeObserver = class { observe() {} };
globalThis.L = { map: () => ({ setView() { return this; }, fitBounds() {}, removeLayer() {}, invalidateSize() {} }), tileLayer: () => ({ addTo() { return this; } }), control: () => ({ addTo() { this.onAdd(); return this; } }), DomUtil: { create: () => rec.legend },
  geoJSON: (fc, o) => { const ls = fc.features.map(f => { const l = { f, bindTooltip(fn) { this.tip = fn; }, bindPopup(fn) { this.pop = fn; }, on() {}, setStyle() {}, getBounds() {}, openPopup() {} }; o.onEachFeature(f, l); l.style = o.style(f); return l; }); rec.layers = ls; return { addTo() { return this; }, getBounds() {}, resetStyle() {}, eachLayer(fn) { ls.forEach(fn); }, setStyle(fn) { ls.forEach(l => l.style = fn(l.f)); } }; } };
const tick = (ms = 500) => new Promise(r => setTimeout(r, ms)), pick = async (q, m) => { els['#q'].oninput({ target: { value: q } }); els['#results'].onclick({ target: { closest: () => ({ dataset: { m } }) } }); await tick(); };
const page = v => els['.main-nav'].onclick({ target: { closest: () => ({ dataset: { view: v } }) } }), sx = () => els['#sx'].innerHTML, layer = id => rec.layers.find(l => l.f.properties.id === id);
const elec = async id => { els['#elec'].value = id; await els['#elec'].onchange({ target: { value: id } }); await tick(); };
await import('../js/main.js'); await tick();
page('socioeconomica'); await elec('municipales-2019'); await pick('pamplona', '31201');
assert.ok(sx().includes('Pamplona') && sx().includes(CFG.avisos['HUECO-NAVARRA-2019']), 'Pamplona 2019: aviso del hueco de Navarra');
{ const s = RX.summary(J('data/renta/2019/31.json'), rec.layers.map(l => l.f.properties.id)); assert.deepEqual([s.n.C, s.n.S], [20, 117]); assert.ok(sx().includes(`lv-S">S</span> ${RX.ESTADOS.S}</td><td class="r">117<`)); }
const sS = rec.layers.find(l => RX.stateOf(J('data/renta/2019/31.json')[l.f.properties.id]) === 'S'); assert.ok(sS.pop().includes('no disponible') && !/\d €/.test(sS.tip()), 'sección S sin importe');
await elec('municipales-2023'); assert.ok(!sx().includes(CFG.avisos['HUECO-NAVARRA-2019']) && rec.layers.filter(l => /\d €/.test(l.tip())).length === 151, 'Pamplona 2023: 151 secciones con renta, sin el aviso de 2019');
await pick('godella', '46135'); const G = layer('4613504002'); assert.ok(G.pop().includes(RX.ESTADOS.A) && G.pop().includes('no disponible') && !/\d €/.test(G.tip()), 'Godella: sección con valor asignado por el INE = no disponible');
await elec('generales-2016'); await pick('sevilla', '41091'); assert.ok(sx().includes(CFG.avisos['HUECO-SEVILLA-2016']) && sx().includes('Sevilla'), 'Sevilla 2016: aviso del hueco');
{ const ids = rec.layers.map(l => l.f.properties.id), s = RX.summary(J('data/renta/2016/41.json'), ids); assert.equal(rec.layers.filter(l => /\d €/.test(l.tip())).length, s.conValor); console.log('OK app: Pamplona 2019/2023, Godella (A), Sevilla 2016', s.n); }
// Voto y renta con datos reales: cambia con la candidatura y con la convocatoria; Síntesis coherente; sin datos suficientes = sin conclusión
const VR = await import('../js/votorenta.js'), R16 = J('data/renta/2016/41.json');
page('diagnostico'); const dxSub = k => els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: k } }) } }), dxh = () => els['#dx'].innerHTML, concl = () => (dxh().match(/data-vr="concl"[^>]*>([^<]+)</) || [])[1];
const cand = c => els['#dxnav'].onchange({ target: { id: 'dxCand', value: c } });
dxSub('cruces'); await tick(); assert.ok(!els['#cx'].innerHTML.includes('value="renta"'), 'Cruces sin renta');
dxSub('votorenta'); await tick();
const r16 = J('data/generales-2016/res/41.json'), sev = r16.muni['41091'], cod = sig => Object.keys(sev.off).find(c => r16.cands[c] === sig);
cand(cod('PP')); const cPP = concl(); cand(cod('PSOE')); const cPSOE = concl();
const ePP = VR.analyzeVR({ secs: sev.s, cods: [cod('PP')], name: 'PP', renta: { year: '2016', data: R16 } }), ePSOE = VR.analyzeVR({ secs: sev.s, cods: [cod('PSOE')], name: 'PSOE', renta: { year: '2016', data: R16 } });
assert.equal(cPP, ePP.long); assert.equal(cPSOE, ePSOE.long); assert.notEqual(cPP, cPSOE, 'cambia con la candidatura'); assert.equal(ePP.cls, 'alta+'); assert.equal(ePSOE.cls, 'baja+');
assert.equal(+dxh().match(/data-vr="n">(\d+)/)[1], Object.keys(sev.s).filter(id => RX.valueOf(R16[id]) != null).length);
dxSub('sintesis'); await tick(); assert.ok(dxh().includes(ePSOE.short.replace(/&/g, '&amp;')), 'Síntesis = conclusión breve de Voto y renta');
dxSub('votorenta'); await tick();
await elec('generales-2019-11'); await pick('sevilla', '41091'); const r19 = J('data/generales-2019-11/res/41.json'), s19 = r19.muni['41091'], c19 = Object.keys(s19.off).find(c => r19.cands[c] === 'PSOE');
cand(c19); const e19 = VR.analyzeVR({ secs: s19.s, cods: [c19], name: 'PSOE', renta: { year: '2019', data: J('data/renta/2019/41.json') } });
assert.equal(concl(), e19.long); assert.ok(dxh().includes('Renta neta media por persona de 2019') && !dxh().includes('de 2016 (INE'), 'convocatoria y año de renta propios, sin mezclar'); assert.notEqual(e19.quant, ePSOE.quant, 'cambia con la convocatoria');
// Álava 2019: el INE no publica renta por sección → sin conclusión
await elec('municipales-2019'); await pick('vitoria', '01059'); await tick(); assert.match(concl(), /no hay datos suficientes/); assert.ok(!/<circle/.test(dxh()), 'sin gráfico sin datos');
dxSub('sintesis'); await tick(); assert.ok(dxh().includes('No hay datos suficientes para valorar la relación entre renta y voto.'));
// 2011: sin renta
await elec('municipales-2011'); await pick('sevilla', '41091'); dxSub('votorenta'); await tick(); assert.match(concl(), /no tiene datos de renta/);
console.log('OK Voto y renta con datos reales: candidatura, convocatoria, Síntesis, Álava sin datos, 2011 sin renta\ntest_renta_real: todo OK');
