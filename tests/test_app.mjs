// Prueba de extremo a extremo de los módulos REALES de la app con DOM y Leaflet simulados.
// La app se "aloja" en https://usuario.github.io/atlas/ (subruta, como GitHub Pages) para comprobar las rutas relativas.
import fs from 'node:fs'; import assert from 'node:assert/strict';
const BASE = 'https://usuario.github.io/atlas/', els = {}, rec = { layers: [], legend: { innerHTML: '', hidden: true } }, raw = [];
const el = k => els[k] ??= { innerHTML: '', value: '', hidden: false, dataset: {}, style: {}, checked: true };
const mkLS = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), _m: m }; };
globalThis.localStorage = mkLS(); globalThis.location = { protocol: 'https:', href: BASE + 'index.html' };
globalThis.fetch = async u => { raw.push(u); const url = new URL(u, location.href); assert.ok(url.pathname.startsWith('/atlas/'), 'ruta fuera de la subruta: ' + u); const f = url.pathname.slice(7), ok = fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(f)) }; };
globalThis.document = { querySelector: s => el(s), getElementById: s => el('#' + s), body: { dataset: {} } }; globalThis.window = { addEventListener() {} };
globalThis.L = { map: () => ({ setView() { return this; }, fitBounds() {}, removeLayer() {}, invalidateSize() { rec.inval = (rec.inval || 0) + 1; } }), tileLayer: () => ({ addTo() { return this; } }), control: () => ({ addTo() { this.onAdd(); return this; } }), DomUtil: { create: () => rec.legend },
  geoJSON: (fc, o) => { const ls = fc.features.map(f => { const l = { f, feature: f, bindTooltip(fn) { this.tip = fn; }, bindPopup(fn) { this.pop = fn; }, on() {}, setStyle() {}, getBounds() { return f.properties.id; }, openPopup() { rec.opened = f.properties.id; } }; o.onEachFeature(f, l); l.style = o.style(f); return l; }); rec.layers = ls; return { addTo() { return this; }, getBounds() {}, resetStyle() {}, eachLayer(fn) { ls.forEach(fn); }, setStyle(fn) { ls.forEach(l => l.style = fn(l.f)); } }; } };
for (const k of ['#panel', '#toolbody']) { const pn = el(k); let h = ''; Object.defineProperty(pn, 'innerHTML', { get: () => h, set: v => { h = v; pn.scrollTop = 0; } }); }
const chSig = (sig, g, checked = true) => els['#toolbody'].onchange({ target: { dataset: { sig, g }, checked, id: '' } });
const tick = (ms = 500) => new Promise(r => setTimeout(r, ms)), pick = m => { els['#results'].onclick({ target: { closest: () => ({ dataset: { m } }) } }); return tick(); };
const tab = t => els['#tabs'].onclick({ target: { closest: () => ({ dataset: { tab: t } }) } }), page = v => els['.main-nav'].onclick({ target: { closest: () => ({ dataset: { view: v } }) } }), dxSub = k => els['#dxnav'].onclick({ target: { closest: () => ({ dataset: { dxsub: k } }) } }), cruces = () => { page('diagnostico'); dxSub('cruces'); };
const n0 = v => Math.round(v).toLocaleString('es-ES'), p2 = v => v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ROs = [], ROobs = []; globalThis.ResizeObserver = class { constructor(cb) { ROs.push(cb); } observe(e) { ROobs.push(e); } };
await import('../js/main.js'); await tick();
const { KEY, createStore } = await import('../js/store.js');
const res09 = JSON.parse(fs.readFileSync('data/municipales-2023/res/09.json')), bur = res09.muni['09059'], cod = s => Object.keys(res09.cands).find(c => res09.cands[c] === s && bur.off[c]);

// 2) participación por defecto + 4) etiquetas + 3) sin población en secciones
els['#q'].oninput({ target: { value: 'burgos' } }); await pick('09059');
assert.ok(rec.legend.innerHTML.includes('Participación'), 'la primera variable del mapa es la participación');
assert.equal(rec.layers.length, 147); assert.ok(new Set(rec.layers.map(l => l.style.fillColor)).size >= 3, 'escala con varios tonos');
const L0 = rec.layers[0], id0 = L0.f.properties.id, tip = L0.tip(), pop = L0.pop();
assert.match(tip, /^Distrito \d\d - Sección \d{3} · /); assert.ok(pop.includes('Distrito') && !pop.includes(id0), 'popup sin código CUSEC');
assert.ok(!/Población/i.test(pop) && pop.includes('Censo electoral'), 'sin población, con censo');
const sec = bur.s[id0], emit = sec[1] + sec[2] + sec[3]; assert.ok(pop.includes(p2(emit / sec[0] * 100).replace(/\.00$/, '')) || pop.includes((emit / sec[0] * 100).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })), 'participación = votantes/censo');
console.log('OK participación por defecto |', tip, '| popup sin Población');

