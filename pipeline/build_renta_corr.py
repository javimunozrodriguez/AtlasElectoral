#!/usr/bin/env python3
"""Correspondencia entre las secciones electorales de Atlas y las secciones del INE con las que se publica la renta (ADRH).
La renta del año N se atribuye a la sección de residencia a 1 de enero de N+1, así que cada año de renta se cruza con la
cartografía del INE de esa fecha (config/renta.json). Es un INSUMO del pipeline: no se publica en la aplicación.

Uso: python3 pipeline/build_renta_corr.py --anio 2019 --shp-electoral <dir cartografía de la app> --shp-renta <dir SECC_CE_20200101>
Salida: config/insumos/renta/correspondencia_<año>.json
  {"secciones": {sección_electoral: [sección_renta | null, IoU | null, estado, motivo]}, "resumen": {...}}
  estado C = IoU ≥ 0,98 sin trasvase relevante; P = IoU entre 0,95 y 0,98, o IoU ≥ 0,98 con trasvase relevante; N = sin correspondencia.
  motivo: "" | "iou" (P por IoU) | "trasvase" (P por trasvase) | "division" | "fusion" | "ampliada" | "redelimitacion" (N).

Criterios (fijados por el usuario, 10-12-2026): correspondencia por geometría, nunca solo por código; mismos umbrales que el
histórico electoral (pipeline/build_comparability.py, que se reutiliza sin cambios); sin repartos, agregaciones ni estimaciones.
Trasvase relevante: dentro de una correspondencia con IoU ≥ 0,98, la sección gana o cede a otras secciones al menos el 1 % de
su área y al menos 1 ha (por debajo son diferencias de digitalización). El área no dice cuánta población vive en el trozo:
por eso esas secciones pasan a «con cautela»."""
import argparse, json, os, sys, subprocess, tempfile, glob, collections, hashlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import overlay as O, build_comparability as BC


def bbox_index(G):
    ks = list(G)
    bx = np.array([[np.vstack(G[k])[:, 0].min(), np.vstack(G[k])[:, 1].min(), np.vstack(G[k])[:, 0].max(), np.vstack(G[k])[:, 1].max()] for k in ks])
    return ks, bx


