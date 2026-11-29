#!/usr/bin/env python3
"""Verificación independiente (NumPy) de los indicadores territoriales: HHI, top 5, recuentos de fortaleza y secciones con votos."""
import json, subprocess, numpy as np
MUNIS = ['09059', '28079', '08019', '41091', '46250', '31201', '48020']
js = json.loads(subprocess.check_output(['node', 'tests/dump_territorio.mjs', *MUNIS])); checks = 0
for mun in MUNIS:
    m = json.load(open(f'data/municipales-2023/res/{mun[:2]}.json'))['muni'][mun]; S = list(m['s'].values())
    ca = np.array([s[3] for s in S], float); bl = np.array([s[1] for s in S], float); val = ca + bl; ok = val > 0
    for c in js[mun]['cands']:
        a = js[mun][c]; v = np.array([s[4].get(c, 0) for s in S], float)[ok]; vv = val[ok]; V, BV = v.sum(), vv.sum(); p = v / V
        idx = (v / vv) / (V / BV); top5 = np.sort(v)[::-1][:5].sum() / V * 100
        exp = dict(n=int(ok.sum()), V=V, BV=BV, hhi=float((p ** 2).sum()), hhiRef=float(((vv / BV) ** 2).sum()), top5=top5, withVotes=int((v > 0).sum()), above=int((idx > 1 + 1e-12).sum()))
        for k, e in exp.items(): assert abs(a[k] - e) <= 1e-9 * max(1, abs(e)), (mun, c, k, a[k], e); checks += 1
        # fortaleza: 150 % / 50 % (tolerancia de coma flotante en los bordes exactos)
        assert a['counts']['fuerte'] == int((idx > 1.5 + 1e-12).sum()) and a['counts']['debil'] == int((idx < 0.5 - 1e-12).sum()), (mun, c, a['counts']); checks += 2
print(f'OK: {checks} indicadores territoriales coinciden con NumPy en {len(MUNIS)} municipios (3 candidaturas cada uno)')
