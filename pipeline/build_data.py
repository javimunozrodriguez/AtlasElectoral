#!/usr/bin/env python3
"""Genera data/ a partir de los ficheros oficiales (DAT de Infoelectoral + shapefile INE).
Uso: python3 pipeline/build_data.py --dat <dir DAT> --shp <dir shapefile> --config config/municipales_2023.json --out data
Solo requiere numpy. No inventa ni estima datos: lo que no casa se registra en validation.json."""
import argparse, json, glob, os, struct, collections
import numpy as np

def read_fixed(path, enc, fields):
    return [{k: l[a-1:b] for k, (a, b) in fields.items()} for l in open(path, 'rb').read().decode(enc).splitlines()]

def read_dbf(path, enc='utf-8'):  # 2015 y anteriores: el .dbf del INE viene en latin-1 (sin .cpg); se indica en config shapefile.encoding
    f = open(path, 'rb').read(); n, hl, rl = struct.unpack('<IHH', f[4:12]); fl = []; p = 32
    while f[p] != 0x0D: fl.append((f[p:p+11].split(b'\0')[0].decode(), f[p+16])); p += 32
    rows = []
    for i in range(n):
        rec = f[hl+i*rl+1: hl+(i+1)*rl]; q = 0; r = {}
        for nm, ln in fl: r[nm] = rec[q:q+ln].decode(enc, 'replace').strip(); q += ln
        rows.append(r)
    return rows

def read_shp(path):
    s = open(path, 'rb').read(); pos = 100; out = []
    while pos < len(s):
        _, cl = struct.unpack('>2i', s[pos:pos+8]); b = s[pos+8:pos+8+cl*2]; pos += 8 + cl*2
        npart, npts = struct.unpack('<2i', b[36:44])
        parts = list(struct.unpack('<%di' % npart, b[44:44+4*npart])) + [npts]
        pts = np.frombuffer(b, '<f8', npts*2, 44+4*npart).reshape(-1, 2)
        out.append([pts[parts[i]:parts[i+1]] for i in range(npart)])
    return out

def utm30_to_wgs84(xy):  # ETRS89 / UTM 30N -> lon, lat (GRS80). Serie de Krüger de 6.º orden (Karney 2011):
    # error < 1 mm incluso a 1.500 km del meridiano central, necesario para Canarias, que el INE entrega en zona 30 ampliada.
    # (La serie de Snyder usada hasta v8 desplazaba Canarias entre 7 y 20 m; en la península el cambio es < 0,3 m.)
    a = 6378137.0; f = 1/298.257222101; n = f/(2-f); k0 = 0.9996
    A = a/(1+n)*(1+n**2/4+n**4/64+n**6/256)
    b = [n/2-2*n**2/3+37*n**3/96-n**4/360-81*n**5/512, n**2/48+n**3/15-437*n**4/1440+46*n**5/105,
         17*n**3/480-37*n**4/840-209*n**5/4480, 4397*n**4/161280-11*n**5/504, 4583*n**5/161280]
    xi = xy[:, 1]/(k0*A); eta = (xy[:, 0]-500000.0)/(k0*A); xp = xi.copy(); ep = eta.copy()
    for j, bj in enumerate(b, 1): xp -= bj*np.sin(2*j*xi)*np.cosh(2*j*eta); ep -= bj*np.cos(2*j*xi)*np.sinh(2*j*eta)
    chi = np.arcsin(np.sin(xp)/np.cosh(ep)); lam = np.arctan2(np.sinh(ep), np.cos(xp))
    e = np.sqrt(f*(2-f)); tau = np.tan(chi); t = tau.copy()
    for _ in range(6):   # latitud conforme -> geodésica (Newton)
        s = np.sinh(e*np.arctanh(e*t/np.sqrt(1+t**2))); tp = t*np.sqrt(1+s**2)-s*np.sqrt(1+t**2)
        t += (tau-tp)/np.sqrt(1+tp**2)*(1+(1-e**2)*t**2)/((1-e**2)*np.sqrt(1+t**2))
    return np.degrees(lam)-3.0, np.degrees(np.arctan(t))