// ===== Estructura de navegación: menú lateral (Resultados, Resumen, Cruce) + menú inferior independiente (Ideología, Fortaleza, Suma) =====
const idx = fs.readFileSync('index.html', 'utf8'), labels = h => [...h.matchAll(/>([^<]+)<\/button>/g)].map(m => m[1]);
assert.deepEqual(labels(idx.match(/<nav class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)[1]), ['Mapa', 'Concejales', 'Diagnóstico', 'Histórico']);
assert.ok(!/alidaci/.test(idx) && !/alidaci/.test(fs.readFileSync('js/ui.js', 'utf8')), 'sin Validación');
assert.deepEqual([...els['#tabs'].innerHTML.matchAll(/data-tab="\w+"[^>]*>([^<]+)</g)].map(m => m[1]), ['Resultados', 'Resumen'], 'menú lateral: solo Resultados y Resumen'); assert.ok(!/Análisis|Mapa|Concejales/.test(els['#tabs'].innerHTML), 'ninguna pestaña principal en el menú lateral');
assert.deepEqual([...els['#toolnav'].innerHTML.matchAll(/data-tool="\w+"[^>]*>([^<]+)</g)].map(m => m[1]), ['Ideología', 'Fortaleza', 'Suma'], 'menú inferior, en ese orden');
const iFoot = idx.indexOf('id="toolbar"'); assert.ok(iFoot > idx.indexOf('</main>') && !/<aside>[\s\S]*id="toolbar"[\s\S]*<\/aside>/.test(idx), 'franja inferior fuera del <main> y del <aside>: ocupa todo el ancho');
let rp = els['#panel'].innerHTML; assert.ok(rp.includes('Resultados por candidatura') && !/id="tool-|data-info|data-sig|Ideología|Fortaleza|>Suma</.test(rp), 'Resultados ya no contiene las herramientas');
assert.equal(els['#toolbody'].hidden, true, 'menú inferior cerrado por defecto');
const click = (id, k, v) => els[id].onclick({ target: { closest: s => s === k ? { dataset: { [k.slice(6, -1)]: v } } : null, matches: () => false } });
const openTool = id => click('#toolnav', '[data-tool]', id), info = id => click('#toolbody', '[data-info]', id);
const body = () => els['#toolbody'].innerHTML, sect = id => body().match(new RegExp(`<section class="tool" id="tool-${id}">([\\s\\S]*?)</section>`))[1];
// cada opción abre su herramienta en la franja inferior y es accesible desde cualquier pestaña lateral
for (const t of ['resultados', 'resumen']) { tab(t);
  for (const [id, mark] of [['ideologia', 'data-sig="PSOE"'], ['fortaleza', 'Índice = % del partido'], ['suma', 'data-cod=']]) { openTool(id); assert.equal(els['#toolbody'].hidden, false); assert.ok(sect(id).includes(mark), `${t}: ${id} abre su herramienta`); } }
assert.ok(!/id="tool-/.test(els['#panel'].innerHTML), 'el panel lateral no contiene herramientas');
tab('resumen'); assert.equal(els['#toolbody'].hidden, false, 'el menú inferior persiste al cambiar de pestaña lateral'); assert.ok(sect('suma').includes('data-cod='));
openTool('suma'); assert.equal(els['#toolbody'].hidden, true, 'pulsar de nuevo la herramienta activa la cierra');
// explicaciones didácticas
const checkInfo = (id, ...txt) => { openTool(id); assert.ok(/<div class="info" hidden>/.test(sect(id))); info(id); assert.ok(!/<div class="info" hidden>/.test(sect(id))); for (const t of txt) assert.ok(sect(id).includes(t), id + ': ' + t); info(id); assert.ok(/<div class="info" hidden>/.test(sect(id))); };
checkInfo('ideologia', 'izquierdas', 'derechas', 'no alineadas', 'configurables por cada usuario', 'no representan una clasificación ideológica oficial');
checkInfo('suma', 'sumar sus votos', 'votos válidos del municipio', 'sumar porcentajes calculados sobre bases distintas');
checkInfo('fortaleza', 'Índice de fortaleza', 'porcentaje de voto de la candidatura en la sección', 'superior a 1,5', '150 %', 'entre 0,5 y 1,5', 'inferior a 0,5', 'no como una media aritmética de los porcentajes de las secciones');
// la lógica no está duplicada: Fortaleza calcula con fstats() aunque el mapa muestre otra variable
els['#mode'].onchange({ target: { value: 'participacion' } }); openTool('fortaleza'); assert.equal(els['#toolbody'].hidden, true); openTool('fortaleza');   // cerrar y volver a abrir con el mapa en Participación
assert.ok(sect('fortaleza').includes('<td class="r">143</td>') && sect('fortaleza').includes('en el mapa'), 'Fortaleza: PSOE 143 secciones medias; el mapa pasa a Fortaleza al abrirla');
els['#toolbody'].scrollTop = 321; chSig('PSOE', 'izq'); assert.equal(els['#toolbody'].scrollTop, 321, 'el repintado conserva el desplazamiento del menú inferior');
els['#mode'].onchange({ target: { value: 'agregado' } }); assert.ok(body().includes('id="tool-suma"'), 'elegir Suma en el selector abre su herramienta');
click('#toolbody', '[data-closetool]', '1'); assert.equal(els['#toolbody'].hidden, true, 'botón de cerrar');
await pick('03014'); tab('resumen'); assert.ok(els['#panel'].innerHTML.includes('se muestran en gris') && /Distrito \d\d - Sección \d{3}/.test(els['#panel'].innerHTML), 'avisos internos de datos intactos');
await pick('09059'); els['#mode'].onchange({ target: { value: 'participacion' } }); tab('resultados');
console.log('OK navegación: principal [Mapa, Concejales, Análisis] · lateral [Resultados, Resumen] · inferior [Ideología, Fortaleza, Suma]');

// 1) agrupaciones (menú inferior)
openTool('ideologia'); assert.ok(body().includes('data-sig="PSOE"'));
const ch = chSig; ch('PSOE', 'izq'); ch('PODEMOS-IU-AV', 'izq'); ch('PP', 'der'); ch('VOX', 'der');
els['#mode'].onchange({ target: { value: 'g:izq' } }); assert.ok(rec.legend.innerHTML.includes('Izquierdas'));
const izq = [cod('PSOE'), cod('PODEMOS-IU-AV')], validos = bur.t[3] + bur.t[1], vIzq = izq.reduce((a, c) => a + bur.off[c][0], 0);
assert.ok(body().includes(n0(vIzq)) && body().includes(p2(vIzq / validos * 100)), 'agrupación = suma de votos / válidos (con blancos)');
const pp1 = L0.pop(); assert.ok(pp1.includes(n0(izq.reduce((a, c) => a + (bur.s[id0][4][c] || 0), 0))), 'agregado por sección');
ch('PP', 'izq'); assert.ok(body().includes('data-sig="PP" data-g="izq" checked') && !body().includes('data-sig="PP" data-g="der" checked')); ch('PP', 'der');
console.log('OK agrupaciones |', `izq=${n0(vIzq)} votos (${p2(vIzq / validos * 100)} %)`);
const saved = JSON.parse(localStorage._m.get(KEY)).byElection['municipales-2023']; assert.equal(saved.PSOE, 'izq'); assert.equal(saved.PP, 'der');   // v9: por convocatoria
assert.equal(createStore(localStorage).groupOf('PSOE'), 'izq', 'sobrevive a recargar'); assert.equal(createStore(mkLS()).groupOf('PSOE'), null, 'otro navegador: independiente');
await pick('28079'); openTool('ideologia'); if (els['#toolbody'].hidden) openTool('ideologia'); assert.ok(body().includes('data-sig="PSOE" data-g="izq" checked'), 'se conserva en otro municipio');
await pick('09059'); console.log('OK persistencia: localStorage por navegador y por siglas');

// ===== Parte 2: el mapa tiene límites propios; leyenda y atribución no se salen de él =====
const css = fs.readFileSync('css/app.css', 'utf8');
assert.ok(/#map\{[^}]*isolation:isolate[^}]*overflow:hidden/.test(css), '#map aislado (contiene los z-index de Leaflet) y con límites propios');
assert.ok(!/position:\s*(sticky|fixed)/.test(css), 'sin posiciones sticky ni fixed');
assert.ok(/<main>\s*<div id="map"><\/div>/.test(idx) && idx.indexOf('id="toolbar"') > idx.indexOf('</main>'), 'franja inferior en su propio espacio del flujo, tras el contenedor del mapa');
assert.equal(ROs.length, 1); assert.equal(ROobs[0], els['#map']); const inv0 = rec.inval; ROs[0](); assert.ok(rec.inval > inv0, 'el mapa se actualiza al cambiar de tamaño');
const inv1 = rec.inval; page('concejales'); cruces(); page('mapa'); assert.ok(rec.inval > inv1, 'se actualiza al volver a la pestaña Mapa');
console.log('OK mapa: contenedor aislado, sin posiciones fijas, se redimensiona solo');

// ===== Histórico (pestaña principal): mismo mapa, panel propio, sin menú inferior =====
page('historico'); await new Promise(r => setTimeout(r, 50));
assert.equal(els['#hx'].hidden, false); assert.equal(els['main'].hidden, false, 'Histórico usa el mapa'); for (const k of ['#dh', '#cx', '#toolbar', '#dx', '#dxnav']) assert.equal(els[k].hidden, true, k + ' oculto en Histórico');
assert.ok(els['#hx'].innerHTML.includes('Histórico') && els['#hx'].innerHTML.includes('Municipales 2019') && els['#hx'].innerHTML.includes('Comparabilidad territorial'), 'Histórico muestra la comparación con 2019');
assert.ok(rec.legend.innerHTML.includes('Comparabilidad de secciones'), 'el mapa pasa a comparabilidad al entrar en Histórico');
page('mapa'); assert.equal(els['#hx'].hidden, true); assert.equal(els['#toolbar'].hidden, false); assert.ok(!rec.legend.innerHTML.includes('Comparabilidad'), 'al volver a Mapa se sale de los modos del histórico');
console.log('OK Histórico como sección principal');

// ===== Parte 3: Cruces (Diagnóstico › Cruces; antes la pestaña principal «Análisis») =====
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);
cruces(); assert.equal(els['#cx'].hidden, false); assert.equal(els['#dxnav'].hidden, false, 'barra del Diagnóstico visible en Cruces'); for (const k of ['main', '#dh', '#toolbar', '#dx']) assert.equal(els[k].hidden, true, k + ' oculto en Cruces');
const cxh = () => els['#cx'].innerHTML, stat = k => +cxh().match(new RegExp(`data-stat="${k}" data-v="([^"]+)"`))[1], cxClick = (k, d) => els['#cx'].onclick({ target: { closest: s => s === k ? { dataset: d } : null } }), cxSet = (ax, f, value) => els['#cx'].onchange({ target: { dataset: { ax, f }, value } });
assert.ok(cxh().includes('Los datos representan secciones censales, no personas individuales') && cxh().includes('Debe evitarse la falacia ecológica'), 'advertencia metodológica');
assert.ok(Object.keys(bur.s).every(k => !cxh().includes(k)), 'ningún código de sección (CUSEC) aparece en la interfaz de Cruce');
assert.ok(!/\bCruce\b/.test(cxh()) && !/\bCruce\b/.test(idx) && !/>Análisis</.test(idx), 'ninguna etiqueta visible dice Cruce ni Análisis'); assert.ok(cxh().includes('Diagnóstico › Cruces ·') && cxh().includes('Cruces sugeridos:'), 'títulos y rótulos del apartado: Cruces');
{ const small = JSON.parse(fs.readFileSync('data/municipales-2023/index.json')).find(x => x[3] === 1)[0]; await pick(small); assert.ok(els['#cx'].innerHTML.includes('usar Cruces'), 'mensaje sin datos: Cruces'); await pick('09059'); }
const tips = () => [...cxh().matchAll(/<circle[^>]*data-tip="([^"]*)"/g)].map(m => m[1]); assert.equal(tips().length, 147); assert.ok(tips().every(t => /^Distrito \d\d - Sección \d{3}\n/.test(t)), 'puntos identificados como Distrito XX - Sección XXX');
const naiveReg = (xs, ys) => { const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; let sxy = 0, sxx = 0, syy = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; }); return { slope: sxy / sxx, r: sxy / Math.sqrt(sxx * syy), n }; };
const SEC = Object.values(bur.s), part = s => (s[1] + s[2] + s[3]) / s[0] * 100, valid = s => s[3] + s[1], vo = (s, cs) => cs.reduce((a, c) => a + (s[4][c] || 0), 0);
let R = naiveReg(SEC.map(part), SEC.map(s => s[4][cod('PSOE')] / valid(s) * 100)); assert.equal(stat('n'), 147); near(stat('pendiente'), R.slope); near(stat('r'), R.r); near(stat('R²'), R.r ** 2);   // preset inicial: participación vs % PSOE
assert.ok(cxh().includes('Participación (%)') && cxh().includes('% de voto · PSOE'), 'nombres de ambos ejes');
// filtros: cambian los resultados
const key0 = cxh().match(/data-win="([^"]+)"/)[1]; cxClick('[data-win]', { win: key0 }); const nF = stat('n'); assert.ok(nF < 147, 'excluir una candidatura ganadora reduce n'); cxClick('[data-resetf]', {}); assert.equal(stat('n'), 147, 'restablecer filtros');
cxClick('[data-grp]', { grp: 'der' }); assert.ok(stat('n') < 147, 'filtro por agrupación líder'); cxClick('[data-resetf]', {});
els['#cx'].onchange({ target: { dataset: { flt: 'incomplete' }, checked: false } }); assert.equal(stat('n'), 147);   // Burgos no tiene secciones incompletas
// variables: censo vs votantes (independiente) y Ideología / Suma integradas
cxSet('x', 'kind', 'censo'); cxSet('y', 'kind', 'votantes'); R = naiveReg(SEC.map(s => s[0]), SEC.map(s => s[1] + s[2] + s[3])); near(stat('r'), R.r); near(stat('pendiente'), R.slope);
cxSet('y', 'kind', 'grupo'); cxSet('y', 'f', 'izq'); els['#cx'].onchange({ target: { dataset: { ax: 'y', f: 'group' }, value: 'izq' } });
R = naiveReg(SEC.map(s => s[0]), SEC.map(s => vo(s, [cod('PSOE'), cod('PODEMOS-IU-AV')]) / valid(s) * 100)); assert.ok(cxh().includes('% de voto · Ideología: Izquierdas')); near(stat('r'), R.r, 1e-9);
els['#toolbody'].onchange({ target: { dataset: { cod: cod('PP') }, checked: true, id: '' } });   // Suma: PSOE + PP
cxSet('y', 'kind', 'suma'); R = naiveReg(SEC.map(part), SEC.map(s => vo(s, [cod('PSOE'), cod('PP')]) / valid(s) * 100)); cxSet('x', 'kind', 'part'); assert.ok(cxh().includes('Suma (PSOE + PP)')); near(stat('r'), R.r, 1e-9);
// sin datos: la agrupación «No alineadas» no tiene candidaturas -> aviso, sin ceros inventados
els['#cx'].onchange({ target: { dataset: { ax: 'y', f: 'kind' }, value: 'grupo' } }); els['#cx'].onchange({ target: { dataset: { ax: 'y', f: 'group' }, value: 'na' } });
assert.ok(/no tiene candidaturas asignadas/.test(cxh()) && cxh().includes('No hay secciones con datos válidos') && stat('n') === 0, 'sin datos: aviso y n = 0');
// accesos rápidos
const ids = [...cxh().matchAll(/data-preset="([^"]+)"/g)].map(m => m[1]); assert.deepEqual(ids, ['part-cand', 'part-grupo', 'part-idx', 'cand-cand', 'cand-grupo', 'censo-part', 'peso-pct']);
for (const id of ids) { cxClick('[data-preset]', { preset: id }); assert.ok(stat('n') > 0 && tips().length > 0, 'preset ' + id); }
cxClick('[data-preset]', { preset: 'censo-part' }); assert.ok(cxh().includes('Censo electoral') && cxh().includes('Participación (%)'));
cxClick('[data-preset]', { preset: 'peso-pct' }); assert.ok(cxh().includes('Peso en el voto municipal (%) · PSOE'));
// información emergente
const tp = tips()[0]; els['#cx'].onmouseover({ target: { closest: () => ({ dataset: { tip: tp } }) }, clientX: 50, clientY: 60 }); assert.equal(els['#cxTip'].textContent, tp); assert.equal(els['#cxTip'].hidden, false); els['#cx'].onmouseout(); assert.equal(els['#cxTip'].hidden, true);
cxClick('[data-swap]', {}); page('mapa'); assert.equal(els['main'].hidden, false); assert.equal(els['#toolbar'].hidden, false); assert.equal(els['#cx'].hidden, true);
console.log('OK Cruces (dentro de Diagnóstico): variables correctas, filtros, Ideología/Suma, ausentes y accesos rápidos');

