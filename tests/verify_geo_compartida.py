#!/usr/bin/env python3
"""Contraste de la geometría compartida (data/geo/<cartografia>) con la geometría por convocatoria (data/<id>/geo).
Uso: python3 tests/verify_geo_compartida.py [data]
Para cada convocatoria de elections.json comprueba que:
  1. su cartografía existe en data/cartografias.json y en data/geo/<cartografia>;
  2. TODOS los polígonos de data/<id>/geo están en la geometría compartida con coordenadas idénticas (igualdad exacta);
  3. la marca «sin resultados» (nr) de la geometría por convocatoria equivale a «la sección no está en los resultados
     del municipio» (que es como la calcula ahora la app);
  4. los polígonos que solo están en la compartida pertenecen a municipios sin mapa en esa convocatoria
     (menos de 250 habitantes o sin resultados), es decir, no cambian ningún mapa municipal;
  5. cada cartografía se escribe una sola vez: ninguna carpeta de data/geo es copia de otra (que una provincia no cambie
     entre dos seccionados, como Segovia o Melilla entre 2019 y 2023, se informa pero no es una copia).
Sale con código 1 si algo falla."""
import json, os, sys, glob, hashlib, collections
D = sys.argv[1] if len(sys.argv) > 1 else 'data'
J = lambda p: json.load(open(p))
els = J(f'{D}/elections.json')['elections']; cartos = {c['id']: c for c in J(f'{D}/cartografias.json')['cartografias']}
fail = []; out = {}
for e in els:
    eid, c = e['id'], e.get('cartografia')
    if not c or c not in cartos or cartos[c].get('estado') != 'disponible': fail.append(f'{eid}: cartografía {c} no disponible'); continue
    idx = {r[0]: r[3] for r in J(f'{D}/{eid}/index.json')}
    st = collections.Counter(); extra = collections.Counter()
    for f in sorted(glob.glob(f'{D}/{eid}/geo/*.json')):
        p = os.path.basename(f); L = J(f)['features']; S = {x['properties']['id']: x['geometry'] for x in J(f'{D}/geo/{c}/{p}')['features']}
        res = J(f'{D}/{eid}/res/{p}')['muni']
        lid = set()
        for x in L:
            k = x['properties']['id']; lid.add(k); st['poligonos'] += 1
            if k not in S: fail.append(f'{eid} {k}: falta en la geometría compartida'); continue
            if S[k] != x['geometry']: fail.append(f'{eid} {k}: geometría distinta'); continue
            st['identicos'] += 1
            nr_legacy = bool(x['properties'].get('nr')); nr_app = k not in ((res.get(k[:5]) or {}).get('s') or {})
            if nr_legacy != nr_app: fail.append(f'{eid} {k}: «sin resultados» no coincide')
        for k in set(S) - lid:
            extra[{1: 'menos_250', 0: 'sin_resultados', 2: 'municipio_con_mapa'}.get(idx.get(k[:5]), 'fuera_del_indice')] += 1
    if extra['municipio_con_mapa']: fail.append(f'{eid}: {extra["municipio_con_mapa"]} polígonos nuevos en municipios con mapa')
    out[eid] = {'cartografia': c, **st, 'solo_en_compartida': dict(extra)}
# 5) sin copias: ningún archivo de data/geo se repite byte a byte entre cartografías
h = collections.defaultdict(list)
for f in glob.glob(f'{D}/geo/*/*.json'):
    if not f.endswith('resumen.json'): h[hashlib.sha256(open(f, 'rb').read()).hexdigest()].append(f)
dups = [v for v in h.values() if len(v) > 1]   # provincias sin cambios entre dos seccionados: es un hecho de la cartografía, no una copia
cdirs = collections.Counter(c for v in dups for c in {f.split('/')[-2] for f in v})
for c in {os.path.basename(x) for x in glob.glob(f'{D}/geo/*') if os.path.isdir(x)}:
    n = len([f for f in glob.glob(f'{D}/geo/{c}/*.json') if not f.endswith('resumen.json')])
    if n and cdirs.get(c, 0) >= n: fail.append(f'data/geo/{c} es una copia completa de otra cartografía')
uso = collections.Counter(e.get('cartografia') for e in els)
print(json.dumps({'convocatorias': out, 'convocatorias_por_cartografia': uso, 'provincias_identicas_entre_cartografias': [sorted(v) for v in dups]}, ensure_ascii=False, indent=1))
if fail: print('FALLOS', len(fail), fail[:20]); sys.exit(1)
print('OK geometría compartida: idéntica a la geometría por convocatoria en todos los municipios con mapa; sin duplicados')
