#!/usr/bin/env python3
"""Verificación independiente: recalcula desde los .DAT originales (otro código que el pipeline) y compara con data/.
Uso: python3 tests/verify_data.py <dir DAT> <dir data/municipales-AAAA> [sufijo, p. ej. 041905 para 2019; por defecto 042305]"""
import sys, json, glob, collections
dat, out = sys.argv[1], sys.argv[2]; suf = sys.argv[3] if len(sys.argv) > 3 else '042305'
rd = lambda f, enc='utf-8': open(f'{dat}/{f}{suf}.DAT', 'rb').read().decode(enc).splitlines()
secs = collections.defaultdict(lambda: [0, 0, 0, 0]); votes = collections.defaultdict(int)
for l in rd('09'):
    k = l[11:13]+l[13:16]+l[16:18]+l[18:21]; s = secs[k]
    for i, (a, b) in enumerate([(30, 37), (65, 72), (72, 79), (79, 86)]): s[i] += int(l[a:b])
for l in rd('10'): votes[(l[11:13]+l[13:16]+l[16:18]+l[18:21], l[23:29])] += int(l[29:36])
gen = {}; geo = {}
for f in glob.glob(out+'/res/*.json'):
    for m, d in json.load(open(f))['muni'].items():
        for k, s in d.get('s', {}).items(): gen[k] = s
for f in glob.glob(out+'/geo/*.json'):
    for ft in json.load(open(f))['features']: geo[ft['properties']['id']] = ft
# secciones de municipios que no existen en la cartografía (p. ej. municipios segregados después del 1 de enero): el pipeline
# no puede publicarlas; se cuentan aparte y deben figurar en validation.json → resultados_sin_poligono
val = json.load(open(out + '/validation.json')); nopoly = {x['seccion'] for x in val['resultados_sin_poligono']}
gen_munis = {k[:5] for k in gen}
fuera = {k for k in secs if k not in gen and k[:5] not in gen_munis}
assert fuera <= nopoly, 'secciones sin publicar que no están registradas en validation.json'
bad = 0
for k, s in secs.items():
    if k in fuera: continue
    g = gen.get(k)
    if g is None or g[:4] != s: bad += 1
for (k, c), v in votes.items():
    if k in fuera: continue
    if gen[k][4].get(c, 0) != v: bad += 1
print('secciones recalculadas:', len(secs), '| generadas:', len(gen), '| diferencias:', bad, '| sin publicar por no tener municipio en la cartografía (registradas):', sorted(fuera))
# totales nacionales
print('suma nacional  censo/blancos/nulos/cand:', [sum(s[i] for s in secs.values()) for i in range(4)])
# cada polígono con resultados: ¿cae dentro del bbox de su provincia? (lon/lat plausibles para España)
out_bbox = [k for k, f in geo.items() if not f['properties'].get('nr') and not all(-19 < x < 5 and 27 < y < 44.5 for p in f['geometry']['coordinates'] for x, y in p[0])]
print('polígonos con coordenadas fuera de España:', len(out_bbox), '| polígonos con geometría:', len(geo), '| geometrías vacías:', sum(1 for f in geo.values() if not f['geometry']['coordinates']))
assert bad == 0 and not out_bbox
print('OK verificación de datos')
