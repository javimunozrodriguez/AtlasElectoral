#!/usr/bin/env python3
"""Migración NO destructiva de las tablas de comparabilidad a nombres por cartografía (v15).
Uso: python3 pipeline/migrar_comparabilidad.py [data]
Las tablas se calcularon entre las cartografías de dos convocatorias (build_comparability.py lee los shapefiles), así que
son tablas entre cartografías. Esta herramienta copia data/comparabilidad/<conv_a>__<conv_b>/ a
data/comparabilidad/<cartografia_a>__<cartografia_b>/ (cartografías según data/elections.json), byte a byte.
No borra ni modifica las carpetas antiguas, que la app sigue usando como respaldo. Si el destino existe, solo comprueba que
es idéntico (y se detiene si no lo es). Revertir: borrar las carpetas nuevas que lista la salida."""
import json, os, sys, shutil, hashlib
D = sys.argv[1] if len(sys.argv) > 1 else 'data'
C = os.path.join(D, 'comparabilidad'); carto = {e['id']: e.get('cartografia') for e in json.load(open(os.path.join(D, 'elections.json')))['elections']}
h = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest()
for d in sorted(os.listdir(C)):
    if '__' not in d: continue
    a, b = d.split('__')
    if a not in carto or b not in carto: continue   # ya es una carpeta por cartografía (o de otra convocatoria)
    ca, cb = carto[a], carto[b]
    if not ca or not cb: sys.exit(f'{d}: alguna convocatoria no tiene cartografía en elections.json')
    if ca == cb: sys.exit(f'{d}: las dos convocatorias declaran la misma cartografía ({ca}); la tabla no debería existir. Detente.')
    nd = os.path.join(C, f'{ca}__{cb}'); os.makedirs(nd, exist_ok=True); n = 0
    for f in sorted(os.listdir(os.path.join(C, d))):
        src, dst = os.path.join(C, d, f), os.path.join(nd, f)
        if os.path.exists(dst):
            if h(src) != h(dst): sys.exit(f'{dst} existe y es distinto de {src}. Detente.')
        else: shutil.copy2(src, dst)
        assert h(src) == h(dst); n += 1
    print(f'{d} -> {ca}__{cb}: {n} archivos idénticos')
