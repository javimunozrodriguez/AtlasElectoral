#!/usr/bin/env python3
"""Prueba de pipeline/build_educacion.py con tablas del INE SIMULADAS (recuentos FICTICIOS, solo para la prueba; no se guardan en
data/) y con una correspondencia SIMULADA a partir de la real de 2023 (en 2023 todas las secciones son C con el mismo código, así
que se fuerzan aquí los demás casos para comprobar que el pipeline los trata bien). Geometría electoral REAL de Badajoz (06).

Casos comprobados:
  C  directa ............ Mérida 0608301004
  C  otro código ........ 0608304013, que el INE publica como 0608304014 (simulado)
  P  cautela ............ 0605002001 (simulado)
  N  sin correspondencia  0608303010 (simulado): null aunque el INE tenga dato
  S  sin dato ........... 0608302001 (celdas vacías en la tabla) y 0600101001 (municipio sin dato publicado)
  Base pequeña .......... 0608301001 (40 personas de 15+): se conserva el dato
Errores que detienen el pipeline: niveles que no suman el total, unas categorías con dato y otras vacías, categoría desconocida.
Uso: python3 tests/test_educacion_pipeline.py"""
import json, os, subprocess, sys, tempfile, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROV = '06'
CATS = ['Total', 'Educación primaria e inferior', 'Primera etapa de Educación Secundaria y similar',
        'Segunda etapa de Educación Secundaria y Educación Postsecundaria no Superior', 'Educación superior']
C = {'C': '0608301004', 'C_cod': '0608304013', 'P': '0605002001', 'N': '0608303010', 'S': '0608302001', 'S_mun': '0600101001', 'peq': '0608301001'}


def ficticio(code, total=None):   # recuentos FICTICIOS deterministas que suman el total
    t = total or 400 + (int(code[-6:]) * 37) % 1500
    a = t * (10 + int(code[-1]) % 7) // 100; b = t * 30 // 100; d = t * (20 + int(code[-2]) % 9) // 100
    return [t, a, b, t - a - b - d, d]


def es(v):   # 1234 → «1.234»
    return f'{v:,}'.replace(',', '.')


def write(tmp, name, rows, year=2023):
    p = os.path.join(tmp, name)
    with open(p, 'w', encoding='utf-8-sig') as f:
        f.write('Provincias;Municipios;Secciones;Sexo;Nivel de formación alcanzado;Periodo;Total\n')
        f.write(f'06 Badajoz;;;Total;Total;{year};1.000\n')                                   # fila provincial: se ignora
        for k, v in rows:
            m = f'{k[:5]} Municipio ficticio'; s = f'{k} sección' if len(k) == 10 else ''
            for cat, x in zip(CATS, v):
                for sexo, y in (('Total', x), ('Hombres', 1)):                              # Hombres: se ignora
                    f.write(f'06 Badajoz;{m};{s};{sexo};{cat};{year};{"" if y is None else es(y)}\n')
                f.write(f'06 Badajoz;{m};{s};Total;{cat};2021;7\n')                        # otro año: se ignora
    return p


def run(tabdir, out, cp, geo, expect_ok=True):
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'pipeline/build_educacion.py'), '--anio', '2023', '--tablas', tabdir, '--config',
                        os.path.join(ROOT, 'config/educacion.json'), '--corr', cp, '--out', out, '--geo', geo], capture_output=True, text=True)
    assert (r.returncode == 0) == expect_ok, r.stdout + r.stderr
    return r


