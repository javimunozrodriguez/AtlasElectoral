#!/usr/bin/env python3
"""Prueba de pipeline/build_renta.py con tablas del INE SIMULADAS (valores FICTICIOS, solo para la prueba; no son datos reales
y no se guardan en data/). Usa la correspondencia REAL de secciones (config/insumos/renta/correspondencia_<año>.json) y la
geometría electoral REAL de Badajoz (06).

Casos comprobados (renta 2023, con tabla de población):
  C  directa .................. Mérida 0608301004 (mismo código) y 0608304013 (el INE la publica como 0608304014)
  P  cautela .................. Fregenal de la Sierra 0605002001 (IoU 0,95)
  N  sin correspondencia ...... Mérida 0608303010 (redelimitación) y 0608306008 (división): null aunque el INE tenga dato
  A  asignado por el INE ...... Mérida 0608301001 (50 hab.), 0608301003 (60 hab., valor que no coincide: incidencia),
                                Acedera 0600101001 (municipio de 80 hab. aunque la sección tenga 150)
  S  sin dato ................. Mérida 0608302001 («..») y 0608302002 (renta negativa)
Además: números en formato español, null nunca es cero, todas las secciones de la cartografía tienen entrada, error si falta
--poblacion desde 2020, y renta 2019 (antes de 2020 no hay valores asignados: no se marca ningún A).

Uso: python3 tests/test_renta_pipeline.py [--keep <carpeta>]   (con --keep deja la salida para tests/test_socioeconomica.mjs)"""
import json, os, subprocess, sys, tempfile, shutil, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROV = '06'
CASOS = {'C': '0608301004', 'C_cod': '0608304013', 'P': '0605002001', 'N1': '0608303010', 'N2': '0608306008',
         'A_sec': '0608301001', 'A_inc': '0608301003', 'A_mun': '0600101001', 'S_pt': '0608302001', 'S_neg': '0608302002'}


def ficticio(code):   # valor FICTICIO determinista (euros, con decimales para probar el formato español)
    return 9000 + (int(code[-6:]) * 37) % 6000 + 0.25


def es(v):   # 13524.25 → «13.524,25»
    s = f'{v:,.2f}'; return s.replace(',', 'X').replace('.', ',').replace('X', '.')


def tablas(tmp, year, corr):
    """Escribe las dos tablas simuladas con la estructura de INEbase (hipótesis del lector) y devuelve los valores escritos."""
    secs = sorted({v[0] for k, v in corr.items() if k[:2] == PROV and v[0]} | {CASOS['N1'], CASOS['N2']})
    val = {s: ficticio(s) for s in secs}
    dis = {}; mun = {}
    for s in secs: dis.setdefault(s[:7], ficticio(s[:7] + '000')); mun.setdefault(s[:5], ficticio(s[:5] + '00000'))
    val[CASOS['A_sec']] = dis[CASOS['A_sec'][:7]]                 # asignado coherente: valor de su distrito
    val[CASOS['A_inc']] = 99999.0                                  # asignado incoherente → incidencia
    val[CASOS['S_pt']] = None; val[CASOS['S_neg']] = -1200.0
    pob = {s: 1000 for s in secs}; pob[CASOS['A_sec']] = 50; pob[CASOS['A_inc']] = 60; pob[CASOS['A_mun']] = 150
    pmun = collections.Counter();  [pmun.update({s[:5]: p}) for s, p in pob.items()]; pmun[CASOS['A_mun'][:5]] = 80
    def write(name, ind_col, ind, rows):
        p = os.path.join(tmp, name)
        with open(p, 'w', encoding='utf-8') as f:
            f.write(f'Municipios;Distritos;Secciones;{ind_col};Periodo;Total\n')
            for lvl, k, v in rows:
                m = f'{k[:5]} Municipio ficticio'; d = f'{k[:7]} distrito' if lvl != 'mun' else ''; s = f'{k} sección' if lvl == 'sec' else ''
                f.write(f'{m};{d};{s};{ind};{year};{".." if v is None else es(v) if isinstance(v, float) else v}\n')
                f.write(f'{m};{d};{s};Otro indicador;{year};1\n')      # otra fila que el lector debe ignorar
        return p
    r = [('mun', k, v) for k, v in mun.items()] + [('dis', k, v) for k, v in dis.items()] + [('sec', k, v) for k, v in val.items()]
    p = [('mun', k, str(v)) for k, v in pmun.items()] + [('sec', k, str(v)) for k, v in pob.items()]
    return write(f'renta_{year}.csv', 'Indicadores de renta media y mediana', 'Renta neta media por persona', r), \
        write(f'pob_{year}.csv', 'Indicadores demográficos', 'Población', p), val


def run(year, out, renta, pob=None, expect_ok=True):
    corr = json.load(open(os.path.join(ROOT, 'config/insumos/renta', f'correspondencia_{year}.json')))
    cfg = json.load(open(os.path.join(ROOT, 'config/renta.json')))
    tmp = os.path.dirname(renta); cp = os.path.join(tmp, f'corr_{year}.json'); geo = os.path.join(tmp, f'geo_{year}')
    json.dump({'resumen': corr['resumen'], 'secciones': {k: v for k, v in corr['secciones'].items() if k[:2] == PROV}}, open(cp, 'w'))
    os.makedirs(geo, exist_ok=True); shutil.copy(os.path.join(ROOT, 'data/geo', cfg['anios'][str(year)]['cartografia'], PROV + '.json'), geo)
    cmd = [sys.executable, os.path.join(ROOT, 'pipeline/build_renta.py'), '--anio', str(year), '--renta', renta, '--config', os.path.join(ROOT, 'config/renta.json'),
           '--corr', cp, '--out', out, '--geo', geo] + (['--poblacion', pob] if pob else [])
    r = subprocess.run(cmd, capture_output=True, text=True)
    assert (r.returncode == 0) == expect_ok, r.stdout + r.stderr
    return r, geo


