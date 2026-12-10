#!/usr/bin/env python3
"""Capturas y comprobaciones en Chromium REAL del index.html único (dist/index.html) servido en local, con datos reales.
Leaflet (CDN) se sustituye por tests/visual/leaflet_shim.* solo en este entorno sin red. Uso: python3 tests/visual/shots.py <dist/index.html> <data/> <salida>"""
import sys, os, shutil, threading, http.server, functools, json, re
from playwright.sync_api import sync_playwright
html, data, out = [os.path.abspath(a) for a in sys.argv[1:4]]; here = os.path.dirname(os.path.abspath(__file__)); os.makedirs(out, exist_ok=True)
site = '/tmp/site_shots'; shutil.rmtree(site, ignore_errors=True); os.makedirs(site); shutil.copy(html, site + '/index.html'); os.symlink(data, site + '/data')
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=site); H.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
css, js = open(here + '/leaflet_shim.css').read(), open(here + '/leaflet_shim.js').read(); errors = []; checks = []
def ok(c, msg): checks.append((bool(c), msg)); print(('OK  ' if c else 'FALLO ') + msg)
def setup(b, w, h):
    ctx = b.new_context(viewport={'width': w, 'height': h}); pg = ctx.new_page()
    pg.route('**/leaflet.css', lambda r: r.fulfill(body=css, content_type='text/css')); pg.route('**/leaflet.js', lambda r: r.fulfill(body=js, content_type='application/javascript'))
    pg.route('**/tile.openstreetmap.org/**', lambda r: r.fulfill(status=204)); pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.goto('http://127.0.0.1:8766/index.html'); pg.wait_for_selector('.ver:not(:empty)'); return pg
def pick(pg, q, code):
    pg.fill('#q', q); pg.wait_for_selector(f'#results li[data-m="{code}"]'); pg.click(f'#results li[data-m="{code}"]'); pg.wait_for_selector('#map path', timeout=20000); pg.wait_for_timeout(500)