// ===== Diagnóstico (sección principal): Situación, Fortalezas y debilidades, Competitividad, Cruces y Síntesis =====
{ const DG = await import('../js/diagnostico.js?v=13'), dx = () => els['#dx'].innerHTML, dxClick = (k, d) => els['#dx'].onclick({ target: { closest: s => s === k ? { dataset: d } : null } });
  page('mapa'); page('diagnostico'); dxSub('situacion');   // al volver se recuerda el último subapartado (aquí, Cruces)
  assert.equal(els['#dxnav'].hidden, false); assert.equal(els['main'].hidden, false, 'Diagnóstico usa el mapa'); assert.equal(els['#dx'].hidden, false); for (const k of ['#hx', '#cx', '#dh', '#toolbar']) assert.equal(els[k].hidden, true, k + ' oculto en Diagnóstico');
  assert.deepEqual([...els['#dxnav'].innerHTML.matchAll(/data-dxsub="\w+"[^>]*>([^<]+)</g)].map(m => m[1]), ['Situación electoral', 'Fortalezas y debilidades', 'Competitividad electoral', 'Cruces', 'Síntesis'], 'subapartados del Diagnóstico');
  assert.ok(dx().includes('Situación electoral') && dx().includes('Lectura automática') && dx().includes('Diferencias con las demás candidaturas'), 'ficha de situación');
  assert.ok(!/D'Hondt|escaño|barrera/.test(dx()), 'sin D\'Hondt en Situación'); assert.ok(rec.legend.innerHTML.includes('% s/ válidos: PSOE'), 'mapa: % de voto de la candidatura del Diagnóstico');
  // candidatura propia del Diagnóstico (no cambia la del Mapa) y recordada por siglas al cambiar de municipio en la misma convocatoria
  const iu = cod('PODEMOS-IU-AV'); els['#dxnav'].onchange({ target: { id: 'dxCand', value: iu } }); assert.ok(dx().includes('<b>PODEMOS-IU-AV</b>') && rec.legend.innerHTML.includes('PODEMOS-IU-AV'));
  const R = DG.diagnose({ m: bur, cands: res09.cands, cod: iu, groupOf: () => null, groups: [], secLabel: id => id });
  // Fortalezas: mapa = tabla
  dxSub('fortalezas'); assert.ok(rec.legend.innerHTML.includes('Fortalezas y debilidades') && dx().includes('A · Secciones fuertes') && dx().includes('D · Tabla de secciones'));
  const COL = { fd: '#542788', dd: '#b35806' }; for (const k of ['fd', 'dd']) assert.equal(rec.layers.filter(l => l.style.fillColor === COL[k]).length, R.SX.counts[k], 'mapa = clasificación ' + k);
  const sid = dx().match(/data-dxsec="(\d+)"/)[1]; dxClick('[data-dxsec]', { dxsec: sid }); assert.equal(rec.opened, sid, 'pulsar una fila localiza la sección en el mapa');
  const p0 = rec.layers.find(l => l.f.properties.id === sid).pop(); assert.ok(p0.includes('Diferencia con su media municipal') && p0.includes('Clasificación'), 'ficha de la sección en el mapa');
  dxClick('[data-dxsort]', { dxsort: 'v' }); assert.ok(/data-dxsort="v"[^>]*>Votos ▼/.test(dx()), 'tabla ordenable'); els['#dx'].onchange({ target: { dataset: { dxf: 'cat' }, value: 'dd' } }); assert.ok(dx().includes(`${R.SX.counts.dd} secciones ·`), 'tabla filtrable');
  dxClick('[data-dxinfo]', { dxinfo: 'dx-crit' }); assert.ok(dx().includes('Por qué este criterio'), 'ayuda contextual');
  // Competitividad: rival y margen ajustables; mapa de diferencias
  dxSub('competitividad'); assert.ok(dx().includes('Proximidad no es transferencia') && dx().includes('A · Distancia') && dx().includes('B · Competencia territorial'));
  assert.ok(rec.legend.innerHTML.includes('PODEMOS-IU-AV − DCD'), 'mapa: diferencia con la candidatura más próxima');
  els['#dx'].onchange({ target: { dataset: { dxf: 'rival' }, value: cod('PSOE') } }); assert.ok(rec.legend.innerHTML.includes('− PSOE'));
  els['#dx'].onchange({ target: { dataset: { dxf: 'thr' }, value: '2,5' } }); assert.ok(dx().includes('a ≤ 2,5 p.'), 'margen de proximidad con coma decimal');
  // Síntesis
  dxSub('sintesis'); assert.ok(dx().includes('¿Cuál es la posición electoral de la candidatura?') && dx().includes('¿Qué aspectos merecen un análisis más detallado?') && dx().includes('tag-obs') && dx().includes('tag-it'));
  // Cruces dentro del Diagnóstico y vuelta
  dxSub('cruces'); assert.equal(els['main'].hidden, true); assert.equal(els['#cx'].hidden, false); assert.ok(els['#cx'].innerHTML.includes('Cruces sugeridos:'));
  dxSub('situacion'); assert.equal(els['main'].hidden, false); assert.equal(els['#cx'].hidden, true);
  // Mapa intacto al volver; la candidatura del Diagnóstico se recuerda en otro municipio (por siglas, misma convocatoria)
  page('mapa'); assert.ok(rec.legend.innerHTML.includes('Participación'), 'al volver a Mapa se sale de los modos del Diagnóstico'); assert.equal(els['#dxnav'].hidden, true);
  await pick('28079'); page('diagnostico'); assert.ok(dx().includes('<b>PODEMOS-IU-AV</b>'), 'misma candidatura (por siglas) en Madrid'); page('mapa'); await pick('09059'); page('mapa');
  console.log('OK Diagnóstico: navegación, cinco subapartados, mapa = tabla, localizar sección, orden y filtros, rival y margen, Cruces dentro');
}

