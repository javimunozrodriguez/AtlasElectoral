#!/usr/bin/env python3
"""Validación independiente de las generales (Congreso) de 2008, 2011, 2015 y 2016 incorporadas en data/ (v19).

Relee los ficheros originales .DAT SIN usar el pipeline y contrasta con lo publicado en data/<id>/:
  V1 votos a candidaturas frente a los originales (provincia y total)   V5 resultados sin polígono: siguen en los totales
  V2 totales municipales y provinciales (05/06 y 07/08)                    V6 ausencias no convertidas en ceros
  V3 C.E.R.A. fuera de secciones y municipios                              V7 correspondencias cartográficas y avisos
  V4 municipios pequeños incluidos                                         V8 las convocatorias anteriores no cambian
Además, las pruebas P1–P18 (2011) y P1–P24 (2015) de las especificaciones metodológicas, con sus cifras esperadas.

Cada comprobación termina en OK, DISCREPANCIA DE ORIGEN (el propio fichero oficial no cuadra; se documenta) o FALLO (error de Atlas).
Uso: python3 tests/verify_generales_historicas.py <carpeta «Elecciones generales»> [<carpeta de la auditoría 2011-2015>] [salida.json]"""
import sys, os, json, collections, hashlib, subprocess, csv
G = sys.argv[1]; AUD = sys.argv[2] if len(sys.argv) > 2 else None; OUT = sys.argv[3] if len(sys.argv) > 3 else None
CONV = [('generales-2008', 'generales2008', '020803', '2008'), ('generales-2011', 'generales2011', '021111', '2011'),
        ('generales-2015', 'generales2015', '021512', '2015'), ('generales-2016', 'generales2016', '021606', '2016')]
I = lambda s: int(s) if s.strip() else 0
def lines(d, n, suf): return open(os.path.join(G, d, n + suf + '.DAT'), 'rb').read().decode('latin-1').splitlines()
def geo_keys(carto):
    ks = set()
    for f in os.listdir(f'data/geo/{carto}'):
        if f.endswith('.json') and f != 'resumen.json': ks |= {x['properties']['id'] for x in json.load(open(f'data/geo/{carto}/{f}'))['features']}
    return ks
report = {}; fail = []; origin = []

