#!/usr/bin/env python3
"""Genera data/educacion/<año>/<provincia>.json (apartado Socioeconómica) a partir de las tablas ORIGINALES del INE «Población de
15 y más años por sexo y nivel de estudios (agrupado)» del Censo Anual de Población (una por provincia, resultados por secciones
censales) y de la correspondencia de secciones (config/insumos/educacion/correspondencia_<año>.json, pipeline/build_renta_corr.py).

Uso: python3 pipeline/build_educacion.py --anio 2023 --tablas <carpeta con los CSV del INE> --out data
     (los CSV no se modifican: solo se leen; su SHA-256 queda en el resumen y en config/insumos/educacion/manifiesto_originales.json)

Salida por sección ELECTORAL de la cartografía de la convocatoria: {"s": {sección: [recuentos | null, estado(, sección del INE si el
código difiere)]}, "m": {municipio: recuentos | null}} con recuentos = [total 15+, primaria e inferior, primera etapa de secundaria,
segunda etapa y postsecundaria no superior, superior] (personas, tal como las publica el INE; Sexo = Total).
  C  correspondencia directa (IoU ≥ 0,98, sin trasvase relevante)   → recuentos
  P  con cautela (IoU 0,95–0,98, o trasvase relevante)              → recuentos, con aviso
  N  sin correspondencia territorial                                → null
  S  sin dato en el INE (celda vacía en la tabla original)          → null
«m» es la fila MUNICIPAL publicada por el INE (no una suma hecha aquí); null si el INE no la publica.
Los porcentajes se calculan en la aplicación (js/educacion.js) a partir de los recuentos. Nunca se imputa, se interpola, se reparte
ni se sustituye un dato por el de otro año o de otra sección; un null NUNCA es cero.

Validaciones (el script se detiene si fallan; no adivina): cabecera esperada, categorías exactamente las de config/educacion.json,
ningún código repetido, en cada sección o municipio los cinco valores presentes o los cinco vacíos, y los cuatro niveles sumando el
total."""
import argparse, csv, json, os, sys, glob, io, collections, datetime
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from build_renta import num, code, sha, norm   # mismos criterios de lectura que la renta (números en formato español, «.» = sin dato)

COLS = ('provincias', 'municipios', 'secciones', 'sexo', 'nivel de formacion alcanzado', 'periodo', 'total')


