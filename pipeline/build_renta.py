#!/usr/bin/env python3
"""Genera data/renta/<año>/<provincia>.json (apartado Socioeconómica) a partir de los ficheros ORIGINALES del INE (ADRH) y de la
correspondencia de secciones (config/insumos/renta/correspondencia_<año>.json, pipeline/build_renta_corr.py).

Uso: python3 pipeline/build_renta.py --anio 2019 --renta <CSV ADRH «Indicadores de renta media y mediana»> \
        [--poblacion <CSV ADRH «Indicadores demográficos»>] --out data
     (--poblacion es obligatorio desde la renta de 2020: identifica los valores asignados por el INE)

Salida por sección ELECTORAL de la cartografía de la convocatoria: [valor | null, estado(, sección del INE si el código difiere)]
  C  renta directa (IoU ≥ 0,98, sin trasvase relevante)                         → entra en los cálculos
  P  renta con cautela (IoU 0,95–0,98, o trasvase relevante)                    → entra en los cálculos, con aviso
  N  sin correspondencia territorial (división, fusión, redelimitación)          → null
  A  valor ASIGNADO por el INE (sección o municipio de menos de 100 habitantes)  → null («No disponible»)
  S  sin dato en el INE (umbral, renta negativa, territorio no publicado)        → null
Orden de precedencia: N (no hay sección del INE que corresponda), después S, después A. Nunca se imputa, se interpola ni se
sustituye un dato por el de otro año o de otra sección. Los null NUNCA son cero.

Formato de entrada (hipótesis pendiente de comprobar con el fichero real, ver README): tabla de INEbase exportada en CSV
(separador «;» o tabulador), con columnas Municipios, Distritos, Secciones, una columna con el nombre del indicador, Periodo y
Total; cada celda territorial empieza por su código (5, 7 o 10 dígitos); números en formato español («13.524» o «13.524,5»);
«.», «..» o vacío = sin dato. El lector valida la estructura y se detiene si no la reconoce (no adivina)."""
import argparse, csv, json, os, re, sys, unicodedata, hashlib, collections, datetime, glob, io

ESTADOS = ('C', 'P', 'N', 'A', 'S')


def norm(s):
    return unicodedata.normalize('NFD', str(s)).encode('ascii', 'ignore').decode().lower().strip()


def num(s):
    s = str(s).strip()
    if s in ('', '.', '..', '-', '…'): return None
    s = s.replace('.', '').replace(',', '.') if re.fullmatch(r'-?[\d.]+(,\d+)?', s) else s
    try: return float(s)
    except ValueError: raise SystemExit(f'Valor no numérico en el fichero del INE: {s!r}. Revisa el formato antes de continuar.')


def read_table(path):
    raw = open(path, 'rb').read()
    for enc in ('utf-8-sig', 'latin-1'):
        try: txt = raw.decode(enc); break
        except UnicodeDecodeError: continue
    sep = '\t' if txt.split('\n', 1)[0].count('\t') > txt.split('\n', 1)[0].count(';') else ';'
    rows = list(csv.reader(io.StringIO(txt), delimiter=sep))
    hdr = [norm(h) for h in rows[0]]
    def col(pred, what):
        ix = [i for i, h in enumerate(hdr) if pred(h)]
        if len(ix) != 1: raise SystemExit(f'{path}: no se reconoce la columna «{what}» en la cabecera {rows[0]}. Revisa el formato antes de continuar.')
        return ix[0]
    c = {'mun': col(lambda h: h.startswith('municipio'), 'Municipios'), 'dis': col(lambda h: h.startswith('distrito'), 'Distritos'),
         'sec': col(lambda h: h.startswith('seccion'), 'Secciones'), 'per': col(lambda h: h.startswith('periodo'), 'Periodo'), 'tot': col(lambda h: h == 'total', 'Total')}
    rest = [i for i in range(len(hdr)) if i not in c.values()]
    if len(rest) != 1: raise SystemExit(f'{path}: se esperaba una única columna de indicador; hay {[rows[0][i] for i in rest]}.')
    c['ind'] = rest[0]
    return c, rows[1:]


def code(cell, n):
    m = re.match(r'\s*(\d{%d})\b' % n, cell or ''); return m.group(1) if m else None


def load_indicator(path, indicator, year):
    """{nivel: {código: valor|None}} con nivel 'sec' (10 dígitos), 'dis' (7) y 'mun' (5), para un indicador y un año."""
    c, rows = read_table(path); out = {'sec': {}, 'dis': {}, 'mun': {}}; target = norm(indicator); seen_ind = set()
    for r in rows:
        if len(r) <= max(c.values()): continue
        seen_ind.add(r[c['ind']].strip())
        if norm(r[c['ind']]) != target or str(r[c['per']]).strip()[:4] != str(year): continue
        s, d, m = code(r[c['sec']], 10), code(r[c['dis']], 7), code(r[c['mun']], 5)
        lvl, k = ('sec', s) if s else ('dis', d) if d else ('mun', m) if m else (None, None)
        if not lvl: continue
        if k in out[lvl]: raise SystemExit(f'{path}: {k} aparece dos veces para «{indicator}» {year}.')
        out[lvl][k] = num(r[c['tot']])
    if not out['sec']: raise SystemExit(f'{path}: no hay ninguna sección con «{indicator}» en {year}. Indicadores vistos: {sorted(seen_ind)[:12]}')
    return out