// 5) D'Hondt: independiente del módulo (implementación ingenua)
// Implementación ingenua con enteros exactos. `against`: en empates absolutos (mismo cociente y votos) se desfavorece a esa candidatura.
const naive = (votes, V, N, against) => { const e = Object.entries(votes).filter(([, v]) => v * 100 >= 5 * V && v > 0), s = Object.fromEntries(e.map(([c]) => [c, 0])); for (let i = 0; i < N; i++) { let b = null; for (const [c, v] of e) { const d = b ? v * (s[b.c] + 1) - b.v * (s[c] + 1) : 1; if (!b || d > 0 || (d === 0 && (v > b.v || (v === b.v && b.c === against)))) b = { c, v }; } s[b.c]++; } return s; };
page('concejales'); const dh = els['#dh'].innerHTML; assert.ok(dh.includes('Barrera legal del 5 %') && dh.includes('Tabla de cocientes') && dh.includes('Simulador') && dh.includes('Burgos'));
const votes = Object.fromEntries(Object.entries(bur.off).map(([c, [v]]) => [c, v])), N = bur.t[4], base = naive(votes, validos, N);
for (const [c, [, conc]] of Object.entries(bur.off)) assert.equal(base[c] || 0, conc, 'reparto = oficial: ' + res09.cands[c]);
console.log('OK reparto D\'Hondt Burgos = oficial:', Object.entries(base).map(([c, s]) => res09.cands[c] + ' ' + s).join(', '));
const excl = Object.entries(votes).filter(([, v]) => v * 100 < 5 * validos); assert.ok(excl.length > 0 && dh.includes('Excluida del reparto'), 'excluidas por la barrera'); for (const [c] of excl) assert.ok(dh.includes(res09.cands[c]));
for (const sg of ['PP', 'VOX', 'PODEMOS-IU-AV']) {
  els['#dh'].onchange({ target: { id: 'dhCand', value: cod(sg) } }); const h = els['#dh'].innerHTML, m = h.match(/le han faltado <b>([\d.]+) votos<\/b>/); assert.ok(m, sg);
  const shown = +m[1].replace(/\./g, ''); let x = 0; while (true) { const v2 = { ...votes, [cod(sg)]: votes[cod(sg)] + x }, s2 = naive(v2, validos + x, N, cod(sg)); if ((s2[cod(sg)] || 0) > (base[cod(sg)] || 0)) break; /* gana aun si los empates absolutos se resuelven en su contra */ x++; if (x > 1e6) throw new Error('sin solución'); }
  assert.equal(shown, x, 'votos necesarios (fuerza bruta) ' + sg); console.log(`OK votos necesarios ${sg}: ${shown} (fuerza bruta: ${x})`);
}
// 4) simulación
const sg = 'VOX'; els['#dh'].onchange({ target: { id: 'dhCand', value: cod(sg) } }); const need = +els['#dh'].innerHTML.match(/le han faltado <b>([\d.]+) votos/)[1].replace(/\./g, '');
els['#dh'].onchange({ target: { id: 'dhExtra', value: String(need - 1) } }); assert.ok(/no<\/b> consigue un concejal adicional/.test(els['#dh'].innerHTML), 'con x-1 no basta');
els['#dh'].onclick({ target: { closest: () => ({ dataset: { act: 'need' } }) } }); assert.ok(/pasa de \d+ a <b>\d+<\/b> concejales/.test(els['#dh'].innerHTML), 'con x sí'); assert.ok(els['#dh'].innerHTML.includes('Simulado'));
els['#dh'].onclick({ target: { closest: () => ({ dataset: { act: 'reset' } }) } }); page('mapa'); assert.equal(els['main'].hidden, false);
// ===== Concejales ampliado (Burgos: 27 concejales, mayoría absoluta 14) =====
await pick('09059'); els['#mode'].onchange({ target: { value: 'participacion' } }); page('concejales'); els['#dh'].onchange({ target: { id: 'dhCand', value: cod('PP') } });
let dh2 = els['#dh'].innerHTML; for (const t of ['Resumen del reparto', 'Competitividad electoral', 'Candidatura seleccionada', 'Coste del siguiente concejal', 'Simulador', 'Mayorías del pleno', 'Barrera legal del 5 %', 'Tabla de cocientes']) assert.ok(dh2.includes(t), t);
const st = l => +dh2.match(new RegExp(`<b>(\\d+)</b><span>${l}</span>`))[1], valid2 = bur.t[3] + bur.t[1], offs = Object.entries(bur.off).map(([c, [v, k]]) => ({ c, v, k })).sort((a, b) => b.v - a.v);
assert.equal(st('concejales'), 27); assert.equal(st('candidaturas presentadas'), offs.length); assert.equal(st('superan la barrera del 5 %'), offs.filter(o => o.v * 100 >= 5 * valid2).length); assert.equal(st('obtienen representación'), offs.filter(o => o.k > 0).length); assert.equal(st('mayoría absoluta'), 14);
assert.ok(dh2.includes(`<dt>Diferencia de votos</dt><dd><b>${n0(offs[0].v - offs[1].v)}</b>`) && dh2.includes(`<dd><b>${offs[0].k - offs[1].k}</b> (${offs[0].k} − ${offs[1].k})`), 'competitividad: diferencia de votos y de concejales');
assert.ok(dh2.includes(`<b>${p2((offs[0].v - offs[1].v) / valid2 * 100)}</b> puntos`), 'diferencia porcentual sobre votos válidos');
assert.ok(dh2.includes(`<b>${n0(2073)}</b>`) && dh2.includes(`<b>${n0(1565)}</b>`), 'coste del siguiente concejal: PP 2.073 y VOX 1.565 (= fuerza bruta)');
assert.ok(dh2.includes('Mayoría absoluta: <b>14</b> de 27') && dh2.includes('Ninguna candidatura la alcanza por sí sola') && dh2.includes('PSOE <span class="mut">12</span> + PP <span class="mut">11</span>') && dh2.includes('PP <span class="mut">11</span> + VOX <span class="mut">4</span>') && dh2.includes('no suponen que exista ningún acuerdo político real'), 'mayorías');
assert.ok(/<sup>27<\/sup>/.test(dh2) && dh2.includes('class="r w last3"') || dh2.includes('last3'), 'orden de adjudicación y últimos concejales destacados');
els['#dh'].onchange({ target: { id: 'dhCand', value: cod('VOX') } }); dh2 = els['#dh'].innerHTML; assert.ok(dh2.includes(`<b>+${n0(1565)}</b>`), 'tramos de simulación: primer cambio con 1.565 votos');
els['#dh'].onclick({ target: { closest: () => ({ dataset: { act: 'need' } }) } }); assert.ok(els['#dh'].innerHTML.includes('class="reached"') && els['#dh'].innerHTML.includes('Simulado') && els['#dh'].innerHTML.includes('badge-sim'), 'oficial y simulado diferenciados'); page('mapa');
console.log('OK Concejales: resumen, competitividad, coste, mayorías, tramos y tabla (Burgos)');

