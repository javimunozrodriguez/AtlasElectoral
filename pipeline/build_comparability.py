#!/usr/bin/env python3
"""Tabla de comparabilidad territorial de secciones entre dos convocatorias, a partir de la cartografía ORIGINAL
(coordenadas proyectadas de los shapefiles, no la geometría simplificada de la web).
Uso: python3 pipeline/build_comparability.py --shp-a <dir> --config-a config/municipales_2019.json \
        --shp-b <dir> --config-b config/municipales_2023.json --out data
Criterios (fijados por el usuario): IoU ≥ 0,98 comparable (C); 0,95 ≤ IoU < 0,98 con cautela (P); IoU < 0,95 no comparable (N).
La correspondencia se busca por geometría, no por código: una sección puede conservar el código y no ser el mismo territorio,
o cambiar de código siendo el mismo. No se reparten votos ni se estiman correspondencias: si no hay pareja con IoU ≥ 0,95 → N.
Salida: data/comparabilidad/<idA>__<idB>/<prov>.json  {secA: [secB|null, iou|null, nivel(, "A" si el municipio tiene alerta de alineación)]}  (+ resumen.json)
Solo requiere numpy."""
import argparse, json, glob, os, hashlib, collections, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import overlay as O

T_OK, T_WARN = 0.98, 0.95

def read_dbf(path):
    import struct
    f = open(path, 'rb').read(); n, hl, rl = struct.unpack('<IHH', f[4:12]); fl = []; p = 32
    while f[p] != 0x0D: fl.append((f[p:p+11].split(b'\0')[0].decode(), f[p+16])); p += 32
    rows = []
    for i in range(n):
        rec = f[hl+i*rl+1: hl+(i+1)*rl]; q = 0; r = {}
        for nm, ln in fl: r[nm] = rec[q:q+ln].decode('utf-8', 'replace').strip(); q += ln
        rows.append(r)
    return rows

def read_shp(path):
    import struct
    s = open(path, 'rb').read(); pos = 100; out = []
    while pos < len(s):
        _, cl = struct.unpack('>2i', s[pos:pos+8]); b = s[pos+8:pos+8+cl*2]; pos += 8 + cl*2
        npart, npts = struct.unpack('<2i', b[36:44])
        parts = list(struct.unpack('<%di' % npart, b[44:44+4*npart])) + [npts]
        pts = np.frombuffer(b, '<f8', npts*2, 44+4*npart).reshape(-1, 2)
        out.append([pts[parts[i]:parts[i+1]] for i in range(npart)])
    return out

def sha(path):
    h = hashlib.sha256(); h.update(open(path, 'rb').read()); return h.hexdigest()

def load(shpdir, cfg):
    sh = cfg['shapefile']
    if sh.get('format') == 'gpkg':   # 2007: cartografía depurada (GeoPackage en ETRS89 / UTM 30N)
        import gpkg
        src = glob.glob(os.path.join(shpdir, '**', sh['name'] + '.gpkg'), recursive=True)[0]
        at, g, srs, _ = gpkg.read_gpkg(src, sh['layer'])
        if srs != 25830: sys.exit(f'{src}: la capa {sh["layer"]} no está en EPSG:25830. Detente y revisa la proyección.')
        keys = [a[sh['key']] for a in at]; dup = [k for k, n in collections.Counter(keys).items() if n > 1]
        G = {k: O.rings_ccw(r) for k, r in zip(keys, g) if k and k not in dup}
        ALERTA.update(a[sh['muni']] for a in at if sh.get('alerta') and int(a.get(sh['alerta']) or 0))
        return G, {'gpkg': sha(src), 'capa': sh['layer'], 'srs': srs}, dup, sum(1 for k in keys if not k)
    base = glob.glob(os.path.join(shpdir, '**', sh['name'] + '.shp'), recursive=True)[0][:-4]
    prj = open(base + '.prj').read()
    if 'UTM_Zone_30N' not in prj and 'UTM zone 30N' not in prj: sys.exit(f'{base}.prj no es ETRS89 / UTM 30N: {prj[:120]}… Detente y revisa la proyección.')
    at = read_dbf(base + '.dbf'); g = read_shp(base + '.shp'); keys = [a[sh['key']] for a in at]
    dup = [k for k, n in collections.Counter(keys).items() if n > 1]
    G = {}
    for k, rings in zip(keys, g):
        if k and k not in dup: G[k] = O.rings_ccw(rings)
    return G, {'shp': sha(base + '.shp'), 'dbf': sha(base + '.dbf'), 'prj': prj.strip()}, dup, sum(1 for k in keys if not k)

def r4(x): return None if x is None else int(x * 10000) / 10000   # truncar (no redondear): 0,94996 no debe mostrarse como 0,95

VERIF_MIN, VERIF_TOL = 0.90, 0.002
ALERTA = set()   # municipios con alerta de alineación territorial (2007): sus secciones no se comparan (nivel N, motivo «A»)
VER = {'verificados': 0, 'corregidos': 0, 'dif_max': 0.0}
def level(i): return 'C' if i >= T_OK else 'P' if i >= T_WARN else 'N'