def sha(p):
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--anio', required=True); ap.add_argument('--renta', required=True); ap.add_argument('--poblacion')
    ap.add_argument('--config', default='config/renta.json'); ap.add_argument('--corr', default=None); ap.add_argument('--out', default='data')
    ap.add_argument('--geo', default=None, help='carpeta de la geometría electoral (por defecto data/geo/<cartografía>)')
    a = ap.parse_args(); y = int(a.anio)
    cfg = json.load(open(a.config)); Y = cfg['anios'][a.anio]; pmin = cfg['umbrales']['poblacion_minima']
    corr_p = a.corr or os.path.join(os.path.dirname(a.config), 'insumos', 'renta', f'correspondencia_{a.anio}.json'); corr = json.load(open(corr_p))
    R = load_indicator(a.renta, cfg['indicador'], y)
    asign = y >= cfg['asignados_desde']
    if asign and not a.poblacion: sys.exit(f'Renta {y}: el INE asigna valores a las secciones de menos de {pmin} habitantes. Hace falta --poblacion (tabla de indicadores demográficos) para identificarlas; no se adivinan.')
    P = load_indicator(a.poblacion, 'Población', y) if a.poblacion else None
    geo = a.geo or os.path.join(a.out, 'geo', Y['cartografia'])
    out = collections.defaultdict(dict); cnt = collections.defaultdict(collections.Counter); incid = []
    secs = corr['secciones']
    for k, (pair, iou, lvl, mot) in sorted(secs.items()):
        prov = k[:2]
        if lvl == 'N': e = [None, 'N']
        else:
            v = R['sec'].get(pair)
            if v is None or v <= 0: e = [None, 'S']
            elif asign and (P['sec'].get(pair) is None or P['sec'][pair] < pmin or (P['mun'].get(pair[:5]) is not None and P['mun'][pair[:5]] < pmin)):
                e = [None, 'A']   # valor asignado por el INE: «No disponible», sea cual sea la correspondencia cartográfica
                if P['sec'].get(pair) is None: incid.append({'seccion': pair, 'nota': 'el INE no publica su población: no se puede comprobar si el valor es asignado; se marca como asignado (no disponible)'})
                elif P['mun'].get(pair[:5], 0) >= pmin and all(x is None or abs(x - v) > 0.5 for x in (R['dis'].get(pair[:7]), R['mun'].get(pair[:5]))):
                    incid.append({'seccion': pair, 'renta': v, 'nota': 'sección de menos de 100 habitantes cuyo valor no coincide con el de su distrito ni con el de su municipio'})
            else: e = [round(v, 2), lvl]
            if pair != k: e.append(pair)
        out[prov][k] = e; cnt[prov][e[1]] += 1
    # Validaciones: estados, null nunca con C/P, valores positivos, todas las secciones de la cartografía presentes
    faltan = []
    for f in sorted(glob.glob(os.path.join(geo, '[0-9][0-9].json'))):
        ids = {ft['properties']['id'] for ft in json.load(open(f))['features']}; p = os.path.basename(f)[:2]
        faltan += sorted(ids - set(out[p]))
    for p, d in out.items():
        for k, e in d.items():
            assert e[1] in ESTADOS, (k, e)
            assert (e[0] is None) == (e[1] in 'NAS'), (k, e)
            assert e[0] is None or e[0] > 0, (k, e)
    if faltan: sys.exit(f'{len(faltan)} secciones de la cartografía {Y["cartografia"]} no tienen entrada en la correspondencia (p. ej. {faltan[:5]}).')
    od = os.path.join(a.out, 'renta', a.anio); os.makedirs(od, exist_ok=True)
    for p, d in out.items(): json.dump(d, open(os.path.join(od, p + '.json'), 'w'), separators=(',', ':'))
    usadas = {e[2] if len(e) > 2 else k for d in out.values() for k, e in d.items() if e[1] != 'N'}
    tot = collections.Counter(); [tot.update(c) for c in cnt.values()]
    resumen = {'anio_renta': y, 'indicador': cfg['indicador'], 'unidad': cfg['unidad'], 'fuente': cfg['fuente'],
               'cartografia': Y['cartografia'], 'seccionado_renta': Y['seccionado_renta']['fecha'], 'convocatorias': Y['convocatorias'],
               'estados': dict(tot), 'por_provincia': {p: dict(c) for p, c in sorted(cnt.items())},
               'secciones_ine_sin_usar': len({k for k, v in R['sec'].items() if v is not None and v > 0} - usadas), 'incidencias': incid[:500], 'n_incidencias': len(incid),
               'avisos_provincia': cfg['avisos_provincia'].get(a.anio, {}),
               'entradas': {'renta': {'fichero': os.path.basename(a.renta), 'sha256': sha(a.renta)}, 'poblacion': {'fichero': os.path.basename(a.poblacion), 'sha256': sha(a.poblacion)} if a.poblacion else None,
                            'correspondencia': {'fichero': os.path.basename(corr_p), 'sha256': sha(corr_p)}},
               'generado': datetime.date.today().isoformat()}
    json.dump(resumen, open(os.path.join(od, 'resumen.json'), 'w'), ensure_ascii=False, indent=1)
    ip = os.path.join(a.out, 'renta', 'index.json'); idx = json.load(open(ip)) if os.path.exists(ip) else {'anios': {}}
    idx['anios'][a.anio] = {k: resumen[k] for k in ('cartografia', 'seccionado_renta', 'convocatorias', 'estados', 'avisos_provincia', 'generado')}
    idx.update({'fuente': cfg['fuente'], 'fuente_url': cfg['fuente_url'], 'indicador': cfg['indicador'], 'unidad': cfg['unidad'], 'avisos': cfg['avisos']})
    json.dump(idx, open(ip, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({'anio': y, 'estados': dict(tot), 'incidencias': len(incid)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
