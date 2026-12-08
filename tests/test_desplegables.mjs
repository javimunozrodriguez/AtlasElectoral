// Desplegables de Análisis: un clic sobre un <select> NO debe repintar la página (repintar destruye el desplegable abierto).
// Causa del fallo original: el onclick de #cx terminaba SIEMPRE con renderCx(). Además, tras cambiar de valor se perdía el foco.
import fs from 'node:fs'; import assert from 'node:assert/strict';
const els = {}, rec = { legend: { innerHTML: '', hidden: true } }; const el = k => els[k] ??= { innerHTML: '', value: '', hidden: false, dataset: {}, style: {}, checked: true, textContent: '' };
globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.location = { protocol: 'https:', href: 'https://x.github.io/atlas/index.html' };
globalThis.fetch = async u => { const f = new URL(u, location.href).pathname.slice(7), ok = fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(f)) }; };
globalThis.document = { querySelector: s => el(s), getElementById: s => el('#' + s), body: { dataset: {} }, activeElement: null }; globalThis.window = { addEventListener() {} };
globalThis.L = { map: () => ({ setView() { return this; }, fitBounds() {}, removeLayer() {}, invalidateSize() {} }), tileLayer: () => ({ addTo() { return this; } }), control: () => ({ addTo() { this.onAdd(); return this; } }), DomUtil: { create: () => rec.legend },
  geoJSON: (fc, o) => { fc.features.forEach(f => o.onEachFeature(f, { bindTooltip() {}, bindPopup() {}, on() {} })); return { addTo() { return this; }, getBounds() {}, resetStyle() {}, setStyle() {} }; } };
const tick = (ms = 500) => new Promise(r => setTimeout(r, ms)), pick = async m => { els['#results'].onclick({ target: { closest: () => ({ dataset: { m } }) } }); await tick(); };
const page = v => els['.main-nav'].onclick({ target: { closest: () => ({ dataset: { view: v } }) } });
await import('../js/main.js'); await tick();
// contador de repintados del apartado Análisis
const cx = el('#cx'); let sets = 0, h = ''; Object.defineProperty(cx, 'innerHTML', { configurable: true, get: () => h, set: v => { h = v; sets++; } });
await pick('09059'); page('diagnostico'); els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: 'cruces' } }) } }); assert.ok(h.includes('data-ax="x" data-f="kind"') && h.includes('data-ax="y" data-f="kind"'), 'el apartado se pinta con los dos desplegables');
const none = { closest: () => null, matches: () => false, dataset: {} }, clickOn = t => cx.onclick({ target: t }), setSel = (ax, f, value) => cx.onchange({ target: { dataset: { ax, f }, value } });
// 1) un clic (mousedown + mouseup + click) sobre cualquiera de los desplegables o sobre una zona sin acción NO repinta
const n0 = sets; for (const t of [none, { ...none, dataset: { ax: 'x', f: 'kind' } }, { ...none, dataset: { ax: 'y', f: 'kind' } }, { ...none, dataset: { ax: 'y', f: 'cod' } }]) clickOn(t); assert.equal(sets, n0, 'un clic sobre un desplegable no repinta la página (si lo hiciera, el desplegable abierto se destruiría)');
// 2) las acciones reales sí repintan
const click = (k, d) => cx.onclick({ target: { closest: s => s === k ? { dataset: d } : null, matches: () => false } }); click('[data-swap]', {}); assert.ok(sets > n0, 'intercambiar ejes repinta'); click('[data-swap]', {});
// 3) al elegir un valor el foco vuelve al mismo desplegable (necesario para seguir con el teclado)
let focused = []; cx.contains = () => true; cx.querySelector = s => ({ focus: () => focused.push(s) });
document.activeElement = { dataset: { ax: 'y', f: 'kind' } }; setSel('y', 'kind', 'votantes'); assert.deepEqual(focused, ['[data-ax="y"][data-f="kind"]'], 'el foco se restaura en el selector que se acaba de usar');
// 4) navegación con el teclado: varias pulsaciones de flecha seguidas (cada una dispara change) mantienen el foco y el valor
focused = []; for (const k of ['censo', 'part', 'abst']) setSel('y', 'kind', k); assert.equal(focused.length, 3); assert.ok(focused.every(s => s === '[data-ax="y"][data-f="kind"]'));
// 5) cambiar un eje no modifica el otro
const labels = () => [...h.matchAll(/class="al"[^>]*>([^<]*)</g)].map(m => m[1]); setSel('x', 'kind', 'censo'); setSel('y', 'kind', 'validos'); assert.deepEqual(labels(), ['Censo electoral', 'Votos válidos']);
setSel('y', 'kind', 'blancos'); assert.deepEqual(labels(), ['Censo electoral', 'Votos en blanco'], 'el eje X no cambia al tocar el Y'); setSel('x', 'kind', 'part'); assert.deepEqual(labels(), ['Participación (%)', 'Votos en blanco'], 'el eje Y no cambia al tocar el X');
// 6) la lista completa está disponible (el desplazamiento lo hace el propio desplegable)
const opts = (ax, f) => (h.match(new RegExp(`data-ax="${ax}" data-f="${f}"[^>]*>([\\s\\S]*?)</select>`))[1].match(/<option/g) || []).length;
assert.equal(opts('x', 'kind'), 11); setSel('y', 'kind', 'cand'); const res = JSON.parse(fs.readFileSync('data/municipales-2023/res/09.json')); assert.equal(opts('y', 'cod'), Object.keys(res.muni['09059'].off).length);
await pick('28079'); page('diagnostico'); els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: 'cruces' } }) } }); setSel('y', 'kind', 'cand'); const rm = JSON.parse(fs.readFileSync('data/municipales-2023/res/28.json')); assert.equal(opts('y', 'cod'), Object.keys(rm.muni['28079'].off).length, 'Madrid: todas las candidaturas en la lista');
assert.ok(!/\.axis[^{]*\{[^}]*overflow:\s*hidden/.test(fs.readFileSync('css/app.css', 'utf8')), 'ningún contenedor recorta el desplegable');
console.log('OK desplegables de Análisis: un clic no repinta, el foco se conserva, ejes independientes, lista completa');