def main():
    ap = argparse.ArgumentParser()
    for x in 'ab': ap.add_argument(f'--shp-{x}', required=True); ap.add_argument(f'--config-{x}', required=True)
    ap.add_argument('--out', default='data'); a = ap.parse_args()
    ca, cb = json.load(open(a.config_a)), json.load(open(a.config_b))
    A, ha, dupA, nokA = load(a.shp_a, ca); B, hb, dupB, nokB = load(a.shp_b, cb)
    bk = list(B); bb = np.array([[r[:, 0].min(), r[:, 1].min(), r[:, 0].max(), r[:, 1].max()] for k in bk for r in [np.vstack(B[k])]])
    barea = np.array([O.area(B[k]) for k in bk]); bidx = {k: i for i, k in enumerate(bk)}
    res = {}; used = {}
    for n, (k, ra) in enumerate(A.items()):
        best = (None, 0.0); same = None
        if k in B:
            same = O.iou(ra, B[k])[0]; best = (k, same)
        if best[1] < T_OK:   # buscar por geometría: cajas que se tocan y razón de áreas compatible (IoU ≤ min/max)
            P = np.vstack(ra); x0, y0, x1, y1 = P[:, 0].min(), P[:, 1].min(), P[:, 0].max(), P[:, 1].max(); aa = O.area(ra)
            cand = np.where((bb[:, 0] <= x1) & (bb[:, 2] >= x0) & (bb[:, 1] <= y1) & (bb[:, 3] >= y0) & (np.minimum(barea, aa) >= T_WARN * np.maximum(barea, aa)))[0]
            for j in cand:
                if bk[j] == k: continue
                v = O.iou(ra, B[bk[j]])[0]
                if v > best[1]: best = (bk[j], v)
        # Verificación independiente (barrido) de la pareja elegida cuando el IoU decide el nivel (0,90 ≤ IoU < 1)
        if best[0] and VERIF_MIN <= best[1] < 1.0:
            v2 = O.iou_scan(ra, B[best[0]]); VER['verificados'] += 1; d = abs(v2 - best[1]); VER['dif_max'] = max(VER['dif_max'], d)
            if d > VERIF_TOL: VER['corregidos'] += 1; best = (best[0], v2)
            if best[0] == k: same = best[1]
        if k[:5] in ALERTA:   # condición fijada por el usuario: no se usan en comparaciones históricas; se conserva el IoU como información
            res[k] = [best[0] if best[1] >= T_WARN else None, r4(best[1] if best[1] >= T_WARN else same), 'N', 'A']
        elif best[1] >= T_WARN:
            res[k] = [best[0], r4(best[1]), level(best[1])]; used.setdefault(best[0], []).append(k)
        else:
            res[k] = [None, r4(same), 'N']
        if n % 2000 == 0: print(n, '/', len(A), file=sys.stderr)
    clash = {b: v for b, v in used.items() if len(v) > 1}   # con IoU > 0,5 no puede ocurrir; se comprueba
    assert not clash, clash
    # Desde v15 la tabla se nombra por CARTOGRAFÍA (config 'cartografia'), no por convocatoria: la comparten todas las elecciones
    # que usan esa cartografía. Configuraciones sin ese campo: nombre por convocatoria (formato anterior).
    pair = (ca['cartografia'] + '__' + cb['cartografia']) if ca.get('cartografia') and cb.get('cartografia') else (ca['id'] + '__' + cb['id']); od = os.path.join(a.out, 'comparabilidad', pair); os.makedirs(od, exist_ok=True)
    byp = collections.defaultdict(dict)
    for k, v in res.items(): byp[k[:2]][k] = v
    for p, d in byp.items(): json.dump(d, open(os.path.join(od, p + '.json'), 'w'), separators=(',', ':'))
    cnt = collections.Counter(v[2] for v in res.values())
    renum = sum(1 for k, v in res.items() if v[0] and v[0] != k)
    same_code_not_same = sum(1 for k, v in res.items() if k in B and (v[0] != k))
    summ = {"par": [ca['id'], cb['id']], "cartografias": [ca.get('cartografia'), cb.get('cartografia')], "umbrales": {"comparable": T_OK, "cautela": T_WARN},
            "secciones_a": len(A), "secciones_b": len(B), "comparables": cnt['C'], "cautela": cnt['P'], "no_comparables": cnt['N'],
            "pct_comparables": round(100 * cnt['C'] / len(A), 2), "misma_seccion_con_otro_codigo": renum,
            "mismo_codigo_otro_territorio": same_code_not_same,
            "b_sin_pareja": len(set(B) - set(used)),
            "alerta_alineacion": {"municipios": len(ALERTA), "secciones_excluidas": sum(1 for v in res.values() if len(v) > 3)},
            "claves_repetidas": {"a": dupA, "b": dupB}, "registros_sin_clave": {"a": nokA, "b": nokB},
            "entradas": {"a": ha, "b": hb}, "calculo": {"pares_evaluados_green": O.STATS['green'], "pares_recalculados_por_barrido": O.STATS['barrido'], "hueco_max_m": round(max([g for g, _ in O.GAPS], default=0), 4),
            "verificacion_por_barrido": {"criterio": f"pareja elegida con {VERIF_MIN} ≤ IoU < 1; si difiere más de {VERIF_TOL}, se usa el barrido", "verificados": VER['verificados'], "corregidos": VER['corregidos'], "dif_max": round(VER['dif_max'], 4)}}, "metodo": "IoU exacto (teorema de Green, pipeline/overlay.py) sobre coordenadas ETRS89/UTM30 originales; si el contorno de la intersección no cierra o el resultado es imposible, se recalcula por barrido de líneas"}
    json.dump(summ, open(os.path.join(od, 'resumen.json'), 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in summ.items() if k != 'entradas'}, ensure_ascii=False))
if __name__ == '__main__': main()
