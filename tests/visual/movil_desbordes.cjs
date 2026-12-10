// v21 · Diseño móvil y Voto y educación en un Chromium real (réplica mínima de Leaflet, sin red).
// Recorre todas las vistas y subapartados del Diagnóstico a varias anchuras y falla si la página tiene desplazamiento horizontal
// o si algún panel lateral se desborda; las tablas anchas pueden desplazarse solo dentro de su propio marco.
// Además, a 390 px: cambio de indicador y de candidatura en Voto y educación, Síntesis y convocatoria sin datos educativos.
// Uso: node tests/visual/movil_desbordes.cjs [anchuras, p. ej. 320,360,390,414,768,1400] [carpeta de capturas]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'); const shimCss = fs.readFileSync(ROOT + '/tests/visual/leaflet_shim.css', 'utf8'), shimJs = fs.readFileSync(ROOT + '/tests/visual/leaflet_shim.js', 'utf8');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(8780);
const TBL = `(()=>[...document.querySelectorAll('#sx table,#dx table,#hx table')].filter(t=>t.offsetWidth&&!t.closest('[hidden]')).map(t=>t.className+' '+t.scrollWidth+'/'+t.clientWidth).join(' | '))()`;
const WS = (process.argv[2] || '320,360,390,414,768,1400').split(',').map(Number); const SHOT = process.argv[3];
const probe = `(()=>{const W=innerWidth,out=[];for(const e of document.querySelectorAll('body *')){if(e.closest('[hidden]'))continue;const r=e.getBoundingClientRect();if(r.width===0)continue;let p=e.parentElement,clip=false;while(p&&p!==document.body){const o=getComputedStyle(p).overflowX;if(o!=='visible'){clip=true;break}p=p.parentElement}if(!clip&&r.right>W+1)out.push(e.tagName+'#'+e.id+'.'+String(e.className.baseVal??e.className).slice(0,25)+' R='+Math.round(r.right))}return out.slice(0,8).join(' | ')})()`;
(async () => { const b = await chromium.launch(); let bad = 0;
 for (const W of WS) { const pg = await b.newPage({ viewport: { width: W, height: 844 } });
  await pg.route('**/leaflet.css', r => r.fulfill({ body: shimCss, contentType: 'text/css' })); await pg.route('**/leaflet.js', r => r.fulfill({ body: shimJs, contentType: 'application/javascript' })); await pg.route('**/tile.openstreetmap.org/**', r => r.fulfill({ status: 204 }));
  await pg.goto('http://127.0.0.1:8780/index.html'); await pg.waitForSelector('.ver:not(:empty)');
  for (let k = 0; ; k++) { try { await pg.fill('#q', ''); await pg.fill('#q', 'Mérida'); await pg.waitForSelector('#results li[data-m="06083"]', { timeout: 15000 }); break; } catch (e) { if (k > 2) throw e; } } await pg.click('#results li[data-m="06083"]'); await pg.waitForSelector('#map path'); await pg.waitForTimeout(400);
  const steps = [['mapa'], ['concejales'], ['historico'], ['socioeconomica']];
  const subs = await (async () => { await pg.click('.main-nav [data-view=diagnostico]'); await pg.waitForTimeout(500); return pg.$$eval('#dxnav [data-dxsub]', es => [...new Set(es.map(e => e.dataset.dxsub))]); })();
  for (const s of subs) steps.push(['diagnostico', s]);
  for (const [v, s] of steps) { await pg.click(`.main-nav [data-view=${v}]`); await pg.waitForTimeout(500); if (s) { await pg.click(`#dxnav [data-dxsub=${s}]`); await pg.waitForTimeout(500); }
    const sw = await pg.evaluate('document.documentElement.scrollWidth'); const p = await pg.evaluate(probe); const inner = await pg.evaluate(`['sx','dx','hx','panel'].map(i=>document.getElementById(i)).filter(e=>e&&!e.hidden&&e.offsetWidth).filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.id+':'+e.scrollWidth+'/'+e.clientWidth).join(',')`); const ok = sw <= W && !p && !inner; if(inner) console.log('  panel con scroll lateral', inner); if(W<900){const tb=await pg.evaluate(TBL); if(tb) console.log('   tablas', v+(s?'/'+s:''), tb);} if (!ok) bad++;
    console.log(W, v + (s ? '/' + s : ''), ok ? 'OK' : 'FALLO', 'scrollWidth=' + sw, p);
    if (SHOT && (W === 390 || W === 1400) && ['socioeconomica', 'votoeducacion', 'mapa'].includes(s || v)) await pg.screenshot({ path: `${SHOT}/${W}_${s || v}.png`, fullPage: true }); }
  if (W === 390) { // interacción Voto y educación
    const dx = () => pg.$eval('#dx', e => e.innerText);
    await pg.click('.main-nav [data-view=diagnostico]'); await pg.click('#dxnav [data-dxsub=votoeducacion]'); await pg.waitForTimeout(400);
    const t1 = await dx(); if (!/r de Pearson/.test(t1) || !/Secciones analizadas: 41/.test(t1)) { bad++; console.log('FALLO Voto y educación inicial'); }
    await pg.selectOption('#veInd', 'pri'); await pg.waitForTimeout(400); const t2 = await dx();
    if (t2 === t1 || !/primaria o inferiores/.test(t2)) { bad++; console.log('FALLO cambio de indicador'); }
    const cands = await pg.$$eval('#dxCand option', o => o.map(x => x.value)); await pg.selectOption('#dxCand', cands[1]); await pg.waitForTimeout(400);
    if (await dx() === t2) { bad++; console.log('FALLO cambio de candidatura'); }
    await pg.click('#dxnav [data-dxsub=sintesis]'); await pg.waitForTimeout(400);
    { const ts = await pg.$eval('#dx', e => e.textContent); if (!/nivel educativo de las secciones/.test(ts)) { bad++; console.log('FALLO Síntesis', ts.slice(0, 600)); } }
    await pg.selectOption('#elec', 'municipales-2019'); await pg.waitForTimeout(1500); await pg.click('#dxnav [data-dxsub=votoeducacion]'); await pg.waitForTimeout(500);
    const t3 = await dx(); if (!/No existen datos educativos para esta convocatoria/.test(t3) || await pg.$$eval('#dx circle', c => c.length)) { bad++; console.log('FALLO 2019 sin datos'); }
    const sw = await pg.evaluate('document.documentElement.scrollWidth'); if (sw > W) { bad++; console.log('FALLO desborde tras interacción', sw); }
    console.log(W, 'interacción Voto y educación (indicador, candidatura, Síntesis, 2019 sin datos)', bad ? '' : 'OK');
  }
  await pg.close(); }
 console.log('fallos', bad); await b.close(); srv.close(); process.exit(bad ? 1 : 0); })();
