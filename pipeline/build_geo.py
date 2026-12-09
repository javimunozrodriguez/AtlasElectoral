#!/usr/bin/env python3
"""Geometría COMPARTIDA por cartografía (v15): data/geo/<cartografia>/<prov>.json + resumen.json.
Uso: python3 pipeline/build_geo.py --shp <dir shapefile o GeoPackage> --config config/municipales_2019.json --out data

Una cartografía (un seccionado del INE, o la cartografía depurada de 2007) se escribe UNA sola vez y la usan todas las
convocatorias que la declaran en su campo «cartografia» (por ejemplo, municipales de mayo de 2019 y generales de abril y
noviembre de 2019). A diferencia de data/<convocatoria>/geo, incluye TODOS los municipios de la cartografía, también los de
menos de 250 habitantes, que en las generales sí tienen resultados por sección.
Mismo procedimiento geométrico que pipeline/build_data.py (mismas funciones: lectura, simplificación Douglas-Peucker de 4 m,
conversión UTM30 -> WGS84 con la serie de Krüger), de modo que los polígonos de los municipios que ya estaban en la geometría
por convocatoria salen idénticos (lo comprueba tests/verify_geo_compartida.py).
Las propiedades de cada polígono son solo {"id": CUSEC}: «sin resultados» depende de la convocatoria y lo calcula la app.
No modifica los archivos originales ni la geometría por convocatoria. Solo requiere numpy."""
import argparse, json, glob, os, hashlib, collections, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_data as B


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--shp', required=True); ap.add_argument('--config', required=True)
    ap.add_argument('--out', default='data'); ap.add_argument('--tol', type=float, default=4.0)
    a = ap.parse_args(); cfg = json.load(open(a.config)); sh = cfg['shapefile']; carto = cfg.get('cartografia')
    if not carto: sys.exit(f'{a.config}: falta el campo «cartografia». Detente: no se puede saber dónde escribir la geometría.')
    if sh.get('format') == 'gpkg':
        import gpkg
        src = glob.glob(os.path.join(a.shp, '**', sh['name'] + '.gpkg'), recursive=True)[0]
        attrs, shapes, srs, _ = gpkg.read_gpkg(src, sh['layer'])
        if srs != 25830: sys.exit(f'{src}: la capa {sh["layer"]} no está en EPSG:25830. Detente y revisa la proyección.')
        inputs = [src]; prj = f'EPSG:{srs} (GeoPackage, capa {sh["layer"]})'
    else:
        base = glob.glob(os.path.join(a.shp, '**', sh['name'] + '.shp'), recursive=True)[0][:-4]
        prj = open(base + '.prj').read().strip()
        if 'UTM_Zone_30N' not in prj and 'UTM zone 30N' not in prj: sys.exit(f'{base}.prj no es ETRS89 / UTM 30N. Detente y revisa la proyección.')
        attrs = B.read_dbf(base + '.dbf', sh.get('encoding', 'utf-8')); shapes = B.read_shp(base + '.shp')
        inputs = [base + x for x in ('.shp', '.dbf', '.prj')]
    keys = [at[sh['key']] for at in attrs]
    cnt = collections.Counter(keys); dup = sorted(k for k, n in cnt.items() if n > 1); bad = sorted(k for k in cnt if not (len(k) == 10 and k.isdigit()))
    if dup or bad: sys.exit(f'Claves repetidas ({len(dup)}) o mal formadas ({len(bad)}): {dup[:5]} {bad[:5]}. Detente: hay que depurar la cartografía antes.')
    od = os.path.join(a.out, 'geo', carto); os.makedirs(od, exist_ok=True)
    byp = collections.defaultdict(list)
    for k, g in sorted(zip(keys, shapes), key=lambda x: x[0]): byp[k[:2]].append((k, g))
    for p, items in sorted(byp.items()):
        feats = [{"type": "Feature", "properties": {"id": k}, "geometry": B.geom(g, a.tol)} for k, g in items]
        json.dump({"type": "FeatureCollection", "features": feats}, open(os.path.join(od, p + '.json'), 'w'), separators=(',', ':'))
    hs = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest()
    res = {"cartografia": carto, "secciones": len(keys), "municipios": len({k[:5] for k in keys}), "provincias": len(byp),
           "tolerancia_simplificacion_m": a.tol, "proyeccion_entrada": prj,
           "conversion": "ETRS89/UTM30 -> WGS84 con serie de Krüger (pipeline/build_data.py: utm30_to_wgs84)",
           "entradas_sha256": {os.path.basename(f): hs(f) for f in inputs}, "config": os.path.basename(a.config),
           "comando": "python3 pipeline/build_geo.py --shp <SHP> --config <config> --out <out>"}
    json.dump(res, open(os.path.join(od, 'resumen.json'), 'w'), ensure_ascii=False, indent=1)
    print({k: v for k, v in res.items() if k not in ('entradas_sha256', 'proyeccion_entrada')})


if __name__ == '__main__': main()