// discrepancia entre la suma de secciones y el total oficial: se informa, no se oculta
let disc = null; for (const f of fs.readdirSync('data/municipales-2023/res')) { const j = JSON.parse(fs.readFileSync('data/municipales-2023/res/' + f)); for (const [mun, x] of Object.entries(j.muni)) { if (!x.off || x.small) continue; const sums = {}; for (const s of Object.values(x.s)) for (const [c, v] of Object.entries(s[4])) sums[c] = (sums[c] || 0) + v; const bad = Object.entries(x.off).find(([c, [v]]) => (sums[c] || 0) !== v); if (bad) { disc = { mun, cod: bad[0], sum: sums[bad[0]] || 0, off: bad[1][0] }; break; } } if (disc) break; }
assert.ok(disc, 'existe al menos una discrepancia en los datos de origen'); await pick(disc.mun); els['#cand'].onchange({ target: { value: disc.cod } }); if (els['#toolbody'].hidden === false) click('#toolbody', '[data-closetool]', '1'); openTool('fortaleza');
assert.ok(els['#toolbody'].innerHTML.includes('Discrepancia en los datos de origen') && els['#toolbody'].innerHTML.includes(`${n0(disc.sum)} votos y el total oficial del municipio ${n0(disc.off)}`), 'aviso de discrepancia suma de secciones vs oficial'); click('#toolbody', '[data-closetool]', '1');
console.log(`OK discrepancia informada (${disc.mun}: secciones ${disc.sum} vs oficial ${disc.off})`);
// ===== Fortaleza ampliada: indicadores, concentración (HHI) y comparación; el mapa y las tablas dan lo mismo =====
await pick('09059'); els['#mode'].onchange({ target: { value: 'participacion' } }); if (els['#toolbody'].hidden === false) click('#toolbody', '[data-closetool]', '1'); openTool('fortaleza');
const tb = () => els['#toolbody'].innerHTML, fsub = k => click('#toolbody', '[data-fsub]', k), pcs = v => v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %', f4 = v => v.toLocaleString('es-ES', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const psoe = cod('PSOE'), Vp = SEC.reduce((a, s) => a + (s[4][psoe] || 0), 0), BVp = SEC.reduce((a, s) => a + valid(s), 0), top5 = SEC.map(s => s[4][psoe] || 0).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0) / Vp * 100;
assert.ok(tb().includes('Secciones con datos válidos') && tb().includes(`<dd>${n0(Vp)}</dd>`) && tb().includes(pcs(Vp / BVp * 100)), 'votos totales y % municipal');
assert.ok(tb().includes(`<dt>Secciones por encima de su media municipal</dt><dd>${SEC.filter(s => (s[4][psoe] || 0) * BVp > valid(s) * Vp).length}</dd>`) && tb().includes('<td class="r">143</td>') && tb().includes(pcs(top5)), 'indicadores de fortaleza y top 5');
fsub('concentracion'); const hhi = SEC.reduce((a, s) => a + ((s[4][psoe] || 0) / Vp) ** 2, 0); assert.ok(tb().includes(`<b>${f4(hhi)}</b>`) && tb().includes('No mide la concentración del voto entre candidaturas'), 'HHI = Σ (votos sección / votos candidatura)²');
const topId = Object.entries(bur.s).sort((a, b) => (b[1][4][psoe] || 0) - (a[1][4][psoe] || 0))[0][0], pesoTop = (bur.s[topId][4][psoe] / Vp * 100);
assert.equal((tb().match(/<tr><td>Distrito/g) || []).length, 15, 'las 15 mayores'); click('#toolbody', '[data-fall]', '1'); assert.equal((tb().match(/<tr><td>Distrito/g) || []).length, 147, 'todas las secciones'); click('#toolbody', '[data-fall]', '1');
click('#toolbody', '[data-viewmode]', 'peso'); assert.ok(rec.legend.innerHTML.includes('Peso de la sección en el voto de PSOE'), 'leyenda del mapa de peso');
const lt = rec.layers.find(l => l.f.properties.id === topId); assert.ok(lt.tip().includes(p2(pesoTop)) && lt.pop().includes(`Peso en el voto de la candidatura: <b>${p2(pesoTop)} %</b>`) && lt.pop().includes('Distrito') && tb().includes(`<td class="r">${p2(pesoTop)}</td>`), 'mapa y tabla: mismo peso en la sección de más votos');
// comparación PSOE (A) y PP (B): recuentos independientes = tabla = mapa
fsub('comparacion'); const pp = cod('PP'), Vq = SEC.reduce((a, s) => a + (s[4][pp] || 0), 0), strong = (v, s, V) => v * BVp * 2 > 3 * valid(s) * V;
let both = 0, onlyA = 0, onlyB = 0, neither = 0, aHi = 0; for (const s of SEC) { const a = strong(s[4][psoe] || 0, s, Vp), b = strong(s[4][pp] || 0, s, Vq); a && b ? both++ : a ? onlyA++ : b ? onlyB++ : neither++; if ((s[4][psoe] || 0) * valid(s) * Vq > (s[4][pp] || 0) * valid(s) * Vp) aHi++; }
const cnt = l => +tb().match(new RegExp(`<dt>${l}</dt><dd>(\\d+)</dd>`))[1];
assert.equal(cnt('Ambas con presencia elevada'), both); assert.equal(cnt('Solo PSOE con presencia elevada'), onlyA); assert.equal(cnt('Solo PP con presencia elevada'), onlyB); assert.equal(cnt('Ninguna de las dos'), neither); assert.equal(cnt('Mayor índice de PSOE'), aHi);
click('#toolbody', '[data-viewmode]', 'comp'); const col = c => rec.layers.filter(l => l.style.fillColor === c).length; assert.equal(col('#7b3294'), both); assert.equal(col('#1f77b4'), onlyA); assert.equal(col('#ff7f0e'), onlyB); assert.ok(rec.legend.innerHTML.includes('Comparación'), 'mapa de comparación = tabla');
assert.ok(rec.layers[0].tip().startsWith('Distrito') && rec.layers[0].pop().includes('índice'), 'comparación: tooltip y popup');
els['#toolbody'].onchange({ target: { dataset: { cmp: 'b' }, value: 'g:der' } }); assert.ok(tb().includes('Derechas') && tb().includes('Ideología: Derechas'), 'comparar con una agrupación de Ideología');
els['#toolbody'].onchange({ target: { dataset: { cmp: 'map' }, value: 'mayor' } }); assert.ok(rec.legend.innerHTML.includes('quién tiene mayor índice'));
info('fortaleza'); for (const t of ['HHI', 'Mismo porcentaje, distinta implantación', 'Concentración del voto', 'un valor mayor indica más concentración territorial', 'No mide la concentración del voto entre candidaturas']) assert.ok(sect('fortaleza').includes(t), 'explicación: ' + t);
click('#toolbody', '[data-closetool]', '1'); els['#mode'].onchange({ target: { value: 'participacion' } });
console.log('OK Fortaleza: indicadores, HHI, top 5, peso, comparación y explicaciones; mapa = tabla');

// 10) rutas relativas
assert.ok(raw.length >= 5 && raw.every(u => !/^(\/|https?:)/.test(u)), 'todas las rutas de datos son relativas: ' + raw.slice(0, 3));
console.log('OK rutas relativas funcionan bajo /atlas/ (' + raw.length + ' peticiones, p. ej. ' + raw[0] + ')'); console.log('OK pruebas de la aplicación');
