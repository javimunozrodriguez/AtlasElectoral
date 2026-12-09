// Comprobación en Chromium real de las generales 2008, 2011, 2015 y 2016 (v19): selector, cartografía de cada año,
// Concejales oculto, avisos metodológicos (doble censo, posible acta duplicada, votantes calculados, truncación,
// delimitación incierta, mesa sin votos, alerta de alineación, sin cartografía, sin polígono), Histórico y Evolución.
// Uso: PLAYWRIGHT=$(npm root -g)/playwright node tests/visual/comprueba_generales_historicas.mjs <carpeta servida: index.html + js/ css/ data/>
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
const shim = new URL('.', import.meta.url).pathname, root = process.argv[2], ok = [], geoReq = [];
const T = f => f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : f.endsWith('.css') ? 'text/css' : 'application/json';
const srv = http.createServer((q, w) => { const u = decodeURIComponent(q.url.split('?')[0]); if (/\/data\/geo\//.test(u)) geoReq.push(u); const f = path.join(root, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { w.writeHead(404); return w.end(); } w.writeHead(200, { 'content-type': T(f) }); fs.createReadStream(f).pipe(w); }).listen(8832);
const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1366, height: 820 } }), errs = [];
await pg.route('**/leaflet.css', r => r.fulfill({ body: fs.readFileSync(shim + 'leaflet_shim.css', 'utf8'), contentType: 'text/css' }));
await pg.route('**/leaflet.js', r => r.fulfill({ body: fs.readFileSync(shim + 'leaflet_shim.js', 'utf8'), contentType: 'application/javascript' }));
await pg.route('**/tile.openstreetmap.org/**', r => r.fulfill({ status: 204 }));
pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
const check = (c, m, dbg) => { if (!c && dbg !== undefined) console.log('DBG', m, '\n', dbg); assert.ok(c, m); ok.push(m); };
const pick = async (q, code) => { await pg.click('.main-nav [data-view=mapa]').catch(() => {}); await pg.fill('#q', q); await pg.waitForSelector(`#results li[data-m="${code}"]`); await pg.click(`#results li[data-m="${code}"]`); await pg.waitForTimeout(1800); };
const elec = async id => { await pg.click('.main-nav [data-view=mapa]').catch(() => {}); await pg.selectOption('#elec', id); await pg.waitForTimeout(2500); };
const tab = async t => { await pg.click(`#tabs [data-tab=${t}]`); await pg.waitForTimeout(500); return pg.innerText('#panel'); };
// abre el popup de la sección cuyo rótulo contiene «Distrito DD - Sección SSS»
const popup = async lab => { const i = await pg.evaluate(lab => { const ps = [...document.querySelectorAll('#map path')]; for (let k = 0; k < ps.length; k++) { ps[k].dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); const t = document.querySelector('.leaflet-tooltip'); const s = t ? t.textContent : ''; ps[k].dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); if (s.includes(lab)) return k; } return -1; }, lab);
  if (i < 0) return ''; await pg.$$eval('#map path', (ps, i) => { const r = ps[i].getBoundingClientRect(); ps[i].dispatchEvent(new MouseEvent('click', { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true })); }, i); await pg.waitForTimeout(300); return pg.innerText('.leaflet-popup-content'); };

await pg.goto('http://127.0.0.1:8832/index.html'); await pg.waitForSelector('.ver:not(:empty)'); await pg.waitForTimeout(800);
const opts = await pg.$$eval('#elec option', o => o.map(x => x.value));
check(['generales-2016', 'generales-2015', 'generales-2011', 'generales-2008'].every(g => opts.includes(g)) && opts.length === 12, 'las cuatro generales nuevas aparecen en el selector (12 convocatorias en total)');