def main():
    keep = sys.argv[sys.argv.index('--keep') + 1] if '--keep' in sys.argv else None
    tmp = tempfile.mkdtemp(prefix='renta_test_'); out = keep or os.path.join(tmp, 'out')
    if keep and os.path.exists(os.path.join(keep, 'renta')): shutil.rmtree(os.path.join(keep, 'renta'))
    corr23 = json.load(open(os.path.join(ROOT, 'config/insumos/renta/correspondencia_2023.json')))['secciones']
    renta, pob, val = tablas(tmp, 2023, corr23)

    # 1) Sin --poblacion desde 2020: error explícito, no se adivina qué valores son asignados
    r, _ = run(2023, out, renta, None, expect_ok=False); assert 'poblacion' in (r.stdout + r.stderr), r.stderr
    assert not os.path.exists(os.path.join(out, 'renta', '2023', PROV + '.json')), 'no debe escribir nada si falta la población'
    print('OK sin --poblacion (renta ≥ 2020) → error')

    # 2) Generación 2023
    r, geo = run(2023, out, renta, pob)
    d = json.load(open(os.path.join(out, 'renta', '2023', PROV + '.json'))); res = json.load(open(os.path.join(out, 'renta', '2023', 'resumen.json')))
    ids = {f['properties']['id'] for f in json.load(open(os.path.join(geo, PROV + '.json')))['features']}
    assert set(d) == ids, 'una entrada por sección de la cartografía electoral, ni más ni menos'
    c = CASOS
    assert d[c['C']] == [round(val[c['C']], 2), 'C'], d[c['C']]
    assert d[c['C_cod']] == [round(val['0608304014'], 2), 'C', '0608304014'], d[c['C_cod']]
    assert d[c['P']] == [round(val[c['P']], 2), 'P'], d[c['P']]
    for k in ('N1', 'N2'): assert d[c[k]] == [None, 'N'], d[c[k]]
    for k in ('A_sec', 'A_inc', 'A_mun'): assert d[c[k]][:2] == [None, 'A'], (k, d[c[k]])
    for k in ('S_pt', 'S_neg'): assert d[c[k]][:2] == [None, 'S'], (k, d[c[k]])
    print('OK estados C, C (otro código del INE), P, N, A (sección, municipio), S («..» y renta negativa)')
    assert abs(d[c['C']][0] - round(val[c['C']], 2)) < 1e-9 and d[c['C']][0] % 1 == 0.25, 'formato español con decimales'
    for k, e in d.items():
        assert e[1] in 'CPNAS' and ((e[0] is None) == (e[1] in 'NAS')) and (e[0] is None or e[0] > 0), (k, e)
        assert e[0] != 0, 'null nunca se convierte en cero'
    print('OK validaciones: null ⇔ N/A/S, sin ceros, valores positivos')
    inc = {i['seccion'] for i in res['incidencias']}
    assert c['A_inc'] in inc and c['A_sec'] not in inc, res['incidencias']
    assert res['estados'] == dict(collections.Counter(e[1] for e in d.values())), res['estados']
    assert res['entradas']['renta']['sha256'] and res['entradas']['poblacion']['sha256'], 'trazabilidad de las entradas'
    idx = json.load(open(os.path.join(out, 'renta', 'index.json')))
    assert '2023' in idx['anios'] and 'RENTA-EUROS' in idx['avisos'] and idx['unidad'] == 'euros corrientes', idx
    print('OK resumen (estados, incidencia del asignado incoherente, huellas sha256) e índice', res['estados'])

    # 3) Renta 2019: antes de 2020 el INE no asigna valores → ningún A, la sección de 50 «habitantes» conserva su valor
    corr19 = json.load(open(os.path.join(ROOT, 'config/insumos/renta/correspondencia_2019.json')))['secciones']
    t19 = os.path.join(tmp, 't19'); os.makedirs(t19); renta19, _, val19 = tablas(t19, 2019, corr19)
    run(2019, out, renta19)
    d19 = json.load(open(os.path.join(out, 'renta', '2019', PROV + '.json')))
    assert not any(e[1] == 'A' for e in d19.values()) and d19[c['A_mun']][1] == 'C', 'sin asignados antes de 2020'
    assert d19[c['S_pt']] == [None, 'S'] and d19[c['C']][1] == 'C'
    idx = json.load(open(os.path.join(out, 'renta', 'index.json'))); assert set(idx['anios']) == {'2019', '2023'}
    print('OK renta 2019 (sin --poblacion, sin asignados)', json.load(open(os.path.join(out, 'renta', '2019', 'resumen.json')))['estados'])
    sz = os.path.getsize(os.path.join(out, 'renta', '2023', PROV + '.json')); print(f'Tamaño del fichero de Badajoz: {sz/1024:.1f} KB')
    if not keep: shutil.rmtree(tmp)
    print('test_renta_pipeline: todo OK')


if __name__ == '__main__':
    main()
