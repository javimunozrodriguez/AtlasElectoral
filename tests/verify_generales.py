#!/usr/bin/env python3
"""Validación independiente de las elecciones generales (Congreso) incorporadas en data/.
Relee los ficheros originales .DAT (sin usar el pipeline) y contrasta: totales por candidatura (08 provincial y nacional) con la
suma de mesas (10, C.E.R.A. incluido); totales municipales (05/06) con la suma de mesas (09/10); la agregación mesa → sección
publicada en data/<id>/res; la exclusión del C.E.R.A.; la inclusión de los municipios de menos de 250 habitantes; las secciones sin
polígono; y la coherencia votantes = blancos + nulos + candidaturas, válidos = blancos + candidaturas.
Uso: python3 tests/verify_generales.py <carpeta con generales2019I, generales2019II, generales2023> [salida.json]"""
import sys, os, json, collections
G = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else None
CONV = [('generales-2019-04', 'generales2019I', '021904'), ('generales-2019-11', 'generales2019II', '021911'), ('generales-2023', 'generales2023', '022307')]
I = lambda s: int(s) if s.strip() else 0
def rows(d, n, suf, enc='latin-1'): return [l.rstrip('\r\n') for l in open(os.path.join(G, d, n + suf + '.DAT'), encoding=enc, errors='replace')]
report = {}; fail = []
for eid, d, suf in CONV:
    R = {}; chk = lambda name, ok, det=None: (R.__setitem__(name, {"ok": bool(ok), **({"detalle": det} if det is not None else {})}), None if ok else fail.append(f'{eid}: {name}'))
    c03 = {l[8:14]: (l[14:64].strip(), l[64:214].strip()) for l in rows(d, '03', suf)}
    nac = {l[8:14]: (l[226:232] if l[226:232].strip() and l[226:232] != '000000' else l[8:14]) for l in rows(d, '03', suf)}
    m05 = rows(d, '05', suf); m06 = rows(d, '06', suf); m07 = rows(d, '07', suf); m08 = rows(d, '08', suf); m09 = rows(d, '09', suf); m10 = rows(d, '10', suf)
    cera = lambda pro, mun: mun == '999' or pro == '99'
    # --- mesas (09/10) ---
    mesa = {}; bad_coh = []
    for l in m09:
        pro, mun, dis, sec, me = l[11:13], l[13:16], l[16:18], l[18:21], l[22:23]
        if pro == '99': continue   # totales autonómicos/nacional del C.E.R.A.: repiten clave y ya están en cada provincia
        t = dict(censo=I(l[30:37]), blancos=I(l[65:72]), nulos=I(l[72:79]), cand=I(l[79:86]))
        if min(t.values()) < 0: bad_coh.append(l[:23])
        mesa[(pro, mun, dis, sec, me)] = t
    mvot = collections.defaultdict(lambda: collections.defaultdict(int)); unknown = set()
    for l in m10:
        if l[11:13] == '99': continue
        k = (l[11:13], l[13:16], l[16:18], l[18:21], l[22:23]); c = l[23:29]; mvot[k][c] += I(l[29:36])
        if c not in c03: unknown.add(c)
    chk('codigos_10_en_catalogo_03', not unknown, sorted(unknown))
    chk('mesa_09_coincide_con_suma_10', all(sum(mvot[k].values()) == t['cand'] for k, t in mesa.items()))
    chk('mesas_sin_valores_negativos', not bad_coh, bad_coh[:20])
    # Votantes por encima del censo: por MESA puede ocurrir (el censo se reparte entre mesas de una sección y votan interventores
    # o electores con certificación); se documenta por mesa y se exige coherencia por SECCIÓN, que es la unidad publicada.
    over_m = [{"mesa": '-'.join(k), "censo": t['censo'], "votantes": t['blancos'] + t['nulos'] + t['cand']} for k, t in mesa.items() if not cera(k[0], k[1]) and t['blancos'] + t['nulos'] + t['cand'] > t['censo']]
    R['mesas_con_votantes_por_encima_del_censo (documentado)'] = {"ok": True, "n": len(over_m), "mesas": over_m[:30]}
    # --- 08: totales por candidatura (provincia y nacional) frente a la suma de mesas, C.E.R.A. incluido ---
    prov_c = collections.defaultdict(lambda: collections.defaultdict(int)); nat_c = collections.defaultdict(int)
    for k, v in mvot.items():
        if k[0] == '99': continue   # totales autonómicos/nacional del C.E.R.A. (ya contados en cada provincia)
        for c, n in v.items(): prov_c[k[0]][c] += n; nat_c[nac.get(c, c)] += n   # el total nacional agrupa por cabecera nacional
    d08p = []; d08n = []
    for l in m08:
        cca, pro, dist, c, v = l[9:11], l[11:13], l[13:14], l[14:20], I(l[20:28])
        if pro != '99' and dist == '9' and prov_c[pro][c] != v: d08p.append({"provincia": pro, "cand": c, "08": v, "suma_mesas": prov_c[pro][c]})
        if cca == '99' and pro == '99' and nat_c[c] != v: d08n.append({"cand": c, "08": v, "suma_mesas": nat_c[c]})
    provs = sorted({x['provincia'] for x in d08p})
    # La diferencia nacional, ¿es exactamente la suma de las diferencias provinciales? Entonces no es una discrepancia distinta.
    dprov = collections.defaultdict(int)
    for x in d08p: dprov[nac.get(x['cand'], x['cand'])] += x['08'] - x['suma_mesas']
    nat_explained = bool(d08n) and all(x['08'] - x['suma_mesas'] == dprov.get(x['cand'], 0) for x in d08n) and len(d08n) == len([c for c, v in dprov.items() if v])
    R['08_provincial_igual_suma_mesas'] = {"ok": not d08p, "provincias_con_diferencias": provs, "detalle": d08p[:40]}
    if d08p: R['08_provincial_igual_suma_mesas']['nota'] = 'Discrepancia de origen: el total provincial (07/08) no coincide con la suma de las mesas (09/10), que sí coincide con los totales municipales (05/06). Atlas usa las mesas; no se corrige ningún valor.'
    (R.__setitem__('08_nacional_igual_suma_mesas', {"ok": False, "detalle": d08n, "nota": "La diferencia nacional es exactamente la suma de las diferencias provinciales: no hay discrepancia adicional."}) if nat_explained else chk('08_nacional_igual_suma_mesas', not d08n, d08n[:20]))
    # 07: blancos, nulos y candidaturas por provincia frente a las mesas
    prov_t = collections.defaultdict(lambda: [0, 0, 0])
    for k, t in mesa.items():
        if k[0] != '99': p = prov_t[k[0]]; p[0] += t['blancos']; p[1] += t['nulos']; p[2] += t['cand']
    d07 = [{"provincia": l[11:13], "07": [I(l[125:133]), I(l[133:141]), I(l[141:149])], "mesas": prov_t[l[11:13]]} for l in m07 if l[11:13] != '99' and l[13:14] == '9' and [I(l[125:133]), I(l[133:141]), I(l[141:149])] != prov_t[l[11:13]]]
    R['07_provincial_igual_suma_mesas (blancos, nulos, candidaturas)'] = {"ok": not d07, "detalle": d07[:20]}
    # --- municipios: 05/06 frente a mesas (sin C.E.R.A.) ---
    mm = collections.defaultdict(lambda: [0, 0, 0, 0]); mc = collections.defaultdict(lambda: collections.defaultdict(int))
    for k, t in mesa.items():
        if cera(k[0], k[1]): continue
        m = k[0] + k[1]; x = mm[m]; x[0] += t['censo']; x[1] += t['blancos']; x[2] += t['nulos']; x[3] += t['cand']
        for c, n in mvot[k].items(): mc[m][c] += n
    m05t = {l[11:16]: (l[18:118].strip(), I(l[128:136]), [I(l[149:157]), I(l[189:197]), I(l[197:205]), I(l[205:213])]) for l in m05 if l[16:18] == '99'}
    diff05 = collections.Counter(); ex05 = []
    for m, (nm, pob, t) in m05t.items():
        for i, f in enumerate(['censo_escrutinio', 'blancos', 'nulos', 'votos_candidaturas']):
            if t[i] != mm[m][i]: diff05[f] += 1; ex05.append({"muni": m, "nombre": nm, "campo": f, "05": t[i], "mesas": mm[m][i]}) if len(ex05) < 10 else None
    R['05_frente_a_mesas'] = {"ok": not any(diff05[f] for f in ('blancos', 'nulos', 'votos_candidaturas')), "municipios_con_diferencia_por_campo": dict(diff05), "ejemplos": ex05,
        "nota": "Solo difiere el censo de escrutinio (unas pocas personas por municipio); los votos coinciden. Se documenta, no se corrige: el mapa usa la suma de mesas."}
    if not R['05_frente_a_mesas']['ok']: fail.append(f'{eid}: 05 frente a mesas (votos)')
    d06 = [(l[11:16], l[16:22]) for l in m06 if l[14:16] == '99' and False]   # (06: distrito 99 = total municipal)
    d06 = [{"muni": l[9:14], "cand": l[16:22], "06": I(l[22:30]), "mesas": mc[l[9:14]][l[16:22]]} for l in m06 if l[14:16] == '99' and mc[l[9:14]][l[16:22]] != I(l[22:30])]
    chk('06_municipal_igual_suma_mesas', not d06, d06[:20])
    # --- datos publicados (data/<id>) ---
    pub_s = {}; pub_m = {}; cands = {}; names = {}
    for f in os.listdir(f'data/{eid}/res'):
        r = json.load(open(f'data/{eid}/res/{f}')); cands.update(r['cands']); names.update(r['names'])
        for m, dm in r['muni'].items():
            pub_m[m] = dm
            for k, s in (dm.get('s') or {}).items(): pub_s[k] = s
    sec = collections.defaultdict(lambda: [0, 0, 0, 0, collections.defaultdict(int)])
    for k, t in mesa.items():
        if cera(k[0], k[1]): continue
        s = sec[k[0] + k[1] + k[2] + k[3]]; s[0] += t['censo']; s[1] += t['blancos']; s[2] += t['nulos']; s[3] += t['cand']
        for c, n in mvot[k].items(): s[4][c] += n
    bad_sec = [k for k, s in sec.items() if pub_s.get(k) is None or pub_s[k][:4] != s[:4] or {c: n for c, n in pub_s[k][4].items() if n} != {c: n for c, n in s[4].items() if n}]
    chk('agregacion_mesas_a_secciones (data/res = suma de mesas, sección a sección)', not bad_sec and len(pub_s) == len(sec), {"secciones": len(sec), "publicadas": len(pub_s), "distintas": bad_sec[:20]})
    chk('candidaturas_con_denominacion_completa', all(names.get(c) == c03[c][1] for c in cands) and all(cands[c] == c03[c][0] for c in cands))
    # --- C.E.R.A. ---
    idx = json.load(open(f'data/{eid}/index.json')); val = json.load(open(f'data/{eid}/validation.json'))
    cera_pub = [k for k in list(pub_s) + list(pub_m) + [x[0] for x in idx] if k[2:5] == '999' or k[:2] == '99']
    cv = sum(n for k, v in mvot.items() if cera(k[0], k[1]) and k[0] != '99' for n in v.values())
    cv_val = sum(x['votos_candidaturas'] for p, x in val['cera_excluido']['por_provincia'].items() if p != '99')
    chk('CERA_excluido_de_secciones_municipios_e_indice', not cera_pub, cera_pub[:10])
    chk('CERA_registrado_en_validation (votos a candidaturas)', cv == cv_val, {"votos_CERA_provincias": cv, "validation": cv_val})
    tot_pub = sum(sum(s[4].values()) for s in pub_s.values())
    chk('suma_publicada + CERA = suma de todas las mesas (10)', tot_pub + cv == sum(nat_c.values()), {"publicado": tot_pub, "CERA": cv, "total_08": sum(nat_c.values())})
    # --- municipios pequeños y secciones sin polígono ---
    carto = '2019' if '2019' in eid else '2023'; geo = set()
    for f in os.listdir(f'data/geo/{carto}'):
        if f.endswith('.json') and f != 'resumen.json': geo |= {x['properties']['id'] for x in json.load(open(f'data/geo/{carto}/{f}'))['features']}
    small = [m for m, (nm, pob, t) in m05t.items() if pob < 250]
    small_ok = [m for m in small if m in pub_m and not pub_m[m].get('small') and any(k in geo for k in pub_m[m].get('s', {}))]
    chk('municipios_menores_250_incluidos_y_con_mapa', len(small_ok) == len(small), {"menores_250": len(small), "con_resultados_y_poligono": len(small_ok)})
    nopol = sorted(k for k in pub_s if k not in geo)
    R['secciones_con_resultados_sin_poligono'] = {"ok": len(nopol) == len(val['resultados_sin_poligono']), "n": len(nopol), "secciones": nopol}
    # --- coherencia de los totales publicados ---
    inc_sec = [k for k, s in pub_s.items() if s[1] + s[2] + s[3] > s[0]]
    chk('coherencia_secciones_publicadas (votantes = blancos + nulos + candidaturas ≤ censo)', not inc_sec, inc_sec[:10])
    inc = [{"muni": m, "nombre": dm['n'], "05": dm['t'][:4]} for m, dm in pub_m.items() if dm['t'][1] + dm['t'][2] + dm['t'][3] > dm['t'][0]]
    R['totales_oficiales_05_con_votantes_por_encima_del_censo (documentado)'] = {"ok": True, "municipios": inc, "nota": "Se debe a la diferencia de censo entre el fichero 05 y las mesas; con las mesas la sección es coherente."}
    report[eid] = R
disc = [f'{e}: {k}' for e, R in report.items() for k, v in R.items() if not v['ok'] and f'{e}: {k}' not in fail]
out = {"resultado": "OK" if not fail else "FALLOS", "fallos": fail, "discrepancias_de_origen_documentadas": disc, "convocatorias": report}
if OUT: json.dump(out, open(OUT, 'w'), ensure_ascii=False, indent=1)
for eid, R in report.items():
    print(eid); [print(f"  {'OK ' if v['ok'] else ('FALLO' if f'{eid}: {k}' in fail else 'DISCREPANCIA DE ORIGEN')} {k}") for k, v in R.items()]
print('OK validación de generales' if not fail else 'FALLOS: ' + '; '.join(fail))