def rect(pg, sel): return pg.evaluate("s=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}}", sel)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else p.chromium.launch()
    # ---------- escritorio
    pg = setup(b, 1366, 820); pick(pg, 'Burgos', '09059'); pg.screenshot(path=f'{out}/01_mapa_escritorio.png')
    ok(pg.inner_text('.ver') == 'v20', 'versión v20 visible junto al título')
    ok([x.strip() for x in pg.eval_on_selector_all('.main-nav button', 'e=>e.map(x=>x.textContent)')] == ['Mapa', 'Concejales', 'Diagnóstico', 'Histórico', 'Socioeconómica'], 'pestañas principales: Mapa, Concejales, Diagnóstico, Histórico, Socioeconómica')
    ok(pg.eval_on_selector_all('#tabs button', 'e=>e.map(x=>x.textContent)') == ['Resultados', 'Resumen'], 'menú lateral: Resultados, Resumen')
    ok(pg.eval_on_selector_all('#toolnav button', 'e=>e.map(x=>x.textContent)') == ['Ideología', 'Suma'], 'menú inferior: Ideología y Suma (sin Fortaleza)')
    # triángulo invertido (base arriba, vértice abajo) medido sobre el SVG renderizado
    tri = pg.evaluate("""()=>{const p=document.querySelector('.brand .tri polygon').points; const v=[...Array(p.numberOfItems)].map((_,i)=>p.getItem(i)); return v.map(q=>[q.x,q.y])}""")
    ok(tri[0][1] == tri[1][1] and tri[2][1] > tri[0][1] and tri[0][0] < tri[2][0] < tri[1][0], f'triángulo invertido (base arriba, vértice abajo): {tri}')
    col = pg.evaluate("getComputedStyle(document.querySelector('.brand .tri polygon')).fill"); ok(col in ('rgb(214, 0, 28)',), f'triángulo en rojo corporativo ({col})')
    ok(pg.evaluate("getComputedStyle(document.body).backgroundColor") == 'rgb(255, 255, 255)', 'fondo de la página blanco')
    ok(pg.evaluate("getComputedStyle(document.querySelector('header')).backgroundColor") == 'rgb(255, 255, 255)', 'cabecera blanca')
    ok(pg.text_content('.brand-t span') == 'Análisis electoral municipal', 'subtítulo discreto en la cabecera')
    act = pg.evaluate("getComputedStyle(document.querySelector('.main-nav [data-view=mapa]')).backgroundColor"); ok(act == 'rgb(214, 0, 28)', f'pestaña principal activa en rojo ({act})')
    pg.mouse.move(683, 790); pg.wait_for_timeout(150)   # puntero fuera de las pestañas: se mide el color de reposo, no el de hover
    ina = pg.evaluate("getComputedStyle(document.querySelector('.main-nav [data-view=concejales]')).backgroundColor"); ok(ina in ('rgb(244, 245, 247)',), f'pestañas inactivas en gris claro ({ina})')
    # mapa: leyenda y atribución dentro del contenedor; la franja inferior no invade el mapa
    m, lg, at = rect(pg, '#map'), rect(pg, '#map .legend'), rect(pg, '#map .leaflet-control-attribution'); tb = rect(pg, '#toolbar')
    ok(lg and m['l'] <= lg['l'] and lg['b'] <= m['b'] + .5 and lg['t'] >= m['t'], 'la leyenda queda dentro del contenedor del mapa')
    ok(at and at['b'] <= m['b'] + .5 and at['r'] <= m['r'] + .5 and at['w'] > 0, 'la atribución (OpenStreetMap) queda visible dentro del mapa')
    ok(tb['t'] >= m['b'] - .5, f'el menú inferior ocupa su propio espacio bajo el mapa (mapa termina en {m["b"]:.0f}, franja empieza en {tb["t"]:.0f})')
    # menú inferior abierto: Suma
    pg.click('#toolnav [data-tool=suma]'); pg.wait_for_selector('#toolbody:not([hidden])'); pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/02_suma_abierta.png')
    m2, lg2, at2, tb2 = rect(pg, '#map'), rect(pg, '#map .legend'), rect(pg, '#map .leaflet-control-attribution'), rect(pg, '#toolbar')
    ok(lg2['b'] <= m2['b'] + .5 and at2['b'] <= m2['b'] + .5 and tb2['t'] >= m2['b'] - .5, 'con el menú inferior abierto: leyenda y atribución siguen dentro del mapa y sin solaparse con la franja')
    pg.click('#toolnav [data-tool=ideologia]'); pg.wait_for_timeout(300); pg.screenshot(path=f'{out}/03_ideologia.png')
    pg.click('#toolnav [data-tool=ideologia]')
    # popup del mapa
    pg.click('#map path >> nth=40', force=True); pg.wait_for_selector('.leaflet-popup'); pg.screenshot(path=f'{out}/04_popup.png'); ok('Distrito' in pg.inner_text('.leaflet-popup-content') and 'Población' not in pg.inner_text('.leaflet-popup-content'), 'popup: «Distrito XX - Sección XXX» y sin población')
    # Concejales
    pg.click('.main-nav [data-view=concejales]'); pg.wait_for_selector('#dh .card'); pg.wait_for_timeout(300); pg.screenshot(path=f'{out}/05_concejales.png', full_page=False); pg.screenshot(path=f'{out}/05b_concejales_completo.png', full_page=True) if False else None
    ok(pg.is_hidden('#toolbar') and pg.is_hidden('main'), 'Concejales: oculta el mapa y el menú inferior')
    # Diagnóstico: los cinco subapartados con el mapa a la izquierda (Cruces a todo el ancho)
    pg.click('.main-nav [data-view=diagnostico]'); pg.wait_for_selector('#dx .dx-head'); pg.select_option('#dxCand', label=re.compile(r'^PODEMOS-IU-AV')) if False else pg.evaluate("()=>{const s=document.querySelector('#dxCand'); const o=[...s.options].find(o=>o.text.startsWith('PODEMOS-IU-AV')); s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true}))}")
    pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/10_diag_situacion.png')
    ok(pg.eval_on_selector_all('#dxnav [data-dxsub]', 'e=>e.map(x=>x.textContent)') == ['Situación electoral', 'Fortalezas y debilidades', 'Competitividad electoral', 'Cruces', 'Evolución', 'Síntesis'], 'Diagnóstico: seis pestañas internas')
    ok(pg.is_visible('#map') and pg.is_visible('#dx') and pg.is_hidden('#toolbar'), 'Diagnóstico: mapa a la izquierda, panel a la derecha, sin menú inferior')
    act = pg.evaluate("getComputedStyle(document.querySelector('.main-nav [data-view=diagnostico]')).backgroundColor"); ok(act == 'rgb(214, 0, 28)', f'pestaña Diagnóstico activa en rojo ({act})')
    pg.click('#dxnav [data-dxsub=fortalezas]'); pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/11_diag_fortalezas.png')
    pg.click('#dx [data-dxinfo=dx-crit]'); pg.wait_for_timeout(200); pg.screenshot(path=f'{out}/11b_diag_criterio.png')
    pg.evaluate("document.querySelector('#dx .dx-sec').scrollIntoView()"); pg.wait_for_timeout(200); pg.screenshot(path=f'{out}/12_diag_tabla.png')
    pg.click('#dx .dx-sec tr[data-dxsec] >> nth=0'); pg.wait_for_selector('.leaflet-popup'); pg.wait_for_timeout(300); pg.screenshot(path=f'{out}/13_diag_localizar.png')
    ok('Clasificación' in pg.inner_text('.leaflet-popup-content'), 'NAVEGADOR REAL: pulsar una fila de la tabla localiza la sección en el mapa y abre su ficha')
    pg.evaluate("document.querySelectorAll('.leaflet-popup').forEach(x=>x.remove())")
    pg.click('#dxnav [data-dxsub=competitividad]'); pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/14_diag_competitividad.png')
    pg.evaluate("document.querySelector('#dx [data-dxf=rival]').scrollIntoView()"); pg.wait_for_timeout(200); pg.screenshot(path=f'{out}/14b_diag_competencia_territorial.png')
    pg.click('#dxnav [data-dxsub=evolucion]'); pg.wait_for_selector('#dx [data-evsel]'); pg.wait_for_timeout(300)
    for y, pat in [('2007', '^IU'), ('2011', '^IU'), ('2019', '^PODEMOS$')]:
        pg.evaluate("([y,p])=>{const s=document.querySelector(`#dx [data-evsel=municipales-${y}]`); const o=[...s.options].find(o=>new RegExp(p).test(o.text.split(' (')[0])); s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true}))}", [y, pat]); pg.wait_for_timeout(250)
    pg.screenshot(path=f'{out}/16_diag_evolucion.png'); ok(pg.locator('#dx .ev-svg .ev-pt').count() == 4 and pg.locator('#dx .ev-svg .ev-na').count() == 1, 'Evolución: 4 puntos con dato y 2015 como n/d')
    pg.evaluate("document.querySelector('#dx .ev-chart').scrollIntoView()"); pg.wait_for_timeout(150); pg.screenshot(path=f'{out}/16b_diag_evolucion_grafico.png')
    pg.click('#dx [data-evscope=sec]'); pg.wait_for_selector('#dx [data-evsec]')
    pg.evaluate("()=>{const s=document.querySelector('#dx [data-evsec]'); const o=[...s.options].find(o=>/· 4 de 4/.test(o.text)); s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true}))}"); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelectorAll('.leaflet-popup').forEach(x=>x.remove())"); pg.evaluate("document.querySelector('#dx .ev-chart').scrollIntoView()"); pg.wait_for_timeout(150); pg.screenshot(path=f'{out}/17_diag_evolucion_seccion.png')
    ok(pg.locator('#dx .ev-chart').count() == 1 and pg.locator('#dx .ev-svg .ev-pt').count() >= 2, 'Evolución: gráfico de la sección elegida (ámbito Sección)')
    # v15 · varias candidaturas
    def addc(pat): pg.evaluate("p=>{const s=document.querySelector('#dx [data-evadd]'); const o=[...s.options].find(o=>new RegExp(p).test(o.text.split(' (')[0])); s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true}))}", pat); pg.wait_for_timeout(250)
    def csel(i, y, pat): pg.evaluate("([i,y,p])=>{const s=document.querySelectorAll(`#dx [data-evcsel=municipales-${y}]`)[i]; const o=[...s.options].find(o=>new RegExp(p).test(o.text.split(' (')[0])); s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true}))}", [i, y, pat]); pg.wait_for_timeout(250)
    pg.click('#dx [data-evscope=muni]'); pg.wait_for_timeout(250); addc('^PSOE$'); addc('^PP$')
    for y in ('2007', '2011', '2015', '2019'): csel(0, y, '^P\\.?S\\.?O\\.?E'); csel(1, y, '^P\\.?P\\.?$')
    ok(pg.locator('#dx .ev-svg.multi').count() == 1 and pg.locator('#dx [data-evdel]').count() == 2, 'NAVEGADOR REAL: dos candidaturas añadidas a la comparación')
    pg.screenshot(path=f'{out}/18_diag_comparacion_seleccion.png'); pg.evaluate("document.querySelector('#dx .ev-chart').scrollIntoView()"); pg.wait_for_timeout(150)
    bb = pg.locator('#dx .ev-svg .ev-pt.cmp >> nth=0').bounding_box(); pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.wait_for_timeout(200)
    pg.screenshot(path=f'{out}/19_diag_comparacion_municipio.png')
    pg.click('#dx [data-evscope=sec]'); pg.wait_for_timeout(400); pg.evaluate("document.querySelector('#dx .ev-chart').scrollIntoView()"); pg.wait_for_timeout(150); pg.screenshot(path=f'{out}/20_diag_comparacion_seccion.png')
    ok(pg.locator('#dx .ev-svg.multi .ev-line.cmp').count() >= 1, 'NAVEGADOR REAL: comparación por sección')
    pg.click('#dx [data-evdel] >> nth=0'); pg.wait_for_timeout(250); ok(pg.locator('#dx [data-evdel]').count() == 1, 'NAVEGADOR REAL: eliminar una candidatura')
    pg.click('#dx [data-evdel]'); pg.wait_for_timeout(250); ok(pg.locator('#dx .ev-svg.multi').count() == 0, 'NAVEGADOR REAL: sin comparación se vuelve a la serie única'); pg.click('#dx [data-evscope=muni]'); pg.wait_for_timeout(250)
    pg.click('#dxnav [data-dxsub=sintesis]'); pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/15_diag_sintesis.png')
    ok(pg.evaluate("document.documentElement.scrollWidth") <= 1367, 'Diagnóstico sin desplazamiento horizontal')
    # Cruces (antes Análisis) + desplegables en navegador real
    pg.click('#dxnav [data-dxsub=cruces]'); pg.wait_for_selector('#cx svg.cx-svg'); pg.wait_for_timeout(300); pg.screenshot(path=f'{out}/06_cruces.png')
    sel = pg.query_selector('select[data-ax=x][data-f=kind]'); sel.evaluate("e=>e.dataset.mark='1'"); sel.click(); pg.wait_for_timeout(200)
    ok(pg.evaluate("document.querySelector('select[data-ax=x][data-f=kind]').dataset.mark") == '1', 'NAVEGADOR REAL: un clic sobre el desplegable no destruye el <select> (sigue siendo el mismo elemento)')
    pg.keyboard.press('Escape'); sel.select_option('censo'); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.activeElement && document.activeElement.dataset && document.activeElement.dataset.ax") == 'x', 'NAVEGADOR REAL: tras elegir una variable el foco vuelve al mismo desplegable')
    ax = pg.evaluate("[...document.querySelectorAll('#cx .cx-svg text.al')].map(t=>t.textContent)"); ok(ax[0] == 'Censo electoral' and ax[1].startswith('% de voto'), f'el gráfico se actualiza con la variable elegida y no toca el otro eje: {ax}')
    pg.click('.main-nav [data-view=mapa]'); pg.wait_for_timeout(500)
    m3, lg3, at3, tb3 = rect(pg, '#map'), rect(pg, '#map .legend'), rect(pg, '#map .leaflet-control-attribution'), rect(pg, '#toolbar')
    ok(lg3['b'] <= m3['b'] + .5 and at3['b'] <= m3['b'] + .5 and tb3['t'] >= m3['b'] - .5, 'tras pasar por Concejales, Diagnóstico y Cruces, el mapa no desborda (leyenda/atribución dentro)')
    # ---------- tableta y móvil
    for (w, h, name) in [(820, 1180, 'tableta'), (390, 844, 'movil')]:
        pg2 = setup(b, w, h); pick(pg2, 'Burgos', '09059'); pg2.screenshot(path=f'{out}/07_mapa_{name}.png', full_page=True)
        sw = pg2.evaluate("document.documentElement.scrollWidth"); ok(sw <= w + 1, f'{name} ({w}px): sin desplazamiento horizontal (ancho de página {sw})')
        mm, ll, aa, tt = rect(pg2, '#map'), rect(pg2, '#map .legend'), rect(pg2, '#map .leaflet-control-attribution'), rect(pg2, '#toolbar')
        ok(ll['b'] <= mm['b'] + .5 and aa['b'] <= mm['b'] + .5 and tt['t'] >= mm['b'] - .5, f'{name}: leyenda y atribución dentro del mapa; franja inferior por debajo')
        ok(all(rect(pg2, f'#toolnav button:nth-child({i})')['w'] > 60 for i in (1, 2)), f'{name}: las dos opciones del menú inferior son accesibles')
        pg2.click('.main-nav [data-view=diagnostico]'); pg2.wait_for_selector('#dx .dx-head'); pg2.click('#dxnav [data-dxsub=fortalezas]'); pg2.wait_for_timeout(400); pg2.screenshot(path=f'{out}/09_diagnostico_{name}.png', full_page=True)
        ok(pg2.evaluate("document.documentElement.scrollWidth") <= w + 1, f'{name}: Diagnóstico sin desplazamiento horizontal')
        pg2.click('#dxnav [data-dxsub=cruces]'); pg2.wait_for_selector('#cx svg.cx-svg'); pg2.wait_for_timeout(300); pg2.screenshot(path=f'{out}/08_cruces_{name}.png', full_page=True)
        ok(pg2.evaluate("document.documentElement.scrollWidth") <= w + 1, f'{name}: Cruces sin desplazamiento horizontal')
    b.close()
bad = [m for c, m in checks if not c]; real = [e for e in errors if 'Failed to load resource' not in e and '204' not in e]
print(f'\n{len(checks) - len(bad)}/{len(checks)} comprobaciones correctas | errores de consola/JS: {len(real)}'); [print('  ', e[:200]) for e in real[:5]]
sys.exit(1 if bad or real else 0)