// 1. Cartografía de cada año y Concejales oculto
for (const [id, carto, prov] of [['generales-2008', '2008', '28'], ['generales-2011', '2011', '28'], ['generales-2015', '2015', '28'], ['generales-2016', '2016', '28']]) {
  geoReq.length = 0; await elec(id); await pick('Madrid', '28079');
  const np = await pg.$$eval('#map path', p => p.length), hid = await pg.isHidden('.main-nav [data-view=concejales]'), panel = await pg.innerText('#panel');
  check(geoReq.some(u => u.includes(`/data/geo/${carto}/${prov}`)) && !geoReq.some(u => !u.includes(`/data/geo/${carto}/`)) && np > 2000 && hid && !/Conc\.|D'Hondt/.test(panel), `${id}: carga la cartografía ${carto} (${np} secciones de Madrid), sin Concejales`, geoReq.join(' '));
}

// 2. Generales 2011: doble censo (Sotorribas) y posible acta duplicada (Sanlúcar de Barrameda)
await elec('generales-2011'); await pick('Sotorribas', '16909'); let r = await tab('resumen');
check(/737/.test(r) && /817/.test(r) && /Sotorribas|01-001-B/.test(r) && /193/.test(r) && /273/.test(r), '2011 Sotorribas: doble censo (oficial 737 / mesas 817) y nota del caso singular', r);
check(/CERA|exterior/i.test(r), '2011: aviso de convocatoria sobre el voto exterior (CERA)', r);
await pick('Sanlúcar de Barrameda', '11032'); r = await tab('resumen');
check(/acta duplicada/i.test(r), '2011 Sanlúcar: aviso de posible acta duplicada en el resumen del municipio', r);
let pp = await popup('Distrito 05 - Sección 007');
check(/acta duplicada/i.test(pp) && /05-007-A|05-007-B/.test(pp), '2011 Sanlúcar 05-007: el popup de la sección muestra la posible acta duplicada', pp);

// 3. Generales 2015: votantes calculados, nota de la suma, truncación, delimitación incierta
await elec('generales-2015'); await pick('Valencia', '46250'); r = await tab('resumen');
check(/Votantes \(calculados\)/.test(r) && /suma/i.test(r), '2015 Valencia: «Votantes (calculados)» y nota sobre la suma de candidaturas', r);
check(/delimitación incierta|límites de esta sección cambiaron/i.test(r), '2015 Valencia: aviso de delimitación incierta en el resumen', r);
r = await tab('resultados');
check(/PODEMOS-COM\s*\*/.test(r) && /truncación/i.test(r), '2015 Valencia: marca de posible truncación (PODEMOS-COM*) y nota al pie', r);
await pick('Albacete', '02003'); pp = await popup('Distrito 07 - Sección 007');
check(/Votantes \(calculados\)/.test(pp) && /delimitación incierta|límites/i.test(pp), '2015 Albacete 07-007: popup con votantes calculados y delimitación incierta', pp);
await pg.click('.main-nav [data-view=historico]'); await pg.waitForTimeout(2500);
await pg.selectOption('#hx select[data-evo=ref]', 'generales-2011'); await pg.waitForTimeout(2500); let hx = await pg.innerText('#hx');
check(/delimitación incierta/i.test(hx) && /comparables/.test(hx), '2015 frente a 2011 en el Histórico (Albacete): recuento de secciones con delimitación incierta junto a la categoría IoU', hx.slice(0, 1500));

// 4. Generales 2008: sin cartografía, mesa sin votos, alerta de alineación, secciones sin polígono
await elec('generales-2008'); await pick('Alegría-Dulantzi', '01001'); r = await pg.innerText('#panel');
check(/cartograf/i.test(r) && /PSOE|PP|PNV/.test(r), '2008 Alegría-Dulantzi: resultados sin cartografía, con aviso', r);
await pick('Salduero', '42161'); r = await tab('resumen');
check(/0 votos|sin votos grabados|no se grabó/i.test(r) && /125/.test(r), '2008 Salduero: aviso de mesa sin votos grabados (total oficial 125 votantes)', r);
await pick('Lagrán', '01030'); r = await pg.innerText('#panel');
check(/alineación territorial/i.test(r), '2008 Lagrán: advertencia de alineación territorial', r);

// 5. Generales 2016: secciones con resultados sin polígono (Sarria)
await elec('generales-2016'); await pick('Sarria', '27057'); r = await tab('resumen');
check(/sección\(es\) con resultados no tienen polígono/.test(r) && /Sección 007/.test(r), '2016 Sarria: aviso de sección con resultados sin polígono (01-007)', r);

// 6. Selección de candidaturas independiente por convocatoria y Evolución con las 12 convocatorias
await elec('municipales-2023'); await pick('Burgos', '09059'); await pg.click('.main-nav [data-view=diagnostico]'); await pg.waitForTimeout(800);
await pg.click('#dxnav [data-dxsub=evolucion]'); await pg.waitForTimeout(3000);
for (const g of ['generales-2008', 'generales-2011', 'generales-2015', 'generales-2016']) { await pg.check(`#dx input[data-evinc="${g}"]`); await pg.waitForTimeout(900); }
const v08 = await pg.$$eval('#dx select[data-evsel="generales-2008"] option', o => o.map(x => x.value + ':' + x.textContent).slice(0, 4));
const v15 = await pg.$$eval('#dx select[data-evsel="generales-2015"] option', o => o.map(x => x.value + ':' + x.textContent).slice(0, 4));
check(v08.length > 1 && v15.length > 1 && JSON.stringify(v08) !== JSON.stringify(v15), 'Evolución: cada convocatoria tiene su propio desplegable de candidaturas (códigos propios de cada año)', JSON.stringify([v08, v15]));
const xls = await pg.$$eval('#dx .ev-svg text.yr', x => x.map(t => t.textContent));
check(['2008', 'may 2011', 'nov 2011', 'may 2015', 'dic 2015', '2016'].every(l => xls.includes(l)), 'Evolución: rótulos 2008, may/nov 2011, may/dic 2015 y 2016 ' + JSON.stringify(xls));

check(errs.length === 0, 'sin errores de consola ' + JSON.stringify(errs.slice(0, 3)));
await b.close(); srv.close(); ok.forEach(m => console.log('OK  ' + m)); console.log(`OK generales 2008-2016 en navegador (${ok.length} comprobaciones)`);
