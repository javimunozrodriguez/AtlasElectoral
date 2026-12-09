// Comprobación en Chromium real de las elecciones generales (fase 2): selector agrupado, Concejales oculto y retorno a Mapa,
// mapa y panel de una general, municipio < 250 hab. con mapa, Histórico y Diagnóstico › Evolución, y errores de consola.
// Uso: PLAYWRIGHT=$(npm root -g)/playwright node tests/visual/comprueba_generales.mjs <carpeta servida: index.html + js/ css/ data/>
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
const shim = new URL('.', import.meta.url).pathname, root = process.argv[2], ok = [];
const T = f => f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : f.endsWith('.css') ? 'text/css' : 'application/json';
const srv = http.createServer((q, w) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { w.writeHead(404); return w.end(); } w.writeHead(200, { 'content-type': T(f) }); fs.createReadStream(f).pipe(w); }).listen(8831);
const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1366, height: 820 } }), errs = [];
await pg.route('**/leaflet.css', r => r.fulfill({ body: fs.readFileSync(shim + 'leaflet_shim.css', 'utf8'), contentType: 'text/css' }));
await pg.route('**/leaflet.js', r => r.fulfill({ body: fs.readFileSync(shim + 'leaflet_shim.js', 'utf8'), contentType: 'application/javascript' }));
await pg.route('**/tile.openstreetmap.org/**', r => r.fulfill({ status: 204 }));
pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
const check = (c, m) => { assert.ok(c, m); ok.push(m); };
const pick = async (q, code) => { await pg.click('.main-nav [data-view=mapa]').catch(() => {}); await pg.fill('#q', q); await pg.waitForSelector(`#results li[data-m="${code}"]`); await pg.click(`#results li[data-m="${code}"]`); await pg.waitForTimeout(1800); };
await pg.goto('http://127.0.0.1:8831/index.html'); await pg.waitForSelector('.ver:not(:empty)'); await pg.waitForTimeout(800);
const groups = await pg.$$eval('#elec optgroup', g => g.map(x => [x.label, [...x.children].map(o => o.value)]));
check(JSON.stringify(groups) === JSON.stringify([['Municipales', ['municipales-2023', 'municipales-2019', 'municipales-2015', 'municipales-2011', 'municipales-2007']], ['Generales', ['generales-2023', 'generales-2019-11', 'generales-2019-04', 'generales-2016', 'generales-2015', 'generales-2011', 'generales-2008']]]), 'selector único agrupado (Municipales / Generales), de la más reciente a la más antigua');
check(await pg.$eval('#elec', s => s.value) === 'municipales-2023', 'se abre la municipal más reciente');
await pick('Burgos', '09059'); await pg.click('.main-nav [data-view=concejales]'); await pg.waitForTimeout(600);
check(await pg.isVisible('#dh') && await pg.isVisible('.main-nav [data-view=concejales]'), 'municipales: Concejales visible');
await pg.selectOption('#elec', 'generales-2023'); await pg.waitForTimeout(2500);
check(await pg.isHidden('.main-nav [data-view=concejales]') && await pg.isHidden('#dh') && await pg.isVisible('#map'), 'general: «Concejales» oculto y vuelta a «Mapa»');
const np = await pg.$$eval('#map path', p => p.length), panel = await pg.innerText('#panel');
check(np === 147 && /PP|PSOE/.test(panel) && !/Conc\./.test(panel) && !/Concejales a elegir/.test(panel) && !/D'Hondt|Barrera/.test(panel), `general: mapa (${np} secciones) y panel sin concejales ni D'Hondt`);
await pg.click('[data-tm=pct]'); await pg.waitForTimeout(300); check(/%/.test(await pg.innerText('#panel')), 'general: porcentajes');
await pick('Abajas', '09001'); const ns = await pg.$$eval('#map path', p => p.length);
check(ns >= 1 && !/menos de 250/i.test(await pg.innerText('#panel')), `general: municipio < 250 hab. (Abajas) con mapa (${ns} polígono/s) y resultados`);
await pick('Burgos', '09059'); await pg.click('.main-nav [data-view=historico]'); await pg.waitForTimeout(2500);
const ref0 = await pg.$eval('#hx select[data-evo=ref]', s => s.value); await pg.selectOption('#hx select[data-evo=ref]', 'municipales-2023'); await pg.waitForTimeout(2000);
const hx = await pg.innerText('#hx'); if (process.env.DBG) console.log(ref0, hx.split('\n').filter(l => /Concejal|No aplica|Comparab|Variaci|Generales 2023|Municipales 2023/.test(l)).join(' | '));
check(!!ref0 && /No aplica/.test(hx) && /147 comparables/.test(hx), 'Histórico: general frente a municipal (misma cartografía), 147 de 147 secciones comparables por correspondencia directa; concejales «No aplica»');
await pg.click('.main-nav [data-view=diagnostico]'); await pg.waitForTimeout(800); await pg.click('#dxnav [data-dxsub=evolucion]'); await pg.waitForTimeout(3000);
const inc = await pg.$$eval('#dx input[data-evinc]', x => x.filter(i => i.checked).map(i => i.dataset.evinc)), pts = await pg.$$eval('#dx .ev-svg .ev-pt', x => x.length);
check(JSON.stringify(inc.sort()) === JSON.stringify(['generales-2008', 'generales-2011', 'generales-2015', 'generales-2016', 'generales-2019-04', 'generales-2019-11', 'generales-2023']) && pts >= 1, `Evolución (vista general): por defecto solo generales (${inc.length}), ${pts} punto/s`);
const yl = await pg.$$eval('#dx .ev-svg text.yr', x => x.map(t => t.textContent)); check(yl.includes('abr 2019') && yl.includes('nov 2019'), 'Evolución: rótulos «abr 2019» / «nov 2019» ' + JSON.stringify(yl));
// Histórico: general frente a municipal → aviso metodológico y sin variación de participación; entre generales, sin aviso
const hxMixed = await pg.innerText('#hx'), evopartMixed = await pg.$('#hx [data-viewmode=evopart]');
check(/Aviso metodológico/.test(hxMixed) && /No equiparable/.test(hxMixed) && !evopartMixed, 'Histórico mixto: aviso metodológico, participación «No equiparable» y sin mapa de variación de participación');
await pg.click('.main-nav [data-view=historico]'); await pg.waitForTimeout(800); await pg.selectOption('#hx select[data-evo=ref]', 'generales-2019-11'); await pg.waitForTimeout(2000);
const hxSame = await pg.innerText('#hx'); check(!/Aviso metodológico/.test(hxSame) && !!(await pg.$('#hx [data-viewmode=evopart]')), 'Histórico entre generales: sin aviso y con variación de participación');
// Diagnóstico con una general: todos los subapartados
await pg.click('.main-nav [data-view=diagnostico]'); await pg.waitForTimeout(800);
for (const k of ['situacion', 'fortalezas', 'competitividad', 'sintesis']) { await pg.click(`#dxnav [data-dxsub=${k}]`).catch(() => {}); await pg.waitForTimeout(700); }
const dxl = (await pg.innerText('#dx')).length; await pg.click('#dxnav [data-dxsub=cruces]'); await pg.waitForTimeout(1200);
check(dxl > 500 && (await pg.$$eval('#cx svg circle', x => x.length)) === 147, 'Diagnóstico con una general: Situación, Fortalezas, Competitividad, Síntesis y Cruces (147 secciones)');
// Evolución mixta (vista municipal): se marcan las generales, candidatura principal y una de comparación elegidas a mano en cada convocatoria
await pg.selectOption('#elec', 'municipales-2023'); await pg.waitForTimeout(2500); await pg.click('.main-nav [data-view=diagnostico]'); await pg.waitForTimeout(800);
await pg.click('#dxnav [data-dxsub=evolucion]'); await pg.waitForTimeout(3000);
check(!/Aviso metodológico/.test(await pg.innerText('#dx')), 'Evolución solo municipales: sin aviso');
for (const g of ['generales-2008', 'generales-2011', 'generales-2015', 'generales-2016', 'generales-2019-04', 'generales-2019-11', 'generales-2023']) { await pg.check(`#dx input[data-evinc="${g}"]`); await pg.waitForTimeout(900); }
const pickOpt = async (sel, re) => { if (!(await pg.$(sel)) || await pg.$eval(sel, e => e.disabled)) return ''; const v = await pg.$$eval(sel + ' option', (o, r) => (o.find(x => new RegExp(r).test(x.textContent) && !x.disabled) || {}).value || '', re); if (v) { await pg.selectOption(sel, v); await pg.waitForTimeout(900); } return v; };
const ALL = ['municipales-2007', 'generales-2008', 'municipales-2011', 'generales-2011', 'municipales-2015', 'generales-2015', 'generales-2016', 'generales-2019-04', 'municipales-2019', 'generales-2019-11', 'municipales-2023', 'generales-2023'];
for (const g of ALL) await pickOpt(`#dx select[data-evsel="${g}"]`, '^PSOE');
await pickOpt('#dx select[data-evadd]', '^PP'); for (const g of ALL) await pickOpt(`#dx select[data-evcsel="${g}"]`, '^PP');
if (process.env.DBG) console.log(await pg.$$eval('#dx select[data-evsel]', x => x.map(e => [e.dataset.evsel, e.disabled, e.value, e.options.length])), await pg.$$eval('#dx input[data-evinc]', x => x.map(e => [e.dataset.evinc, e.checked])));
const dxt = await pg.innerText('#dx'), mainPts = await pg.$$eval('#dx .ev-svg .ev-pt.main', x => x.length), cmpPts = await pg.$$eval('#dx .ev-svg .ev-pt.cmp', x => x.length);
const xls = await pg.$$eval('#dx .ev-svg text.yr', x => x.map(t => t.textContent));
check(/Aviso metodológico/.test(dxt) && mainPts >= 6 && cmpPts >= 6, `Evolución mixta: aviso metodológico, ${mainPts} puntos de la principal y ${cmpPts} de la comparación con municipales y generales`);
check(xls.includes('abr 2019') && xls.includes('may 2019') && xls.includes('nov 2019') && xls.includes('jul 2023') && xls.includes('may 2023'), 'Evolución mixta: eje cronológico ' + JSON.stringify(xls));
await pg.click('#dx [data-evscope=sec]'); await pg.waitForTimeout(800); const so = await pg.$$eval('#dx select[data-evsec] option', o => o.filter(x => x.value).map(x => x.value));
await pg.selectOption('#dx select[data-evsec]', so[0]); await pg.waitForTimeout(1500); const secPts = await pg.$$eval('#dx .ev-svg .ev-pt', x => x.length);
check(secPts >= 4, `Evolución mixta por sección (${so[0]}): ${secPts} puntos con correspondencia territorial`);
await pg.click('#dx [data-evscope=muni]'); await pg.waitForTimeout(500);
await pg.selectOption('#elec', 'generales-2019-11'); await pg.waitForTimeout(2000); await pick('Vitoria', '01059'); await pg.click('#tabs [data-tab=resumen]'); await pg.waitForTimeout(500);
const w = await pg.innerText('#panel'); if (process.env.DBG) console.log(w.split('\n').filter(l => /polígono/.test(l)).join(' | ')); check(/sección\(es\) con resultados no tienen polígono/.test(w) && /Distrito 05 - Sección 039|05-039|Sección 039/.test(w), 'general nov. 2019: aviso de secciones con resultados sin polígono (Vitoria-Gasteiz)');
await pg.selectOption('#elec', 'municipales-2023'); await pg.waitForTimeout(2500); check(await pg.isVisible('.main-nav [data-view=concejales]'), 'de vuelta en municipales: Concejales visible');
check(errs.length === 0, 'sin errores de consola ' + JSON.stringify(errs.slice(0, 3)));
await b.close(); srv.close(); ok.forEach(m => console.log('OK  ' + m)); console.log(`OK generales en navegador (${ok.length} comprobaciones)`);