def main():
    tmp = tempfile.mkdtemp(prefix='edu_test_'); out = os.path.join(tmp, 'out')
    corr = json.load(open(os.path.join(ROOT, 'config/insumos/educacion/correspondencia_2023.json')))
    sec = {k: v for k, v in corr['secciones'].items() if k[:2] == PROV}
    assert all(v[2] == 'C' and v[0] == k for k, v in sec.items()), 'en 2023 la correspondencia real es toda C con el mismo código'
    sec[C['C_cod']] = ['0608304014', 1.0, 'C', '']; sec[C['P']] = [C['P'], 0.96, 'P', 'iou']; sec[C['N']] = [None, 0.6, 'N', 'redelimitacion']
    cp = os.path.join(tmp, 'corr.json'); json.dump({'resumen': corr['resumen'], 'secciones': sec}, open(cp, 'w'))
    geo = os.path.join(tmp, 'geo'); os.makedirs(geo); shutil.copy(os.path.join(ROOT, 'data/geo/2023', PROV + '.json'), geo)
    ine = sorted({v[0] for v in sec.values() if v[0]} | {C['N']})
    val = {s: ficticio(s) for s in ine}; val[C['S']] = [None] * 5; val[C['S_mun']] = [None] * 5; val[C['peq']] = ficticio(C['peq'], 40)
    mun = {}
    for s, v in val.items():
        if v[0] is None: mun.setdefault(s[:5], None); continue
        m = mun.setdefault(s[:5], [0] * 5)
        if m is not None: mun[s[:5]] = [a + b for a, b in zip(m, v)]
    mun[C['S_mun'][:5]] = [None] * 5; mun['06083'] = [x + 5 for x in mun['06083'][:1]] + [mun['06083'][1] + 5] + mun['06083'][2:]   # fila municipal del INE ≠ suma
    tab = os.path.join(tmp, 'tablas'); os.makedirs(tab)
    write(tab, '66713.csv', [(k, v) for k, v in mun.items()] + [(k, v) for k, v in val.items()])

    # 1) Generación
    run(tab, out, cp, geo)
    d = json.load(open(os.path.join(out, 'educacion', '2023', PROV + '.json'))); s = d['s']
    ids = {f['properties']['id'] for f in json.load(open(os.path.join(geo, PROV + '.json')))['features']}
    assert set(s) == ids, 'una entrada por sección de la cartografía electoral, ni más ni menos'
    assert s[C['C']] == [val[C['C']], 'C'] and s[C['C_cod']] == [val['0608304014'], 'C', '0608304014'] and s[C['P']] == [val[C['P']], 'P'], 'C, C con otro código, P'
    assert s[C['N']] == [None, 'N'] and s[C['S']] == [None, 'S'] and s[C['S_mun']] == [None, 'S'], 'N y S: null'
    assert s[C['peq']] == [ficticio(C['peq'], 40), 'C'], 'base pequeña: se conserva el dato'
    for k, e in s.items():
        assert e[1] in 'CPNS' and (e[0] is None) == (e[1] in 'NS'), (k, e)
        if e[0]: assert sum(e[0][1:]) == e[0][0] and all(isinstance(x, int) for x in e[0]), (k, e)
        assert e[0] != 0 and e[0] != [0] * 5, 'null nunca se convierte en cero'
    assert d['m']['06083'] == mun['06083'], 'fila municipal: la publicada por el INE, no una suma'
    assert d['m'][C['S_mun'][:5]] is None, 'municipio sin dato: null'
    print('OK estados C, C (otro código), P, N, S, base pequeña; recuentos enteros que suman el total; fila municipal del INE')
    res = json.load(open(os.path.join(out, 'educacion', '2023', 'resumen.json')))
    assert res['base_pequena'] == 1 and res['estados']['N'] == 1 and res['estados']['P'] == 1 and res['entradas']['tablas'][0]['sha256'], res
    idx = json.load(open(os.path.join(out, 'educacion', 'index.json')))
    assert idx['anios']['2023']['fecha_referencia'] == '2023-01-01' and idx['base_minima'] == 100 and 'EDU-EDAD' in idx['avisos'] and idx['agrupacion'], idx.keys()
    print('OK resumen (estados, base pequeña, huellas sha256) e índice con avisos y agrupaciones')

    # 2) Errores: el pipeline se detiene y no adivina
    bad = os.path.join(tmp, 'bad'); os.makedirs(bad)
    for nombre, filas, msg in [('suma', [(C['C'], [100, 10, 10, 10, 10])], 'no suman'),
                               ('parcial', [(C['C'], [100, None, 30, 30, 40])], 'unas categorías con dato'),
                               ('categoria', None, 'categoría desconocida')]:
        for f in os.listdir(bad): os.remove(os.path.join(bad, f))
        p = write(bad, nombre + '.csv', filas or [(C['C'], ficticio(C['C']))])
        if nombre == 'categoria': open(p, 'a', encoding='utf-8').write(f'06 Badajoz;06083 M;{C["C"]} s;Total;Analfabetos;2023;3\n')
        r = run(bad, os.path.join(tmp, 'out_' + nombre), cp, geo, expect_ok=False); assert msg in r.stdout + r.stderr, r.stdout + r.stderr
        assert not os.path.exists(os.path.join(tmp, 'out_' + nombre, 'educacion')), 'no escribe nada si falla'
    print('OK errores: niveles que no suman, celdas parciales y categoría desconocida detienen el pipeline')
    shutil.rmtree(tmp)
    print('test_educacion_pipeline: todo OK')


if __name__ == '__main__':
    main()
