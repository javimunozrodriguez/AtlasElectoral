// Compara en Chromium real dos copias servidas de la app (p. ej. main y v16): mismas convocatorias, geometría, colores, panel, Histórico,
// Diagnóstico › Evolución (con varias candidaturas y ámbito sección) y municipios sin cartografía. Informa de errores de consola.
// Uso: PLAYWRIGHT=$(npm root -g)/playwright node tests/visual/compara_versiones.mjs <carpeta_A> <carpeta_B>   (cada carpeta: index.html + data/)
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright'); import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const shim = new URL('.', import.meta.url).pathname; const css = fs.readFileSync(shim + 'leaflet_shim.css', 'utf8'), js = fs.readFileSync(shim + 'leaflet_shim.js', 'utf8');
const H = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
function serve(root, port) { return new Promise(r => { const s = http.createServer((q, w) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { w.writeHead(404); return w.end(); } w.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'application/json' }); fs.createReadStream(f).pipe(w); }).listen(port, () => r(s)); }); }
const MUNIS = [['Burgos', '09059'], ['Madrid', '28079'], ['Lugo', '27028']];
async function run(b, root, port) {
  const srv = await serve(root, port), pg = await b.newPage({ viewport: { width: 1366, height: 820 } }), errs = [], reqs = [];
  await pg.route('**/leaflet.css', r => r.fulfill({ body: css, contentType: 'text/css' })); await pg.route('**/leaflet.js', r => r.fulfill({ body: js, contentType: 'application/javascript' }));
  await pg.route('**/tile.openstreetmap.org/**', r => r.fulfill({ status: 204 }));
  let ctx = 'carga'; pg.on('pageerror', e => errs.push(ctx + ': ' + String(e))); pg.on('console', m => m.type() === 'error' && errs.push(ctx + ': ' + m.text())); pg.on('request', q => reqs.push(new URL(q.url()).pathname));
  await pg.goto(`http://127.0.0.1:${port}/index.html`); await pg.waitForSelector('.ver:not(:empty)');
  const out = { ver: await pg.textContent('.ver'), elecs: await pg.$$eval('#elec option', o => o.map(x => [x.value, x.textContent])), m: {} };
  const clean = s => s.replace(/v1\d/g, 'vX');
  for (const [ev] of out.elecs) for (const [q, code] of MUNIS) { ctx = ev + ' ' + code;
    await pg.click('.main-nav [data-view=mapa]'); await pg.selectOption('#elec', ev); await pg.waitForTimeout(400);
    await pg.fill('#q', q); await pg.waitForSelector(`#results li[data-m="${code}"]`); await pg.click(`#results li[data-m="${code}"]`);
    await pg.waitForSelector('#map path', { timeout: 30000 }); await pg.waitForTimeout(700);
    const paths = await pg.$$eval('#map path', p => p.map(x => (x.getAttribute('d') || '') + '|' + (x.getAttribute('fill') || x.style.fill || '')));
    const r = { npath: paths.length, geo: H(paths.map(s => s.split('|')[0]).sort().join()), fill: H(paths.sort().join()), panel: H(clean(await pg.innerText('#panel'))) };
    await pg.click('.main-nav [data-view=historico]'); await pg.waitForTimeout(1500);
    const refs = await pg.$$eval('#hx select[data-evo=ref] option', o => o.map(x => x.value)); r.hx = {};
    for (const ref of refs) { await pg.selectOption('#hx select[data-evo=ref]', ref); await pg.waitForTimeout(1200); const mp = await pg.$$eval('#map path', p => p.map(x => (x.getAttribute('fill') || '')).sort().join()); r.hx[ref] = H(clean(await pg.innerText('#hx')) + mp); }
    await pg.click('.main-nav [data-view=diagnostico]'); await pg.waitForSelector('#dx .dx-head'); await pg.click('#dxnav [data-dxsub=evolucion]'); await pg.waitForTimeout(2000);
    r.evo = H(clean(await pg.innerText('#dx'))); r.evoPts = await pg.$$eval('#dx .ev-svg .ev-pt', x => x.length);
    // Varias candidaturas (PR 9): añade la 2.ª y la 3.ª candidatura de la lista como series de comparación
    for (const k of [2, 3]) { const v = await pg.$$eval('#dx select[data-evadd] option', (o, k) => (o.filter(x => x.value)[k - 1] || {}).value || '', k).catch(() => '');
      if (v) { await pg.selectOption('#dx select[data-evadd]', v); await pg.waitForTimeout(1500); } }
    r.cmpPts = await pg.$$eval('#dx .ev-svg .ev-pt.cmp', x => x.length); r.cmpSer = new Set(await pg.$$eval('#dx .ev-svg .ev-pt.cmp', x => x.map(e => e.dataset.ser))).size;
    r.evoCmp = H(clean(await pg.innerText('#dx')) + (await pg.$$eval('#dx .ev-svg', x => x.map(e => e.outerHTML).join(''))));
    if (await pg.$('#dx [data-evscope=sec]')) { await pg.click('#dx [data-evscope=sec]'); await pg.waitForTimeout(1500); r.evoSec = H(clean(await pg.innerText('#dx'))); }
    out.m[ev + ' ' + code] = r; process.stderr.write('.');
  }
  // Municipios con resultados y sin cartografía (PR 9): sin mapa y con aviso
  out.nocart = {};
  for (const [ev, q, code] of [['municipales-2015', 'Pueblonuevo de Miramontes', '10905'], ['municipales-2015', 'Montecorto', '29903'], ['municipales-2007', 'Alegría-Dulantzi', '01001']]) { ctx = 'sin cartografía ' + ev + ' ' + code;
    await pg.click('.main-nav [data-view=mapa]'); await pg.selectOption('#elec', ev); await pg.waitForTimeout(400);
    await pg.fill('#q', q); await pg.waitForSelector(`#results li[data-m="${code}"]`); const li = await pg.innerText(`#results li[data-m="${code}"]`);
    await pg.click(`#results li[data-m="${code}"]`); await pg.waitForTimeout(2500); const panel = await pg.innerText('#panel');
    out.nocart[ev + ' ' + code] = { li, paths: await pg.$$eval('#map path', p => p.length), aviso: /no tiene cartografía/.test(panel), panel: H(clean(panel)) }; }
  out.errs = errs; out.reqs = [...new Set(reqs.filter(u => /\/data\//.test(u)).map(u => u.replace(/\/\d\d\.json$/, '/<p>.json')))].sort();
  await pg.close(); srv.close(); return out;
}
const b = await chromium.launch(); const [a, c] = [await run(b, process.argv[2], 8801), await run(b, process.argv[3], 8802)]; await b.close();
let diff = 0; for (const k of Object.keys(a.m)) { const x = JSON.stringify(a.m[k]), y = JSON.stringify(c.m[k]); if (x !== y) { diff++; console.log('DIFERENCIA', k, '\n A', x, '\n B', y); } }
console.log('versiones', a.ver, c.ver, '| convocatorias', JSON.stringify(a.elecs) === JSON.stringify(c.elecs) ? 'iguales' : 'DISTINTAS', c.elecs.map(e => e[0]).join(','));
console.log('casos comparados', Object.keys(a.m).length, '| diferencias', diff, '| errores A', a.errs.length, '| errores B', c.errs.length, c.errs.slice(0, 3));
console.log('errores A por contexto:', JSON.stringify(Object.entries(a.errs.reduce((o, e) => (o[e.split(':')[0]] = (o[e.split(':')[0]] || 0) + 1, o), {}))));
console.log('errores B por contexto:', JSON.stringify(Object.entries(c.errs.reduce((o, e) => (o[e.split(':')[0]] = (o[e.split(':')[0]] || 0) + 1, o), {}))));
console.log('errores A = B:', JSON.stringify(a.errs) === JSON.stringify(c.errs));
console.log('ejemplo', JSON.stringify(c.m['municipales-2023 09059']));
console.log('sin cartografía A', JSON.stringify(a.nocart)); console.log('sin cartografía B', JSON.stringify(c.nocart)); console.log('sin cartografía iguales:', JSON.stringify(a.nocart) === JSON.stringify(c.nocart));
console.log('selector B:', c.elecs.map(e => e[1]).join(' | '));
console.log('peticiones B:\n ' + c.reqs.join('\n '));
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ a, c }));