def read_table(path, year, cats, total_cat):
    """{'sec': {código: [5 recuentos] | None}, 'mun': {...}} para Sexo = Total y el año pedido."""
    txt = open(path, 'rb').read().decode('utf-8-sig')
    rows = list(csv.reader(io.StringIO(txt), delimiter=';'))
    hdr = [norm(h) for h in rows[0]]
    if tuple(hdr) != COLS: raise SystemExit(f'{path}: cabecera no reconocida {rows[0]}. Revisa el formato antes de continuar.')
    order = [total_cat] + cats; known = set(order); raw = {'sec': collections.defaultdict(dict), 'mun': collections.defaultdict(dict)}
    for r in rows[1:]:
        if len(r) < 7 or r[3].strip() != 'Total' or r[5].strip()[:4] != str(year): continue
        cat = r[4].strip()
        if cat not in known: raise SystemExit(f'{path}: categoría desconocida «{cat}». Se esperaban exactamente {order}.')
        s, m = code(r[2], 10), code(r[1], 5)
        lvl, k = ('sec', s) if s else ('mun', m) if m else (None, None)
        if not lvl: continue
        if cat in raw[lvl][k]: raise SystemExit(f'{path}: {k} aparece dos veces para «{cat}» {year}.')
        raw[lvl][k][cat] = num(r[6])
    out = {'sec': {}, 'mun': {}}
    for lvl in out:
        for k, d in raw[lvl].items():
            if set(d) != known: raise SystemExit(f'{path}: {k} no trae las cinco categorías ({sorted(d)}).')
            v = [d[c] for c in order]
            if all(x is None for x in v): out[lvl][k] = None; continue
            if any(x is None for x in v): raise SystemExit(f'{path}: {k} tiene unas categorías con dato y otras sin dato: {v}. No se completa.')
            if any(x < 0 or x != int(x) for x in v): raise SystemExit(f'{path}: {k} tiene recuentos no válidos: {v}.')
            if sum(v[1:]) != v[0]: raise SystemExit(f'{path}: en {k} los niveles ({sum(v[1:])}) no suman el total ({v[0]}).')
            out[lvl][k] = [int(x) for x in v]
    if not out['sec']: raise SystemExit(f'{path}: no hay ninguna sección para {year}.')
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--anio', required=True); ap.add_argument('--tablas', required=True)
    ap.add_argument('--config', default='config/educacion.json'); ap.add_argument('--corr', default=None); ap.add_argument('--out', default='data')
    ap.add_argument('--geo', default=None, help='carpeta de la geometría electoral (por defecto data/geo/<cartografía>)')
    a = ap.parse_args(); y = int(a.anio)
    cfg = json.load(open(a.config)); Y = cfg['anios'][a.anio]; cats = cfg['categorias']; bmin = cfg['umbrales']['base_minima']
    corr_p = a.corr or os.path.join(os.path.dirname(a.config), 'insumos', 'educacion', f'correspondencia_{a.anio}.json'); corr = json.load(open(corr_p))
    files = sorted(glob.glob(os.path.join(a.tablas, '*.csv')))
    if not files: sys.exit(f'No hay CSV en {a.tablas}.')
    T = {'sec': {}, 'mun': {}}; entradas = []
    for f in files:
        t = read_table(f, y, cats, cfg['categoria_total'])
        for lvl in T:
            dup = set(T[lvl]) & set(t[lvl])
            if dup: sys.exit(f'{f}: códigos ya leídos en otra tabla: {sorted(dup)[:5]}')
            T[lvl].update(t[lvl])
        entradas.append({'fichero': os.path.basename(f), 'sha256': sha(f)})
    geo = a.geo or os.path.join(a.out, 'geo', Y['cartografia'])
    out = collections.defaultdict(lambda: {'s': {}, 'm': {}}); cnt = collections.defaultdict(collections.Counter); peq = collections.Counter()
    for k, (pair, iou, lvl, mot) in sorted(corr['secciones'].items()):
        prov = k[:2]
        if lvl == 'N': e = [None, 'N']
        else:
            v = T['sec'].get(pair)
            e = [v, lvl] if v is not None else [None, 'S']
            if v is not None and v[0] < bmin: peq[prov] += 1
            if pair != k: e.append(pair)
        out[prov]['s'][k] = e; cnt[prov][e[1]] += 1
    for m, v in T['mun'].items(): out[m[:2]]['m'][m] = v
    # Validaciones: todas las secciones de la cartografía presentes; null solo con N o S; ningún cero inventado
    faltan = []
    for f in sorted(glob.glob(os.path.join(geo, '[0-9][0-9].json'))):
        ids = {ft['properties']['id'] for ft in json.load(open(f))['features']}; p = os.path.basename(f)[:2]
        faltan += sorted(ids - set(out[p]['s']))
    if faltan: sys.exit(f'{len(faltan)} secciones de la cartografía {Y["cartografia"]} no tienen entrada en la correspondencia (p. ej. {faltan[:5]}).')
    for p, d in out.items():
        for k, e in d['s'].items():
            assert e[1] in 'CPNS', (k, e); assert (e[0] is None) == (e[1] in 'NS'), (k, e)
    od = os.path.join(a.out, 'educacion', a.anio); os.makedirs(od, exist_ok=True)
    for p, d in out.items(): json.dump(d, open(os.path.join(od, p + '.json'), 'w'), separators=(',', ':'))
    usadas = {e[2] if len(e) > 2 else k for d in out.values() for k, e in d['s'].items() if e[1] in 'CP'}
    tot = collections.Counter(); [tot.update(c) for c in cnt.values()]
    resumen = {'anio': y, 'fecha_referencia': Y['fecha_referencia'], 'fuente': cfg['fuente'], 'tabla': cfg['tabla'], 'universo': cfg['universo'],
               'cartografia': Y['cartografia'], 'seccionado': Y['seccionado']['fecha'], 'convocatorias': Y['convocatorias'],
               'estados': dict(tot), 'base_pequena': sum(peq.values()), 'por_provincia': {p: dict(c) for p, c in sorted(cnt.items())},
               'municipios': {'con_dato': sum(v is not None for v in T['mun'].values()), 'sin_dato': sum(v is None for v in T['mun'].values())},
               'secciones_ine_sin_usar': len({k for k, v in T['sec'].items() if v is not None} - usadas),
               'entradas': {'tablas': entradas, 'correspondencia': {'fichero': os.path.basename(corr_p), 'sha256': sha(corr_p)}},
               'generado': datetime.date.today().isoformat()}
    json.dump(resumen, open(os.path.join(od, 'resumen.json'), 'w'), ensure_ascii=False, indent=1)
    ip = os.path.join(a.out, 'educacion', 'index.json'); idx = json.load(open(ip)) if os.path.exists(ip) else {'anios': {}}
    idx['anios'][a.anio] = {k: resumen[k] for k in ('fecha_referencia', 'cartografia', 'seccionado', 'convocatorias', 'estados', 'base_pequena', 'municipios', 'generado')}
    idx.update({k: cfg[k] for k in ('fuente', 'fuente_url', 'metodologia_url', 'tabla', 'universo', 'clasificacion', 'categorias', 'indicadores', 'avisos')})
    idx['base_minima'] = bmin; idx['agrupacion'] = cfg.get('agrupacion')
    json.dump(idx, open(ip, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({'anio': y, 'estados': dict(tot), 'base_pequena': resumen['base_pequena'], 'municipios': resumen['municipios']}, ensure_ascii=False))


if __name__ == '__main__':
    main()
