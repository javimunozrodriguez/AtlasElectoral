// Prueba del index.html único (todo en línea) con DOM/Leaflet simulados y datos reales leídos de data/. Uso: node tests/test_single.mjs dist/index.html
import fs from 'node:fs'; import assert from 'node:assert/strict'; import vm from 'node:vm';
const html = fs.readFileSync(process.argv[2], 'utf8'); const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]); const code = scripts.at(-1);
assert.ok(!/<script[^>]+src="js\//.test(html) && !/href="css\//.test(html), 'sin referencias a js/ ni css/'); assert.ok(!/^\s*(import|export)\b/m.test(code));
const els = {}, rec = { layers: [], legend: { innerHTML: '', hidden: true } }; const el = k => els[k] ??= { innerHTML: '', value: '', hidden: false, dataset: {}, style: {}, checked: true, textContent: '' };
const store = new Map(), ctx = { console, setTimeout, JSON, Math, Object, Array, Set, Map, Number, String, Promise, Error, URL,
  localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }, location: { protocol: 'https:', href: 'https://x.github.io/AtlasElectoral/index.html' },
  fetch: async u => { const f = new URL(u, 'https://x.github.io/AtlasElectoral/').pathname.slice('/AtlasElectoral/'.length), ok = fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(f)) }; },
  document: { querySelector: s => el(s), getElementById: s => el('#' + s), body: { dataset: {} } }, window: { addEventListener() {} },
  L: { map: () => ({ setView() { return this; }, fitBounds() {}, removeLayer() {}, invalidateSize() {} }), tileLayer: () => ({ addTo() { return this; } }), control: () => ({ addTo() { this.onAdd(); return this; } }), DomUtil: { create: () => rec.legend },
    geoJSON: (fc, o) => { rec.layers = fc.features.map(f => { const l = { f, bindTooltip(fn) { this.tip = fn; }, bindPopup(fn) { this.pop = fn; }, on() {} }; o.onEachFeature(f, l); return l; }); return { addTo() { return this; }, getBounds() {}, resetStyle() {}, setStyle() {} }; } } };
ctx.window.window = ctx.window; vm.createContext(ctx); vm.runInContext(code, ctx); const tick = (ms = 600) => new Promise(r => setTimeout(r, ms)); await tick();
assert.equal(els['.ver'].textContent, 'v17', 'marca de versión'); assert.equal((els['#elec'].innerHTML.match(/<option /g) || []).length, JSON.parse(fs.readFileSync('data/elections.json')).elections.length, 'selector de convocatorias completo');
els['#q'].oninput({ target: { value: 'burgos' } }); els['#results'].onclick({ target: { closest: () => ({ dataset: { m: '09059' } }) } }); await tick();
assert.deepEqual([...els['#tabs'].innerHTML.matchAll(/data-tab="\w+"[^>]*>([^<]+)</g)].map(m => m[1]), ['Resultados', 'Resumen']); assert.deepEqual([...els['#toolnav'].innerHTML.matchAll(/data-tool="\w+"[^>]*>([^<]+)</g)].map(m => m[1]), ['Ideología', 'Suma']);
const p = els['#panel'].innerHTML; assert.ok(p.includes('Resultados por candidatura') && !p.includes('id="tool-'), 'las herramientas ya no están en Resultados');
els['#toolnav'].onclick({ target: { closest: () => ({ dataset: { tool: 'suma' } }) } }); assert.ok(els['#toolbody'].hidden === false && els['#toolbody'].innerHTML.includes('data-cod='), 'el menú inferior abre Suma');
assert.equal(rec.layers.length, 147); assert.match(rec.layers[0].tip(), /^Distrito \d\d - Sección \d{3}/);
els['.main-nav'].onclick({ target: { closest: () => ({ dataset: { view: 'diagnostico' } }) } }); assert.ok(els['#dx'].innerHTML.includes('Situación electoral') && els['#dx'].innerHTML.includes('Lectura automática'), 'Diagnóstico funciona');
for (const k of ['fortalezas', 'competitividad', 'sintesis']) { els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: k } }) } }); assert.ok(els['#dx'].innerHTML.length > 2000, 'subapartado ' + k); }
els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: 'evolucion' } }) } }); await tick(); assert.ok(els['#dx'].innerHTML.includes('Convocatorias y candidaturas') && els['#dx'].innerHTML.includes('ev-svg'), 'Evolución funciona');
els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: 'cruces' } }) } }); assert.ok(els['#cx'].innerHTML.includes('falacia ecológica') && (els['#cx'].innerHTML.match(/<circle/g) || []).length === 147, 'Cruces funciona');
els['.main-nav'].onclick({ target: { closest: () => ({ dataset: { view: 'concejales' } }) } }); const dh = els['#dh'].innerHTML;
assert.ok(dh.includes('Barrera legal del 5 %') && dh.includes('Tabla de cocientes') && dh.includes('Burgos') && els['#dh'].hidden === false && els['main'].hidden === true && els['#toolbar'].hidden === true, 'Concejales funciona (y oculta el menú inferior, que actúa sobre el mapa)');
console.log('OK index.html único: v17, Diagnóstico (con Cruces), menú lateral de dos opciones, menú inferior, Concejales');