for eid, d, suf, carto in CONV:
    R = collections.OrderedDict()
    def chk(name, ok, det=None, origen=False):   # origen=True: si no cuadra, es una discrepancia del fichero oficial (documentada), no un fallo
        R[name] = {"estado": "OK" if ok else ("DISCREPANCIA DE ORIGEN" if origen else "FALLO"), **({"detalle": det} if det is not None else {})}
        if not ok: (origin if origen else fail).append(f'{eid}: {name}')
    cfg = json.load(open(f'config/{eid.replace("-", "_")}.json')); RC = (cfg.get('cera') or {}).get('recodificar', 0); SUMA = cfg.get('votos_candidaturas') == 'suma'
    L = {n: lines(d, n, suf) for n in ['03', '05', '06', '07', '08', '09', '10']}
    c03 = {l[8:14]: (l[14:64].rstrip(), l[64:214].rstrip()) for l in L['03']}
    # ---------- mesas (09/10), clave con comunidad autónoma ----------
    mesa = {}; keys_ca = collections.Counter()
    for l in L['09']:
        k = (l[9:11], l[11:13], l[13:16], l[16:18], l[18:21], l[21:22], l[22:23]); keys_ca[k] += 1
        mesa[k] = dict(ine=I(l[23:30]), censo=I(l[30:37]), cere_c=I(l[37:44]), cere_v=I(l[44:51]), blancos=I(l[65:72]), nulos=I(l[72:79]), cand=I(l[79:86]))
    v10 = collections.defaultdict(dict); dup10 = 0
    for l in L['10']:
        k = (l[9:11], l[11:13], l[13:16], l[16:18], l[18:21], l[21:22], l[22:23]); c = l[23:29]
        if c in v10[k]: dup10 += 1
        v10[k][c] = I(l[29:36])
    iscera = lambda k: k[2] == '999' or k[1] == '99'
    terr = {k: t for k, t in mesa.items() if not iscera(k)}; cera_p = {k: t for k, t in mesa.items() if k[2] == '999' and k[1] != '99'}; cera_s = {k: t for k, t in mesa.items() if k[1] == '99'}
    chk('P1 lectura: registros = líneas de cada .DAT', all(len(L[n]) == sum(1 for _ in open(os.path.join(G, d, n + suf + '.DAT'), 'rb')) for n in L), {n: len(L[n]) for n in L})
    chk('P2 clave de mesa única (con comunidad autónoma)', all(v == 1 for v in keys_ca.values()) and not dup10, {"mesas": len(mesa), "repetidas": sum(v > 1 for v in keys_ca.values()), "filas_10_repetidas": dup10})
    s10 = {k: sum(v10[k].values()) for k in mesa}
    dif_m = {k: t['cand'] - s10[k] for k, t in terr.items() if t['cand'] != s10[k]}
    chk('P3 campo de candidaturas del 09 = suma del 10 (mesa)', not dif_m, {"mesas_distintas": len(dif_m), "de": len(terr), "suma_10_menos_campo_neta": -sum(dif_m.values()), "mesas_campo_mayor": sum(v > 0 for v in dif_m.values())}, origen=True)
    # ---------- publicado ----------
    pub_s = {}; pub_m = {}; cands = {}; names = {}; tr = {}
    for f in os.listdir(f'data/{eid}/res'):
        r = json.load(open(f'data/{eid}/res/{f}')); cands.update(r['cands']); names.update(r['names']); tr.update(r.get('tr', {}))
        for m, dm in r['muni'].items():
            pub_m[m] = dm
            for k, s in (dm.get('s') or {}).items(): pub_s[k] = s
    idx = json.load(open(f'data/{eid}/index.json')); val = json.load(open(f'data/{eid}/validation.json'))
    geo = geo_keys(carto)
    # ---------- V6 / agregación mesa -> sección ----------
    sec = collections.defaultdict(lambda: [0, 0, 0, 0, collections.defaultdict(int), 0])
    for k, t in terr.items():
        s = sec[k[1] + k[2] + k[3] + k[4]]; s[0] += t['censo']; s[1] += t['blancos']; s[2] += t['nulos']; s[3] += s10[k] if SUMA else t['cand']; s[5] += t['cand']
        for c, n in v10[k].items(): s[4][c] += n
    bad = [k for k, s in sec.items() if k not in pub_s or pub_s[k][:4] != s[:4] or pub_s[k][4] != dict(s[4])]
    chk('Agregación mesa -> sección (data/res = suma de mesas, candidatura a candidatura)', not bad and len(pub_s) == len(sec), {"secciones": len(sec), "publicadas": len(pub_s), "distintas": bad[:20]})
    invent = [k for k, s in pub_s.items() if set(s[4]) - set(sec[k][4])]
    zeros_keep = sum(1 for k, s in sec.items() for c, n in s[4].items() if n == 0)
    chk('V6 ausencias no convertidas en ceros (ninguna candidatura sin fila en el 10 aparece con 0)', not invent, {"secciones_con_candidaturas_inventadas": invent[:10],
        "ceros_reales_conservados (fila en el 10 con 0 votos)": zeros_keep, "secciones_publicadas_sin_mesas": len(set(pub_s) - set(sec))})
    # ---------- V1 votos a candidaturas frente a los originales ----------
    cera_v = collections.defaultdict(lambda: collections.defaultdict(int))   # CERA provincial por candidatura (código deducido si hay recodificación)
    coll = []
    for k in cera_p:
        for c, n in v10[k].items():
            cd = '%06d' % (int(c) - RC) if RC and int(c) >= RC else c
            if RC and c in c03 and cd != c: coll.append((k[1], c, c03[c][0], n))   # el código original coincide con OTRA candidatura del 03
            cera_v[k[1]][cd] += n
    pv = collections.defaultdict(lambda: collections.defaultdict(int))
    for k, s in pub_s.items():
        for c, n in s[4].items(): pv[k[:2]][c] += n
    d08 = []
    for l in L['08']:
        if l[11:13] != '99' and l[13:14] == '9':
            p, c, v = l[11:13], l[14:20], I(l[20:28])
            if pv[p][c] + cera_v[p][c] != v: d08.append({"provincia": p, "cand": c, "08": v, "publicado": pv[p][c], "cera": cera_v[p][c], "diferencia": v - pv[p][c] - cera_v[p][c]})
    chk('V1 08 provincial = publicado (suma de secciones) + CERA provincial, candidatura a candidatura', not d08, d08[:30], origen=True)
    tot10 = sum(n for k in terr for n in v10[k].values()); totpub = sum(sum(s[4].values()) for s in pub_s.values())
    chk('V1 total publicado = suma del 10 sin CERA', tot10 == totpub, {"suma_10_territorial": tot10, "publicado": totpub})
    chk('V1 candidaturas con siglas y denominación originales (sin completar ni normalizar)', all(cands[c] == c03[c][0].strip() and names[c] == c03[c][1].strip() for c in cands))
    # ---------- V2 municipios y provincias ----------
    m05 = {l[11:16]: dict(n=l[18:118].strip(), pob=I(l[128:136]), ine=I(l[141:149]), censo=I(l[149:157]), cere_c=I(l[157:165]), cere_v=I(l[165:173]), av1=I(l[173:181]), av2=I(l[181:189]),
                          blancos=I(l[189:197]), nulos=I(l[197:205]), cand=I(l[205:213])) for l in L['05'] if l[16:18] == '99'}
    m06 = collections.defaultdict(dict)
    for l in L['06']:
        if l[14:16] == '99': m06[l[9:14]][l[16:22]] = I(l[22:30])
    off_bad = [m for m, dm in pub_m.items() if {c: v[0] for c, v in dm.get('off', {}).items()} != m06.get(m, {})]
    chk('V2 votos oficiales por candidatura del municipio = fichero 06', not off_bad, off_bad[:10])
    ms = collections.defaultdict(lambda: [0, 0, 0, 0]); mc = collections.defaultdict(lambda: collections.defaultdict(int))
    for k, s in sec.items():
        for i in range(4): ms[k[:5]][i] += s[i]
        for c, n in s[4].items(): mc[k[:5]][c] += n
    d06 = [{"muni": m, "nombre": m05[m]['n'], "cand": c, "06": v, "mesas": mc[m].get(c, 0)} for m, cv in m06.items() for c, v in cv.items() if mc[m].get(c, 0) != v]
    chk('V2 06 (municipio) = suma de mesas por candidatura', not d06, d06[:20], origen=True)
    d05 = collections.Counter(); ex05 = []
    for m, x in m05.items():
        for i, f in enumerate(['censo', 'blancos', 'nulos', 'cand']):
            ref = sum(m06[m].values()) if (f == 'cand' and SUMA) else x[f]
            if ref != ms[m][i]: d05[f] += 1; len(ex05) < 15 and ex05.append({"muni": m, "nombre": x['n'], "campo": f, "05": ref, "mesas": ms[m][i]})
    chk('V2 05 (municipio) = suma de mesas en votos (blancos, nulos, candidaturas)', not any(d05[f] for f in ('blancos', 'nulos', 'cand')), {"municipios_por_campo": dict(d05), "ejemplos": ex05}, origen=True)
    R['V2 05 frente a mesas en el censo (documentado)'] = {"estado": "OK", "municipios": d05['censo']}
    pubt = {m: dm['t'][:4] for m, dm in pub_m.items()}
    tbad = [m for m, x in m05.items() if m in pubt and pubt[m] != [x['censo'], x['blancos'], x['nulos'], sum(m06[m].values()) if SUMA else x['cand']]]
    chk('V2 total municipal publicado (ficha oficial) = fichero 05' + (' (candidaturas: suma del 06)' if SUMA else ''), not tbad, tbad[:10])
    p07 = {l[11:13]: dict(censo=I(l[85:93]), cere_c=I(l[93:101]), cere_v=I(l[101:109]), blancos=I(l[125:133]), nulos=I(l[133:141]), cand=I(l[141:149])) for l in L['07'] if l[11:13] != '99' and l[13:14] == '9'}
    pt = collections.defaultdict(lambda: [0, 0, 0, 0])
    for k, s in pub_s.items():
        for i in range(4): pt[k[:2]][i] += s[i]
    pc = collections.defaultdict(lambda: [0, 0, 0, 0])
    for k, t in cera_p.items(): x = pc[k[1]]; x[0] += t['censo']; x[1] += t['blancos']; x[2] += t['nulos']; x[3] += sum(v10[k].values()) if SUMA else t['cand']
    res7 = {p: {f: o[f] - pt[p][i] - pc[p][i] for i, f in enumerate(['censo', 'blancos', 'nulos', 'cand'])} for p, o in p07.items()}
    vres = {p: {f: v for f, v in r_.items() if v and f != 'cand' or (f == 'cand' and v)} for p, r_ in res7.items()}
    chk('V2 07 provincial = territorial (publicado) + CERA provincial en votos (blancos, nulos, candidaturas)', not any(r_[f] for r_ in res7.values() for f in ('blancos', 'nulos', 'cand')),
        {p: {f: v for f, v in r_.items() if v and f != 'censo'} for p, r_ in res7.items() if any(r_[f] for f in ('blancos', 'nulos', 'cand'))}, origen=True)
    vt = val.get('totales_provinciales', {}).get('provincias', {})
    chk('V2 totales provinciales registrados en validation.json (territorial, CERA, oficial, residuo) coinciden con esta lectura',
        all(vt[p]['residuo_oficial'] == {'censo': r_['censo'], 'blancos': r_['blancos'], 'nulos': r_['nulos'], 'votos_candidaturas': r_['cand']} for p, r_ in res7.items()))
    R['V2 residuo de censo provincial (07 − territorial − CERA), documentado'] = {"estado": "OK", "provincias_con_residuo": sum(1 for r_ in res7.values() if r_['censo'])}
    # ---------- V3 CERA ----------
    cera_pub = [k for k in list(pub_s) + list(pub_m) + [x[0] for x in idx] if k[2:5] == '999' or k[:2] == '99']
    chk('V3 CERA fuera de secciones, municipios e índice', not cera_pub, cera_pub[:10])
    vc = val['cera_excluido']['por_provincia']
    chk('V3 CERA provincial registrado aparte (validation.json = 09/10 provinciales)', set(vc) == {k[1] for k in cera_p} and all(
        vc[p]['censo_escrutinio'] == pc[p][0] and vc[p]['blancos'] == pc[p][1] and vc[p]['nulos'] == pc[p][2] and dict(vc[p]['votos_por_candidatura']) == {c: n for c, n in cera_v[p].items()} for p in vc),
        {"registros_provinciales": len(cera_p), "registros_autonomicos_y_nacional": len(cera_s), "censo": sum(x[0] for x in pc.values()), "votantes": sum(x[1] + x[2] + x[3] for x in pc.values())})
    sup = collections.defaultdict(lambda: [0, 0, 0, 0])
    for k, t in cera_s.items(): x = sup[(k[0], k[1])]; x[0] += t['censo']; x[1] += t['blancos']; x[2] += t['nulos']; x[3] += sum(v10[k].values())
    ca_of = {}
    for k in cera_p: ca_of[k[1]] = k[0]
    agg = collections.defaultdict(lambda: [0, 0, 0, 0])
    for p, x in pc.items():
        for i in range(4): agg[(ca_of[p], '99')][i] += x[i]; agg[('99', '99')][i] += x[i]
    nodbl = all(sup[k] == agg[k] for k in sup)
    chk('P18/P12 CERA autonómico y nacional = suma de los provinciales (no se suman de nuevo)', nodbl, {"registros_superiores": len(sup), "iguales": sum(sup[k] == agg[k] for k in sup)})
    # ---------- V4 municipios pequeños ----------
    small = [m for m, x in m05.items() if x['pob'] < 250]
    nocart = {x['muni'] for x in val['municipios_sin_cartografia_publicados_sin_mapa']}
    small_ok = [m for m in small if m in pub_m and not pub_m[m].get('small') and pub_m[m].get('s')]
    small_map = [m for m in small_ok if any(k in geo for k in pub_m[m]['s'])]
    chk('V4 municipios de menos de 250 habitantes incluidos con resultados por sección', len(small_ok) == len(small), {"menores_250": len(small), "incluidos": len(small_ok), "con_mapa": len(small_map),
        "sin_mapa_por_cartografia": sorted(set(small_ok) - set(small_map))})
    # ---------- V5 sin polígono ----------
    nopol = sorted(k for k in pub_s if k not in geo)
    inmuni = all(k in pub_m[k[:5]]['s'] for k in nopol)
    chk('V5 resultados sin polígono: conservados en su municipio y en los totales', inmuni and len(nopol) == len(val['resultados_sin_poligono']) and not set(sec) - set(pub_s),
        {"secciones": len(nopol), "censo": sum(pub_s[k][0] for k in nopol), "votantes": sum(sum(pub_s[k][1:4]) for k in nopol), "municipios_sin_ningun_poligono": len(nocart)})
    # ---------- V7 cartografía y comparabilidad ----------
    cartos = [c['id'] for c in json.load(open('data/cartografias.json'))['cartografias'] if c['estado'] == 'disponible']
    miss = [f'{a}__{b}' for i, a in enumerate(cartos) for b in cartos[i+1:] if not os.path.isdir(f'data/comparabilidad/{a}__{b}')]
    ent = {e['id']: e for e in json.load(open('data/elections.json'))['elections']}[eid]
    chk('V7 la convocatoria usa su cartografía y existen las tablas con todas las demás', ent.get('cartografia') == carto and carto in cartos and not miss, {"cartografia": ent.get('cartografia'), "tablas_que_faltan": miss})
    # ---------- pruebas específicas ----------
    if eid == 'generales-2011':
        dc = [(m, pub_m[m]['dc']) for m in pub_m if pub_m[m].get('dc')]
        tipos = collections.Counter(x['tipo'] for _, x in dc); dabs = sum(abs(x['censo_mesas'] - x['censo_oficial']) for _, x in dc); dnet = sum(x['censo_mesas'] - x['censo_oficial'] for _, x in dc)
        chk('P4 05 = suma del 06 = suma del 10 (municipio)', all(m05[m]['cand'] == sum(m06[m].values()) == sum(mc[m].values()) for m in m05))
        chk('P6 doble censo: 279 municipios, diferencia absoluta 574, neta +202; A 41, B 37, C 201', len(dc) == 279 and dabs == 574 and dnet == 202 and tipos == {'A': 41, 'B': 37, 'C': 201}, {"n": len(dc), "abs": dabs, "neta": dnet, "tipos": dict(tipos)})
        if AUD:
            a = {r['municipio']: r['tipo'] for r in csv.DictReader(open(f'{AUD}/2011/discrepancias_05_vs_mesas_2011_clasificadas.csv', encoding='utf-8'), delimiter=';')}
            chk('P6 tipo A/B/C igual que la tabla de la auditoría, municipio a municipio', a == {m: x['tipo'] for m, x in dc})
        chk('P7/P8 CERA: 72 registros (52 provinciales + 20 superiores); censo 1.482.786 y 73.361 votantes', len(cera_p) == 52 and len(cera_s) == 20 and sum(x[0] for x in pc.values()) == 1482786 and sum(x[1] + x[2] + x[3] for x in pc.values()) == 73361)
        chk('P9 32 secciones sin polígono (censo 27.796, votantes 19.744); 36 polígonos sin resultados', len(nopol) == 32 and sum(pub_s[k][0] for k in nopol) == 27796 and sum(sum(pub_s[k][1:4]) for k in nopol) == 19744 and len(val['poligonos_sin_resultados_en_municipios_con_mesas']) == 36)
        # P10/P15 actas idénticas: grupos por provincia con el mismo vector completo del 10
        gr = collections.defaultdict(list)
        for k in terr: gr[(k[1], tuple(sorted(v10[k].items())))].append(k)
        grs = [g for g in gr.values() if len(g) > 1]; big = [g for g in grs if all(s10[k] >= 100 for k in g)]
        mk = {k: 1 for g in big for k in g}
        marked = {(r['mesa'].split('-')[0], r['mesa'].split('-')[1], r['mesa'].split('-')[2], r['mesa'].split('-')[3], r['mesa'].split('-')[4]) for r in csv.DictReader(open(f'data/{eid}/marcas_mesa.csv', encoding='utf-8'), delimiter=';')}
        # La auditoría cuenta 30 grupos comparando los vectores sin las filas a 0 y sin separar provincias; con la regla de la especificación
        # (misma provincia, vector completo) salen 24. Los 19 grupos marcados (>= 100 votos) son los mismos con los dos métodos.
        ga = collections.defaultdict(list)
        for k in terr: ga[tuple(sorted((c, n) for c, n in v10[k].items() if n))].append(k)
        gas = [g for g in ga.values() if len(g) > 1]; bigA = {k for g in gas if all(s10[k] >= 100 for k in g) for k in g}
        chk('P10 actas idénticas: 19 grupos con >= 100 votos (38 mesas, 29 secciones), los mismos que en la auditoría; 30 grupos en total con el método de la auditoría',
            len(big) == 19 and len(mk) == 38 and len({k[1] + k[2] + k[3] + k[4] for k in mk}) == 29 and set(mk) == bigA and len(gas) == 30,
            {"grupos_misma_provincia_vector_completo": len(grs), "grupos_metodo_auditoria": len(gas), "marcados": len(big), "mesas": len(mk)})
        chk('P15 marcas publicadas = las 38 mesas (ninguna excluida: sus votos están en las secciones)', marked == {(k[1], k[2], k[3], k[4], k[6]) for k in mk} and all(k[1] + k[2] + k[3] + k[4] in pub_s for k in mk))
        secav = sum(1 for dm in pub_m.values() for k, a in (dm.get('av') or {}).items() if 'G11-ACTAS' in a)
        chk('P15 aviso G11-ACTAS en 29 secciones', secav == 29, secav)
        # P16 participación doble
        diffs = []
        for m, x in dc:
            t = pub_m[m]['t']; vot = t[1] + t[2] + t[3]; diffs.append((abs(vot / x['censo_mesas'] - vot / x['censo_oficial']) * 100, pub_m[m]['n']))
        diffs.sort(reverse=True)
        chk('P16 participación de análisis y oficial: distintas solo en los 279; 272 con menos de 0,1 puntos; máximo Sotorribas 7,8', sum(x < 0.1 for x, _ in diffs) == 272 and diffs[0][1] == 'Sotorribas' and round(diffs[0][0], 1) == 7.8, {"max": [round(diffs[0][0], 2), diffs[0][1]], "menos_0_1": sum(x < 0.1 for x, _ in diffs)})
        rc = {p: r_['censo'] for p, r_ in res7.items() if r_['censo']}
        sc = collections.defaultdict(int)
        for m, x in dc: sc[m[:2]] += x['censo_oficial'] - x['censo_mesas']
        chk('P17 residuo oficial: 0 en votos; en censo, 28 provincias = suma de (censo_oficial − censo_mesas) de sus municipios', len(rc) == 28 and all(sc[p] == v for p, v in rc.items()) and not any(r_[f] for r_ in res7.values() for f in ('blancos', 'nulos', 'cand')))
    if eid == 'generales-2015':
        chk('P3 cifras esperadas: 26.353 de 57.511 mesas; neta +43.292; 118 con el campo mayor que la suma', len(dif_m) == 26353 and len(terr) == 57511 and -sum(dif_m.values()) == 43292 and sum(v > 0 for v in dif_m.values()) == 118)
        dif05 = [m for m in m05 if m05[m]['cand'] != sum(m06[m].values())]
        chk('P4 campo del 05 distinto de la suma del 06 en 2.237 municipios (se conserva, no se usa)', len(dif05) == 2237 and val['municipios_campo05_distinto_suma06']['n'] == 2237, len(dif05))
        chk('P5 06 = suma del 10, y blancos, nulos y censo del 05 = suma del 09 (todos los municipios)', not d06 and not any(d05[f] for f in ('censo', 'blancos', 'nulos')))
        okp = [p for p, o in p07.items() if o['blancos'] + o['cand'] == pt[p][1] + pt[p][3] + pc[p][1] + pc[p][3] and o['blancos'] + o['nulos'] + o['cand'] == sum(pt[p][1:4]) + sum(pc[p][1:4])]
        chk('P6 válidos y votantes calculados = 07 en 50 de 52 provincias (excepciones: Cáceres 10 y Jaén 23)', len(okp) == 50 and set(p07) - set(okp) == {'10', '23'}, sorted(set(p07) - set(okp)))
        chk('P7 07 candidaturas = territorial + CERA en 51/52 (Cáceres +1)', [(p, r_['cand']) for p, r_ in res7.items() if r_['cand']] == [('10', 1)])
        chk('P8 blancos y nulos: todas salvo Jaén blancos (1) y Cáceres nulos (6)', sorted((p, f, abs(r_[f])) for p, r_ in res7.items() for f in ('blancos', 'nulos') if r_[f]) == [('10', 'nulos', 6), ('23', 'blancos', 1)])
        chk('P9 08 = 06 + CERA recodificado salvo 2 pares de Cáceres (06 + CERA − 08: +1 y −2)', len(d08) == 2 and all(x['provincia'] == '10' for x in d08) and sorted(-x['diferencia'] for x in d08) == [-2, 1], d08)
        cl = sorted((p, c) for p, c, s, n in coll)
        chk('P10 colisiones: exactamente Cuenca 901033 y La Rioja 901070; ningún voto CERA asignado a CILUS ni a CRA', cl == [('16', '901033'), ('26', '901070')] and all(c not in cera_v[p] for p, c in cl), [(p, c, s, n) for p, c, s, n in coll])
        v09 = sum(t['blancos'] + t['nulos'] + t['cand'] for t in cera_p.values())   # votantes CERA con el campo del 09 (con la suma del 10: 1 voto menos en Jaén, Lugo y La Rioja)
        chk('P11 CERA: 52 + 19 + 1; censo provincial 1.880.064; 88.900 votantes (fichero 09)', len(cera_p) == 52 and len(cera_s) == 20 and sum(x[0] for x in pc.values()) == 1880064 and v09 == 88900,
            {"votantes_09": v09, "votantes_con_suma_10": sum(x[1] + x[2] + x[3] for x in pc.values())})
        mm_ = collections.Counter(r['criterio'] for r in csv.DictReader(open(f'data/{eid}/marcas_mesa.csv', encoding='utf-8'), delimiter=';'))
        chk('P13 marcas de calidad I1/I2/I3/I4 = 1/2/1/8 (ninguna mesa excluida)', mm_ == {'I1': 1, 'I2': 2, 'I3': 1, 'I4': 8}, dict(mm_))
        if AUD:
            a = {(r['provincia'], r['municipio'], r['distrito'], r['seccion'], r['mesa']): r['criterio'][:2] for r in csv.DictReader(open(f'{AUD}/2015/marcas_calidad_mesas_2015.csv', encoding='utf-8'), delimiter=';')}
            b = {tuple(r['mesa'].split('-')): r['criterio'] for r in csv.DictReader(open(f'data/{eid}/marcas_mesa.csv', encoding='utf-8'), delimiter=';')}
            chk('P13 mismas 12 mesas y criterios que la tabla de la auditoría', a == b)
        ts = sum('S' in v for v in tr.values()); tn = sum('N' in v for v in tr.values())
        allS = sum(1 for c, (s, n) in c03.items() if len(s.strip()) == 11); allN = sum(1 for c, (s, n) in c03.items() if len(n.strip()) == 50)
        chk('P14 posible truncación: 99 siglas / 54 denominaciones en el fichero 03', allS == 99 and allN == 54 and val['posible_truncacion'] == {"siglas": 99, "denominacion": 54, "regla": {"siglas": 11, "nombre": 50}}, {"03": [allS, allN], "con_votos_publicadas": [ts, tn]})
        chk('P15 15 secciones sin polígono; 27 polígonos sin resultados', len(nopol) == 15 and len(val['poligonos_sin_resultados_en_municipios_con_mesas']) == 27)
        dl = {k for dm in pub_m.values() for k, a in (dm.get('av') or {}).items() if 'G15-DELIM' in a}
        rn = {k for dm in pub_m.values() for k, a in (dm.get('av') or {}).items() if 'G15-RENUM' in a}
        t1115 = {}
        for f in [x for x in os.listdir('data/comparabilidad/2011__2015') if x != 'resumen.json']:
            for k, (o, iou, lvl, *_) in json.load(open(f'data/comparabilidad/2011__2015/{f}')).items():
                if o and lvl != 'N': t1115[o] = lvl   # misma regla que js/evolucion.js (matchIndex) visto desde 2015
        cat = collections.Counter(t1115.get(k, 'N') for k in dl)
        chk('P16 delimitación incierta: 606 secciones; frente a 2011: 372 comparables con aviso, 45 con cautela, 189 no comparables', len(dl) == 606 and cat == {'C': 372, 'P': 45, 'N': 189}, dict(cat))
        chk('P22 código renumerado: 12 secciones; ninguna con los dos indicadores', len(rn) == 12 and not dl & rn)
        pct_bad = [k for k, s in pub_s.items() if s[3] + s[1] > 0 and abs(sum(s[4].values()) + s[1] - (s[3] + s[1])) > 0]
        chk('P18 en cada sección, candidaturas + blancos = válidos (los porcentajes suman 100 %)', not pct_bad, pct_bad[:5])
        chk('P23 CERE (censo y votantes) = 0 en 09, 05 y 07; no se suman', all(t['cere_c'] == 0 == t['cere_v'] for t in mesa.values()) and all(x['cere_c'] == 0 == x['cere_v'] for x in m05.values()) and all(x['cere_c'] == 0 == x['cere_v'] for x in p07.values()))
        chk('P24 el pipeline no lee los avances de participación', not any(f in cfg['fields'][k] for k in cfg['fields'] for f in ('av1', 'av2')))
        ent15 = ent
        chk('Votantes rotulados como calculados (elections.json) y avisos de convocatoria', ent15.get('votantes_calculados') is True and ent15.get('avisos') == ['G15-SUMA', 'G15-CERA'])
    if eid in ('generales-2011', 'generales-2015') and AUD:
        chk('P13/P20 integridad: SHA-256 de los .DAT = inventario de la auditoría', all(hashlib.sha256(open(os.path.join(G, d, x['fichero']), 'rb').read()).hexdigest() == x['sha256']
            for x in json.load(open(f'{AUD}/{carto}/estructura_{carto}.json'))['inventario'] if x['fichero'].endswith('.DAT')))
    bl = json.load(open(f'data/{eid}/build_log.json'))['entradas_sha256']
    chk('Integridad: SHA-256 de los .DAT = los registrados al generar los datos', all(hashlib.sha256(open(os.path.join(G, d, f), 'rb').read()).hexdigest() == h for f, h in bl.items() if f.endswith('.DAT')))
    report[eid] = R