def dp(pts, tol):  # Douglas-Peucker iterativo sobre anillo cerrado
    n = len(pts)
    if n <= 5: return pts
    keep = np.zeros(n, bool); keep[0] = keep[-1] = True
    far = int(np.argmax(np.hypot(*(pts-pts[0]).T))); keep[far] = True
    stack = [(0, far), (far, n-1)]
    while stack:
        i, j = stack.pop()
        if j <= i+1: continue
        a, b = pts[i], pts[j]; seg = pts[i+1:j]; d = b-a; L = np.hypot(*d)
        dist = np.hypot(*(seg-a).T) if L == 0 else np.abs(d[0]*(seg[:, 1]-a[1])-d[1]*(seg[:, 0]-a[0]))/L
        k = int(np.argmax(dist))
        if dist[k] > tol: m = i+1+k; keep[m] = True; stack += [(i, m), (m, j)]
    return pts[keep]

def geom(rings, tol):
    polys = []
    for r in rings:
        s = dp(r, tol)
        if len(s) < 4: continue
        area = 0.5*np.sum(s[:-1, 0]*s[1:, 1]-s[1:, 0]*s[:-1, 1])
        lon, lat = utm30_to_wgs84(s); c = np.round(np.column_stack([lon, lat]), 5).tolist()
        if area < 0: polys.append([c])      # horario = exterior (convención shapefile)
        elif polys: polys[-1].append(c)      # antihorario = hueco
    return {"type": "MultiPolygon", "coordinates": polys}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--dat', required=True); ap.add_argument('--shp', required=True)
    ap.add_argument('--config', required=True); ap.add_argument('--out', default='data'); ap.add_argument('--tol', type=float, default=4.0)
    ap.add_argument('--sin-geo-convocatoria', action='store_true', help='no escribir data/<id>/geo: la geometría se lee de data/geo/<cartografia> (pipeline/build_geo.py)')
    a = ap.parse_args(); cfg = json.load(open(a.config)); eid = cfg['id']
    fpath = lambda k: os.path.join(a.dat, cfg['files'][k] + cfg['suffix'] + '.DAT')
    R = {k: read_fixed(fpath(k), cfg['encoding'][k], cfg['fields'][k]) for k in cfg['files']}
    I = lambda s: int(s) if s.strip() else 0
    sh = cfg['shapefile']; TD = cfg['totalDistrict']
    if sh.get('format') == 'gpkg':   # 2007: cartografía depurada entregada como GeoPackage (ya en ETRS89 / UTM 30N)
        import gpkg
        src = glob.glob(os.path.join(a.shp, '**', sh['name'] + '.gpkg'), recursive=True)[0]
        attrs, shapes, srs, _ = gpkg.read_gpkg(src, sh['layer'])
        if srs != 25830: raise SystemExit(f'{src}: la capa {sh["layer"]} no está en EPSG:25830 (ETRS89 / UTM 30N). Detente y revisa la proyección.')
        inputs = [src]; prj = f'EPSG:{srs} (GeoPackage, capa {sh["layer"]})'
        # El GeoPackage no trae nombres: municipio = nombre oficial de esta convocatoria (ficheros 05 y 11);
        # si no figura en ellos, el de la cartografía de referencia indicada en la configuración. Provincia: de esa referencia.
        nm = {r['pro']+r['mun']: r['nombre'].strip() for r in R.get('small', [])}
        nm.update({r['pro']+r['mun']: r['nombre'].strip() for r in R['muni'] if r['dis'] == TD})
        if sh.get('nombres_referencia'):   # 2016: el GeoPackage ya trae NMUN/CPRO/NPRO y no necesita referencia
            ref = json.load(open(sh['nombres_referencia'])); refn = {x[0]: x[1] for x in ref}; prov = {x[0][:2]: x[2] for x in ref}
            for at in attrs:
                m = at[sh['muni']]; at['_nmun'] = nm.get(m) or refn.get(m, m); at['_cpro'] = m[:2]; at['_npro'] = prov.get(m[:2], m[:2])
    else:
        base = glob.glob(os.path.join(a.shp, '**', sh['name'] + '.shp'), recursive=True)[0][:-4]
        attrs = read_dbf(base+'.dbf', sh.get('encoding', 'utf-8')); shapes = read_shp(base+'.shp')
        inputs = [base + x for x in ('.shp', '.dbf', '.prj')]; prj = open(base+'.prj').read().strip()
    # Municipios con alerta de alineación territorial (solo 2007): se conservan y se marcan; no se corrige nada
    alert = sorted({at[sh['muni']] for at in attrs if sh.get('alerta') and int(at.get(sh['alerta']) or 0)})
    cands = {c['cod']: c['siglas'].strip() for c in R['cands']}; names = {c['cod']: c['nombre'].strip() for c in R['cands']}
    # cabecera nacional (código de otra candidatura del fichero 03 de la MISMA convocatoria): solo información auxiliar, nunca equivalencia entre años
    nac = {c['cod']: c['nac'] for c in R['cands'] if c.get('nac', '').strip() and c['nac'] != c['cod'] and c['nac'] in cands}
    # mesas -> secciones: suma de votos originales
    secs = {}; mesa_keys = set(); dup = 0; mesa_inc = []
    #  · votos_candidaturas = "suma": los votos a candidaturas de mesa, sección y municipio son la SUMA del 10 / 06 (2015: el campo del 09/05
    #    no coincide con esa suma en casi la mitad de las mesas). El campo original se conserva aparte (trazabilidad), nunca se sobrescribe.
    #  · doble_censo: censo_oficial (05) y censo_mesas (suma del 09) se guardan los dos; tipo A/B/C de la discrepancia (2011).
    #  · marcas_mesa: advertencias de calidad por mesa (I1-I4) con criterios objetivos. No excluyen ni corrigen nada.
    SUMA = cfg.get('votos_candidaturas') == 'suma'; dobc = cfg.get('doble_censo'); MM = cfg.get('marcas_mesa')
    campo09 = collections.defaultdict(int); ajuste_mesas = collections.defaultdict(int); mesas_info = []; mesas_ajuste = collections.defaultdict(int)
    mc = collections.defaultdict(lambda: collections.defaultdict(int))
    # Voto exterior C.E.R.A. (solo en elecciones que lo tienen, p. ej. Congreso): municipio 999 en 09/10 (provincia 99 en los totales
    # autonómicos y nacional). No es un territorio: se EXCLUYE de secciones, municipios y mapas, y se registra en validation.json.
    cera = cfg.get('cera'); CM = cera['municipio'] if cera else None
    is_cera = lambda r: bool(cera) and (r['mun'] == CM or r['pro'] == '99')
    cera_x = collections.defaultdict(lambda: {"mesas": 0, "censo_escrutinio": 0, "blancos": 0, "nulos": 0, "votos_candidaturas": 0, "votos_por_candidatura": collections.defaultdict(int)})
    # Opciones metodológicas por convocatoria (v19). Solo actúan si la configuración las declara: sin ellas, el resultado es el de siempre.
    #  · cera.solo_provinciales: los registros CERA autonómicos y nacional (provincia 99) agregan los mismos votos que los provinciales;
    #    se cuentan aparte y NUNCA se suman a la partida CERA (evita el doble cómputo).
    #  · cera.recodificar: en el fichero 10 el CERA provincial usa «código + N» (2015: 900000). Se guarda el código original y el deducido.
    solo_prov = bool(cera and cera.get('solo_provinciales')); RC = int(cera.get('recodificar', 0)) if cera else 0
    cera_sup = collections.Counter(); cera_orig = {}
    for r in R['mesa_c']:
        if is_cera(r):
            if solo_prov and r['pro'] == '99': cera_sup['filas_10'] += 1; continue
            c = r['cod']
            if RC and int(c) >= RC: d = '%06d' % (int(c) - RC); cera_orig[c] = d; c = d
            cera_x[r['pro']]["votos_por_candidatura"][c] += I(r['votos']); continue
        mc[(r['pro'], r['mun'], r['dis'], r['sec'], r['mesa'])][r['cod']] += I(r['votos'])
    R['mesa_cera'] = [r for r in R['mesa'] if is_cera(r)]; R['mesa'] = [r for r in R['mesa'] if not is_cera(r)]
    for r in R['mesa_cera']:
        if solo_prov and r['pro'] == '99': cera_sup['registros_09'] += 1; continue
        x = cera_x[r['pro']]; x["mesas"] += 1; x["censo_escrutinio"] += I(r['censo_esc']); x["blancos"] += I(r['blancos']); x["nulos"] += I(r['nulos']); x["votos_candidaturas"] += I(r['cand'])
    if cera: R['muni'] = [r for r in R['muni'] if not is_cera(r)]; R['muni_c'] = [r for r in R['muni_c'] if not is_cera(r)]
    for r in R['mesa']:
        mk = (r['pro'], r['mun'], r['dis'], r['sec'], r['mesa'])
        if mk in mesa_keys: dup += 1
        mesa_keys.add(mk); key = r['pro']+r['mun']+r['dis']+r['sec']
        s = secs.setdefault(key, [0, 0, 0, 0, collections.defaultdict(int)])
        v = mc.get(mk, {}); sv = sum(v.values())
        s[0] += I(r['censo_esc']); s[1] += I(r['blancos']); s[2] += I(r['nulos']); s[3] += sv if SUMA else I(r['cand'])
        if SUMA: campo09[key] += I(r['cand'])
        if dobc: ajuste_mesas[key[:5]] += I(r['censo_esc']) - I(r['censo_ine']); mesas_ajuste[key[:5]] += I(r['censo_esc']) != I(r['censo_ine'])
        if sv != I(r['cand']): mesa_inc.append({"mesa": '-'.join(mk), "cand09": I(r['cand']), "suma10": sv})
        if MM: mesas_info.append((mk, key, I(r['censo_esc']), I(r['blancos']), I(r['nulos']), sv, tuple(sorted(v.items()))))
        for c, n in v.items(): s[4][c] += n
    muni = {}
    for r in R['muni']:
        if r['dis'] == TD:
            muni[r['pro']+r['mun']] = dict(n=r['nombre'].strip(), pob=I(r['pob']), t=[I(r['censo_esc']), I(r['blancos']), I(r['nulos']), I(r['cand']), I(r['esc'])])
            if dobc: muni[r['pro']+r['mun']]['_ine05'] = I(r['censo_ine'])
    for r in R['muni_c']:
        if r['dis'] == TD and r['pro']+r['mun'] in muni:
            muni[r['pro']+r['mun']].setdefault('off', {})[r['cod']] = [I(r['votos']), I(r['conc'])]
    campo05 = {}
    if SUMA:   # votos a candidaturas del municipio = suma del 06; el campo del 05 se guarda en «c05» solo si difiere
        for m, d in muni.items():
            s06 = sum(v for v, _ in d.get('off', {}).values()); campo05[m] = d['t'][3]
            if s06 != d['t'][3]: d['c05'] = d['t'][3]
            d['t'][3] = s06
    for m, txt in cfg.get('notas_municipio', {}).items():   # notas documentadas en la especificación de la convocatoria (no cambian ningún dato)
        if m in muni: muni[m]['nota'] = txt
    small = {r['pro']+r['mun']: dict(n=r['nombre'].strip(), pob=I(r['pob']), t=[I(r['censo_esc']), I(r['blancos']), I(r['nulos']), I(r['cand']), 0], small=1) for r in R.get('small', [])}   # fichero 11: solo en municipales
    A = {at[sh['key']]: (at, g) for at, g in zip(attrs, shapes)}
    cart_muni = {at[sh['muni']]: (at[sh['muniName']], at[sh['pro']], at[sh['proName']]) for at, _ in A.values()}
    # Municipios con resultados pero sin ningún polígono en la cartografía (p. ej. segregados después de la fecha de la cartografía):
    # se publican SIN MAPA (estado 3 en index.json; los < 250 hab. ya eran «sin mapa», estado 1). Criterio aprobado por el usuario.
    provn = {pro: npro for _, pro, npro in cart_muni.values()}
    nocart = {m: (d['n'], m[:2], provn.get(m[:2], m[:2])) for m, d in {**small, **muni}.items() if m not in cart_muni}
    res_keys, cart_keys = set(secs), set(A)
    bymuni = collections.defaultdict(lambda: [0, 0, 0, 0])
    for k, s in secs.items():
        for i in range(4): bymuni[k[:5]][i] += s[i]
    diffs = []
    for m, d in muni.items():
        sm = bymuni.get(m, [0]*4)
        if sm != d['t'][:4]: d['diff'] = 1; diffs.append({"muni": m, "nombre": d['n'], "oficial": d['t'][:4], "suma_secciones": sm})
    # ---- Indicadores por convocatoria (v19, solo si la configuración los declara). Nada se excluye, corrige ni reparte: son avisos.
    av = collections.defaultdict(lambda: collections.defaultdict(list))   # av[seccion][codigo] = [detalles]
    marcas = []
    if MM:   # marcas de calidad por mesa (criterios objetivos de la auditoría)
        crit = MM.get('criterios', []); minv = MM.get('min_votos_identicas', 100)
        grupos = collections.defaultdict(list)
        for mk, key, censo, bl, nu, sv, vec in mesas_info:
            if 'I4' in crit and sv >= minv: grupos[(mk[0], vec)].append(mk)
        ident = {mk: g for g in grupos.values() if len(g) > 1 for mk in g}
        for mk, key, censo, bl, nu, sv, vec in mesas_info:
            vot = bl + nu + sv; c = None
            if 'I2' in crit and censo == 0: c = 'I2'
            elif 'I3' in crit and censo > 0 and vot == 0: c = 'I3'
            elif 'I1' in crit and vot > censo: c = 'I1'
            elif mk in ident: c = 'I4'
            if c:
                mesa = '-'.join(mk[2:]); g = ['-'.join(x[1:]) for x in ident.get(mk, [])]
                marcas.append({"mesa": '-'.join(mk), "criterio": c, "censo_escrutinio": censo, "blancos": bl, "nulos": nu, "votos_candidaturas_suma_10": sv,
                               "votantes": vot, "grupo_actas_identicas": '|'.join(g) if c == 'I4' else ''})
                av[key][MM['codigo']].append(MM.get('etiquetas', {}).get(c, c) + ' · mesa ' + mesa + (' (idéntica a ' + ', '.join(x for x in g if x != '-'.join(mk[1:])) + ')' if c == 'I4' else ''))
    for ind in cfg.get('indicadores_seccion', []):   # indicadores calculados por geometría en la auditoría (tabla de apoyo versionada)
        import csv
        for row in csv.DictReader(open(ind['csv'], encoding='utf-8'), delimiter=';'):
            if all(row.get(k) == v for k, v in ind.get('filtro', {}).items()):
                av[row[ind['columna']]][ind['codigo']].append(' · '.join(f"{k}: {row[k]}" for k in ind.get('detalle', []) if row.get(k)))
    if cfg.get('aviso_secciones_sin_votos'):   # sección con censo y 0 votos en el fichero de mesas cuando el total oficial del municipio sí tiene votos:
        for k, x in secs.items():                # probable resultado de mesa no grabado. Se muestra tal cual (no se corrige ni se excluye) con aviso.
            d = muni.get(k[:5])
            if d and x[0] > 0 and x[1] + x[2] + x[3] == 0 and d['t'][1] + d['t'][2] + d['t'][3] > 0:
                av[k]['G-SECC-SIN-VOTOS'].append(f"votantes del total oficial del municipio (05): {d['t'][1] + d['t'][2] + d['t'][3]}")
    dc_list = []
    if dobc:   # dos censos: el oficial (05) y la suma de mesas; tipo descriptivo de la discrepancia (no dice cuál es el correcto)
        for m, d in muni.items():
            cm = bymuni.get(m, [0])[0]
            if cm != d['t'][0]:
                a05 = d['t'][0] - d['_ine05']; am = ajuste_mesas.get(m, 0); nm = mesas_ajuste.get(m, 0)   # nm: mesas con censo de escrutinio ≠ censo INE
                tipo = 'A' if a05 == 0 and nm else 'C' if a05 != 0 and not nm else 'B'   # mismo criterio que la auditoría de 2011
                d['dc'] = {"tipo": tipo, "censo_oficial": d['t'][0], "censo_mesas": cm}
                dc_list.append({"muni": m, "nombre": d['n'], **d['dc'], "ajuste_05": a05, "ajuste_mesas": am, "mesas_con_ajuste": nm})
    for d in muni.values(): d.pop('_ine05', None)
    trunc = {}
    if cfg.get('posible_truncacion'):   # siglas o denominación que alcanzan el límite práctico del fichero: «posible truncación» (no se completa)
        L = cfg['posible_truncacion']
        for c in R['cands']:
            f = ('S' if len(c['siglas'].rstrip()) == L['siglas'] else '') + ('N' if len(c['nombre'].rstrip()) == L['nombre'] else '')
            if f: trunc[c['cod']] = f
    geo_conv = not a.sin_geo_convocatoria   # geometría por convocatoria (formato histórico); la compartida está en data/geo/<cartografia>
    if geo_conv: os.makedirs(os.path.join(a.out, eid, 'geo'), exist_ok=True)
    os.makedirs(os.path.join(a.out, eid, 'res'), exist_ok=True)
    byp = collections.defaultdict(dict)
    for k, s in secs.items(): byp[k[:2]].setdefault(k[:5], {})[k] = [s[0], s[1], s[2], s[3], dict(s[4])]
    index = []; unmatched_poly = []; missing = []
    for m, (nm, pro, npro) in sorted({**cart_muni, **nocart}.items()):
        st = (3 if m in nocart else 2) if m in muni else 1 if m in small else 0
        if st == 0: missing.append({"muni": m, "nombre": nm, "provincia": npro})
        index.append([m, nm, npro, st])
    for p in sorted({m[:2] for m in {**cart_muni, **nocart}}):
        feats = []; res = {"cands": {}, "names": {}, "muni": {}}
        for m in [m for m in {**cart_muni, **nocart} if m[:2] == p]:
            if m in alert: (muni.get(m) or small.get(m) or {})['al'] = 1
            if m in muni:
                d = muni[m]; d['s'] = byp[p].get(m, {}); res['muni'][m] = d
                avm = {k: dict(v) for k, v in av.items() if k.startswith(m) and k in d['s']}
                if avm: d['av'] = avm
                for c in list(d.get('off', {})) + [c for s in d['s'].values() for c in s[4]]:
                    res['cands'][c] = cands.get(c, '?'); res['names'][c] = names.get(c, '')
                    if c in trunc: res.setdefault('tr', {})[c] = trunc[c]
                    if c in nac: res.setdefault('nac', {})[c] = [cands[nac[c]], names[nac[c]]]
                for k in sorted(kk for kk in cart_keys if kk.startswith(m)):
                    if k in res_keys: feats.append({"type": "Feature", "properties": {"id": k}, "geometry": geom(A[k][1], a.tol)})
                    else:
                        unmatched_poly.append({"seccion": k, "muni": cart_muni[m][0]})
                        feats.append({"type": "Feature", "properties": {"id": k, "nr": 1}, "geometry": geom(A[k][1], a.tol)})
            elif m in small: res['muni'][m] = small[m]
        if geo_conv: json.dump({"type": "FeatureCollection", "features": feats}, open(os.path.join(a.out, eid, 'geo', p+'.json'), 'w'), separators=(',', ':'))
        json.dump(res, open(os.path.join(a.out, eid, 'res', p+'.json'), 'w'), separators=(',', ':'))
    unmatched_res = [{"seccion": k, "censo": secs[k][0], "votos_cand": secs[k][3]} for k in sorted(res_keys - cart_keys)]
    over100 = [{"seccion": k, "censo": s[0], "votantes": s[1]+s[2]+s[3]} for k, s in secs.items() if s[0] and s[1]+s[2]+s[3] > s[0]]
    json.dump(index, open(os.path.join(a.out, eid, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    cmp = collections.defaultdict(int)
    for k, s in secs.items():
        for c, n in s[4].items(): cmp[(k[:5], c)] += n
    d06 = sum(1 for m, d in muni.items() for c, (v, _) in d.get('off', {}).items() if cmp.get((m, c), 0) != v)
    val = {"eleccion": eid, "mesas": len(R['mesa']), "mesas_duplicadas": dup, "mesas_inconsistentes_09_10": mesa_inc,
           "secciones_con_resultados": len(secs), "poligonos": len(A), "municipios_con_mesas": len(muni), "municipios_menores_250": len(small),
           "resultados_sin_poligono": unmatched_res, "poligonos_sin_resultados_en_municipios_con_mesas": unmatched_poly,
           "poligonos_municipios_menores_250": sum(1 for at, _ in A.values() if at[sh['muni']] in small),
           "municipios_sin_resultados": missing, "municipios_diferencia_oficial_vs_secciones": diffs,
           "pares_municipio_candidatura_06_vs_10_distintos": d06, "secciones_participacion_mayor_100": over100,
           "municipios_sin_cartografia_publicados_sin_mapa": [{"muni": m, "nombre": v[0], "menor_250": m in small} for m, v in sorted(nocart.items())],
           "municipios_alerta_alineacion": [{"muni": m, "nombre": cart_muni[m][0]} for m in alert]}
    if cera:   # registro expreso de la exclusión del voto exterior (provincia 99 = totales autonómicos y nacional del C.E.R.A.)
        val["cera_excluido"] = {"criterio": cera.get('nota', ''), "registros_09": len(R['mesa_cera']),
            "por_provincia": {p: {**{k: v for k, v in x.items() if k != 'votos_por_candidatura'}, "votos_por_candidatura": dict(x['votos_por_candidatura'])} for p, x in sorted(cera_x.items())}}
    if cera and solo_prov: val["cera_excluido"]["registros_superiores_no_sumados"] = dict(cera_sup)
    if cera_orig: val["cera_excluido"]["codigos_recodificados"] = {"regla": f"código del fichero 10 − {RC}", "original_a_deducido": dict(sorted(cera_orig.items()))}
    # Registros de trazabilidad (v19). Van a CSV, no a validation.json (que lee la app): en 2015 hay decenas de miles de filas.
    def csv_out(name, rows, cols):
        with open(os.path.join(a.out, eid, name), 'w', encoding='utf-8') as fh:
            fh.write(';'.join(cols) + '\n')
            for r in rows: fh.write(';'.join(str(r.get(c, '')) for c in cols) + '\n')
    if SUMA:
        val["mesas_inconsistentes_09_10"] = {"n": len(mesa_inc), "suma_10_menos_campo_09_neta": sum(x['suma10'] - x['cand09'] for x in mesa_inc), "mesas_campo_09_mayor_que_suma": sum(1 for x in mesa_inc if x['cand09'] > x['suma10']),
            "detalle": "dif_candidaturas_mesas.csv", "nota": "votos_candidaturas = suma del fichero 10 (no el campo del 09, que se conserva en el CSV). No se corrige ni se marca ninguna mesa por este motivo."}
        csv_out('dif_candidaturas_mesas.csv', [{**x, "dif_candidaturas": x['cand09'] - x['suma10']} for x in mesa_inc], ['mesa', 'cand09', 'suma10', 'dif_candidaturas'])
        dm = [{"muni": m, "nombre": muni[m]['n'], "campo_05": v, "suma_06": muni[m]['t'][3], "dif_candidaturas_05": v - muni[m]['t'][3]} for m, v in sorted(campo05.items()) if v != muni[m]['t'][3]]
        val["municipios_campo05_distinto_suma06"] = {"n": len(dm), "detalle": "dif_candidaturas_municipios.csv"}
        csv_out('dif_candidaturas_municipios.csv', dm, ['muni', 'nombre', 'campo_05', 'suma_06', 'dif_candidaturas_05'])
        val["votos_candidaturas_fuente"] = "suma de los votos por candidatura (ficheros 10 y 06); votantes = blancos + nulos + esa suma (votantes calculados, no un dato oficial)"
    if MM:
        val["marcas_mesa"] = {"codigo": MM['codigo'], "criterios": MM.get('criterios'), "n": len(marcas), "por_criterio": dict(collections.Counter(x['criterio'] for x in marcas)),
            "secciones": len({x['mesa'][:-2].replace('-', '')[:10] for x in marcas}), "detalle": "marcas_mesa.csv", "nota": "Advertencias de calidad: las mesas se conservan y cuentan en todos los totales."}
        csv_out('marcas_mesa.csv', marcas, ['mesa', 'criterio', 'censo_escrutinio', 'blancos', 'nulos', 'votos_candidaturas_suma_10', 'votantes', 'grupo_actas_identicas'])
    if dobc:
        val["doble_censo"] = {"n": len(dc_list), "por_tipo": dict(collections.Counter(x['tipo'] for x in dc_list)), "diferencia_absoluta": sum(abs(x['censo_mesas'] - x['censo_oficial']) for x in dc_list),
            "diferencia_neta_mesas_menos_oficial": sum(x['censo_mesas'] - x['censo_oficial'] for x in dc_list), "detalle": "doble_censo.csv"}
        csv_out('doble_censo.csv', dc_list, ['muni', 'nombre', 'tipo', 'censo_oficial', 'censo_mesas', 'ajuste_05', 'ajuste_mesas', 'mesas_con_ajuste'])
    if cfg.get('indicadores_seccion'):
        val["indicadores_seccion"] = {ind['codigo']: {"fuente": ind['csv'], "secciones_con_resultados": sum(1 for k, v in av.items() if ind['codigo'] in v and k in secs),
            "secciones_sin_resultados_en_esta_convocatoria": sum(1 for k, v in av.items() if ind['codigo'] in v and k not in secs)} for ind in cfg['indicadores_seccion']}
    if cfg.get('aviso_secciones_sin_votos'): val["secciones_sin_votos_con_municipio_con_votos"] = sorted(k for k, v in av.items() if 'G-SECC-SIN-VOTOS' in v)
    if trunc: val["posible_truncacion"] = {"siglas": sum('S' in f for f in trunc.values()), "denominacion": sum('N' in f for f in trunc.values()), "regla": cfg['posible_truncacion']}
    if 'prov' in R:   # totales provinciales: territorial (suma de mesas sin CERA), CERA provincial y oficial (07/08, que ya incluye el CERA)
        tp = {}; terr = collections.defaultdict(lambda: [0, 0, 0, 0])
        for k, x in secs.items():
            for i in range(4): terr[k[:2]][i] += x[i]
        o8 = collections.defaultdict(int); t8 = collections.defaultdict(int); tc = collections.defaultdict(int)
        for r in R['prov_c']:
            if r['dis'] == '9' and r['pro'] != '99': o8[r['pro']] += I(r['votos'])
        for k, x in secs.items():
            for c, n in x[4].items(): t8[k[:2]] += n
        for r in R['prov']:
            if r['dis'] != '9' or r['pro'] == '99': continue
            p_ = r['pro']; T = terr[p_]; X = cera_x.get(p_, {}); off = [I(r['censo_esc']), I(r['blancos']), I(r['nulos']), I(r['cand'])]
            cx = [X.get('censo_escrutinio', 0), X.get('blancos', 0), X.get('nulos', 0), sum(X.get('votos_por_candidatura', {}).values())]
            tp[p_] = {"territorial": dict(zip(['censo_mesas', 'blancos', 'nulos', 'votos_candidaturas'], T)), "cera_provincial": dict(zip(['censo', 'blancos', 'nulos', 'votos_candidaturas'], cx)),
                      "oficial_07": dict(zip(['censo', 'blancos', 'nulos', 'votos_candidaturas'], off)), "oficial_08_suma_candidaturas": o8[p_],
                      "residuo_oficial": dict(zip(['censo', 'blancos', 'nulos', 'votos_candidaturas'], [off[i] - T[i] - cx[i] for i in range(4)]))}
        val["totales_provinciales"] = {"nota": "tipo_total: territorial = suma de las mesas (sin voto exterior); oficial = ficheros 07/08, que YA incluyen el CERA. Al oficial nunca se le suma el CERA. residuo_oficial = oficial − territorial − CERA provincial: se documenta, no se reparte.", "provincias": tp}
    json.dump(val, open(os.path.join(a.out, eid, 'validation.json'), 'w'), ensure_ascii=False, indent=1)
    # elections.json: se AÑADE (o actualiza) esta elección sin borrar las demás; orden: la más reciente primero (es la que abre la app).
    # Desde v16 cada entrada lleva tipo, date (AAAA-MM-DD, del fichero 02; único campo de fecha) y cartografía; el orden es por fecha (antes, por id),
    # porque puede haber varias convocatorias en un mismo año (generales de abril y noviembre de 2019).
    ep = os.path.join(a.out, 'elections.json'); els = json.load(open(ep))['elections'] if os.path.exists(ep) else []
    ent = {"id": eid, "label": cfg['label'], **{k: cfg[k] for k in ('tipo', 'date', 'cartografia', 'renta', 'educacion', 'avisos', 'votantes_calculados') if cfg.get(k)}}
    els = [e for e in els if e['id'] != eid] + [ent]; els.sort(key=lambda e: (e.get('date') or '', e['id']), reverse=True)
    json.dump({"elections": els}, open(ep, 'w'))
    # Registro de incidencias 05 (total municipal oficial) vs suma de mesas: CSV legible y reproducible
    with open(os.path.join(a.out, eid, 'incidencias_05_vs_mesas.csv'), 'w', encoding='utf-8') as fh:
        fh.write('municipio;nombre;campo;oficial_05;suma_mesas;diferencia\n')
        for d in diffs:
            for i, c in enumerate(['censo_escrutinio', 'blancos', 'nulos', 'votos_candidaturas']):
                if d['oficial'][i] != d['suma_secciones'][i]: fh.write(f"{d['muni']};{d['nombre']};{c};{d['oficial'][i]};{d['suma_secciones'][i]};{d['suma_secciones'][i]-d['oficial'][i]}\n")
    # Registro reproducible de la transformación: huellas de las entradas y parámetros
    import hashlib
    hs = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest()
    log = {"eleccion": eid, "config": cfg, "tolerancia_simplificacion_m": a.tol, "proyeccion_entrada": prj,
           "conversion": "ETRS89/UTM30 -> WGS84 con serie de Krüger (pipeline/build_data.py: utm30_to_wgs84)",
           "entradas_sha256": {**{os.path.basename(fpath(k)): hs(fpath(k)) for k in cfg['files']}, **{os.path.basename(f): hs(f) for f in inputs}},
           "comando": "python3 pipeline/build_data.py --dat <DAT> --shp <SHP> --config <config> --out <out>"}
    json.dump(log, open(os.path.join(a.out, eid, 'build_log.json'), 'w'), ensure_ascii=False, indent=1)
    print({k: (len(v) if isinstance(v, list) else v) for k, v in val.items() if not isinstance(v, dict)})
if __name__ == '__main__': main()