def overlaps(r, ks, bx, G, skip=None):
    """Solapes (sección, m²) de los anillos r con las secciones de G cuyas cajas se tocan."""
    P = np.vstack(r); x0, y0, x1, y1 = P[:, 0].min(), P[:, 1].min(), P[:, 0].max(), P[:, 1].max(); out = []
    for j in np.where((bx[:, 0] <= x1) & (bx[:, 2] >= x0) & (bx[:, 1] <= y1) & (bx[:, 3] >= y0))[0]:
        if ks[j] == skip: continue
        i = O.inter_area(r, G[ks[j]])
        if i > 0: out.append((ks[j], i))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--anio', required=True); ap.add_argument('--shp-electoral', required=True); ap.add_argument('--shp-renta', required=True)
    ap.add_argument('--config', default='config/renta.json'); ap.add_argument('--out', default='config/insumos/renta')
    a = ap.parse_args()
    cfg = json.load(open(a.config)); Y = cfg['anios'][a.anio]; U = cfg['umbrales']
    ce = json.load(open(Y['config_electoral'])); ce = {'id': 'electoral-' + Y['cartografia'], 'cartografia': Y['cartografia'], 'shapefile': ce['shapefile']}
    sr = Y.get('seccionado') or Y['seccionado_renta']; cr = {'id': 'renta-' + a.anio, 'cartografia': 'ine' + sr['fecha'][:4],
                                      'shapefile': {'name': sr['name'], 'crs': 'EPSG:25830', 'key': 'CUSEC', 'muni': 'CUMUN', 'muniName': 'NMUN', 'proName': 'NPRO', 'pro': 'CPRO'}}
    with tempfile.TemporaryDirectory() as tmp:
        for n, c in (('a', ce), ('b', cr)): json.dump(c, open(os.path.join(tmp, n + '.json'), 'w'))
        # 1) IoU con el mismo cálculo que las tablas de comparabilidad de la app (sin modificarlo)
        subprocess.run([sys.executable, os.path.join(HERE, 'build_comparability.py'), '--shp-a', a.shp_electoral, '--config-a', os.path.join(tmp, 'a.json'),
                        '--shp-b', a.shp_renta, '--config-b', os.path.join(tmp, 'b.json'), '--out', tmp], check=True, stderr=subprocess.DEVNULL)
        d = os.path.join(tmp, 'comparabilidad', ce['cartografia'] + '__' + cr['cartografia']); tab = {}
        for f in glob.glob(os.path.join(d, '[0-9][0-9].json')): tab.update(json.load(open(f)))
        base = json.load(open(os.path.join(d, 'resumen.json')))
    A, ha, _, _ = BC.load(a.shp_electoral, ce); B, hb, _, _ = BC.load(a.shp_renta, cr)
    ak, abx = bbox_index(A); bk, bbx = bbox_index(B)
    areaA = {k: O.area(A[k]) for k in A}; areaB = {k: O.area(B[k]) for k in B}
    out, cnt, mot = {}, collections.Counter(), collections.Counter()
    for k, v in sorted(tab.items()):
        pair, iou, lvl = v[0], v[1], v[2]
        if lvl == 'C' and iou < 0.999:   # 2) ¿la correspondencia directa oculta un trasvase de territorio?
            g = sum(i for _, i in overlaps(B[pair], ak, abx, A, skip=k)); c = sum(i for _, i in overlaps(A[k], bk, bbx, B, skip=pair))
            if max(g, c) >= U['trasvase_fraccion'] * min(areaA[k], areaB[pair]) and max(g, c) >= U['trasvase_m2']: lvl, m = 'P', 'trasvase'
            else: m = ''
        elif lvl == 'C': m = ''
        elif lvl == 'P': m = 'iou'
        else:   # 3) tipo de cambio (solo informativo: el tratamiento es el mismo, «no disponible»)
            ov = sorted(((b, i / areaA[k], i / areaB[b]) for b, i in overlaps(A[k], bk, bbx, B) if i > 0.005 * min(areaA[k], areaB[b])), key=lambda t: -t[1])
            nested = [o for o in ov if o[2] >= 0.98]; big = [o for o in ov if o[1] >= 0.98]
            if len(nested) >= 2 and sum(o[1] for o in nested) >= 0.98: m = 'division'
            elif big and big[0][2] < 0.95:
                b = big[0][0]; inside = [(x, i) for x, i in overlaps(B[b], ak, abx, A) if i >= 0.98 * areaA[x]]
                m = 'fusion' if len(inside) >= 2 and sum(i for _, i in inside) >= 0.98 * areaB[b] else 'ampliada'
            else: m = 'redelimitacion'
        out[k] = [pair if lvl in 'CP' else None, iou, lvl, m]; cnt[lvl] += 1; mot[m] += 1
    res = {'anio_renta': int(a.anio), 'cartografia_electoral': Y['cartografia'], 'seccionado_renta': sr['name'], 'fecha_seccionado_renta': sr['fecha'],
           'secciones_electorales': len(A), 'secciones_renta': len(B), 'estados': dict(cnt), 'motivos': dict(mot),
           'umbrales': U, 'entradas': {'electoral': ha, 'renta': hb}, 'iou': {k: base[k] for k in ('comparables', 'cautela', 'no_comparables', 'misma_seccion_con_otro_codigo', 'mismo_codigo_otro_territorio', 'b_sin_pareja')},
           'metodo': 'IoU exacto de pipeline/build_comparability.py (sin cambios) + auditoría de trasvases en las correspondencias directas'}
    os.makedirs(a.out, exist_ok=True); p = os.path.join(a.out, f'correspondencia_{a.anio}.json')
    json.dump({'resumen': res, 'secciones': out}, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(json.dumps({k: res[k] for k in ('anio_renta', 'secciones_electorales', 'estados', 'motivos')}, ensure_ascii=False))


if __name__ == '__main__':
    main()