# ---------- V8 las convocatorias anteriores no cambian ----------
prev = ['municipales-2007', 'municipales-2011', 'municipales-2015', 'municipales-2019', 'municipales-2023', 'generales-2019-04', 'generales-2019-11', 'generales-2023', 'geo/2007', 'geo/2011', 'geo/2015', 'geo/2019', 'geo/2023']
ch = subprocess.run(['git', 'status', '--porcelain', '--'] + [f'data/{p}' for p in prev], capture_output=True, text=True).stdout.strip()
old_cmp = subprocess.run(['git', 'status', '--porcelain', '--', 'data/comparabilidad'], capture_output=True, text=True).stdout.split('\n')
mod_cmp = [l for l in old_cmp if l and not l.startswith('??')]
els_now = {e['id']: e for e in json.load(open('data/elections.json'))['elections']}
els_old = {e['id']: e for e in json.loads(subprocess.run(['git', 'show', 'HEAD:data/elections.json'], capture_output=True, text=True).stdout)['elections']}
R = collections.OrderedDict()
R['V8 datos de las municipales, de las generales de 2019 y 2023 y sus geometrías sin cambios (git)'] = {"estado": "OK" if not ch else "FALLO", "detalle": ch[:500]}
R['V8 tablas de comparabilidad anteriores sin cambios (solo se añaden)'] = {"estado": "OK" if not mod_cmp else "FALLO", "detalle": mod_cmp[:10]}
R['V8 entradas anteriores de elections.json idénticas'] = {"estado": "OK" if all(els_now[k] == v for k, v in els_old.items()) else "FALLO"}
for k, v in R.items():
    if v['estado'] == 'FALLO': fail.append(f'anteriores: {k}')
report['anteriores'] = R
out = {"resultado": "OK" if not fail else "FALLOS", "fallos": fail, "discrepancias_de_origen_documentadas": origin, "convocatorias": report}
if OUT: json.dump(out, open(OUT, 'w'), ensure_ascii=False, indent=1)
for eid, R in report.items():
    print(eid); [print(f"  {v['estado']:<22} {k}") for k, v in R.items()]
print('OK validación de generales 2008-2016' if not fail else 'FALLOS: ' + '; '.join(fail))
