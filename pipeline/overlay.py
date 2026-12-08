"""Área exacta de la intersección de dos polígonos (con huecos y varias partes) e IoU, solo con numpy.
Método: teorema de Green. El borde de A∩B está formado por los tramos del borde de A que quedan dentro de B,
los tramos del borde de B que quedan dentro de A y los tramos compartidos con el mismo sentido (contados una vez).
Área = Σ ½ (x1·y2 − x2·y1) sobre esos tramos. Coordenadas proyectadas (metros, UTM)."""
import numpy as np

EPS = 1e-2   # metros (1 cm): tolerancia para «sobre el mismo borde». Entre convocatorias el INE reexporta los mismos límites
             # con diferencias de micras a milímetros en las coordenadas. Con 1e-6 esos tramos compartidos se clasificaban mal
             # (detectado en 2015→2019); con 1 mm aún quedaban tramos con 2–3 mm de separación que ninguna de las dos geometrías
             # reconocía como compartidos, el contorno de A∩B quedaba abierto y el área salía mal (detectado en 2011→2019, sección
             # 2908402003: 0,92 frente a 0,96 por Monte Carlo). 1 cm sigue muy por debajo de la precisión cartográfica.
GAP_MAX = 1e-2   # metros: si el contorno calculado de A∩B no cierra (suma de vectores de sus tramos) por más de esto, se anota
GAPS = []        # (hueco en metros, área calculada) de los pares cuyo contorno no cerró: lo revisa build_comparability
SIN_PAR = 1e-6   # aristas casi paralelas (desvío < 1 mm por km) se tratan como paralelas

def rings_ccw(rings):
    """Normaliza orientación: anillos exteriores antihorarios (área +) y huecos horarios (área −).
    En shapefile el exterior es horario; se invierte todo."""
    return [r[::-1] for r in rings]

def ring_area(r):
    return 0.5 * float(np.sum(r[:-1, 0] * r[1:, 1] - r[1:, 0] * r[:-1, 1]))

def area(rings):
    return sum(ring_area(r) for r in rings)

def edges(rings):
    return np.vstack([np.hstack([r[:-1], r[1:]]) for r in rings if len(r) >= 2])   # (n,4): x1,y1,x2,y2

def _pairs(E, F, cell):
    """Pares de aristas (i de E, j de F) con cajas que se tocan, mediante una rejilla."""
    def cells(G):
        x0 = np.floor(np.minimum(G[:, 0], G[:, 2]) / cell).astype(np.int64); x1 = np.floor(np.maximum(G[:, 0], G[:, 2]) / cell).astype(np.int64)
        y0 = np.floor(np.minimum(G[:, 1], G[:, 3]) / cell).astype(np.int64); y1 = np.floor(np.maximum(G[:, 1], G[:, 3]) / cell).astype(np.int64)
        idx, cx, cy = [], [], []
        nx = x1 - x0 + 1; ny = y1 - y0 + 1; tot = nx * ny
        rep = np.repeat(np.arange(len(G)), tot)
        off = np.arange(tot.sum()) - np.repeat(np.cumsum(tot) - tot, tot)
        cx = np.repeat(x0, tot) + off % np.repeat(nx, tot); cy = np.repeat(y0, tot) + off // np.repeat(nx, tot)
        return rep, cx * 1000003 + cy
    ei, ek = cells(E); fj, fk = cells(F)
    o = np.argsort(fk, kind='stable'); fk, fj = fk[o], fj[o]
    lo = np.searchsorted(fk, ek, 'left'); hi = np.searchsorted(fk, ek, 'right'); cnt = hi - lo
    I = np.repeat(ei, cnt); J = fj[np.repeat(lo, cnt) + (np.arange(cnt.sum()) - np.repeat(np.cumsum(cnt) - cnt, cnt))]
    if len(I) == 0: return I, J
    u = np.unique(I.astype(np.int64) * (len(F) + 1) + J); return u // (len(F) + 1), u % (len(F) + 1)

def _split_params(E, F, cell):
    """Para cada arista de E, parámetros t∈(0,1) donde la corta o toca una arista de F (incluye extremos de solapes colineales)."""
    I, J = _pairs(E, F, cell); ts = [np.empty(0)] * 0
    if len(I) == 0: return I, np.empty(0)
    p = E[I, :2]; r = E[I, 2:] - p; q = F[J, :2]; s = F[J, 2:] - q
    den = r[:, 0] * s[:, 1] - r[:, 1] * s[:, 0]; qp = q - p
    rr = np.einsum('ij,ij->i', r, r)
    with np.errstate(divide='ignore', invalid='ignore'):
        t = (qp[:, 0] * s[:, 1] - qp[:, 1] * s[:, 0]) / den; u = (qp[:, 0] * r[:, 1] - qp[:, 1] * r[:, 0]) / den
    L = np.sqrt(rr); Ls = np.sqrt(np.einsum('ij,ij->i', s, s))
    tolt = EPS / np.maximum(L, 1e-12); tolu = EPS / np.maximum(Ls, 1e-12)
    par = np.abs(den) <= SIN_PAR * L * Ls
    cross = ~par & (t > -tolt) & (t < 1 + tolt) & (u > -tolu) & (u < 1 + tolu)
    outI = [I[cross]]; outT = [t[cross]]
    # colineales: proyectar los extremos de F sobre E
    col = par & (np.abs(qp[:, 0] * r[:, 1] - qp[:, 1] * r[:, 0]) / np.maximum(L, 1e-12) <= EPS)
    for end in (q[col], q[col] + s[col]):
        tt = np.einsum('ij,ij->i', end - p[col], r[col]) / rr[col]; outI.append(I[col]); outT.append(tt)
    I2 = np.concatenate(outI); T2 = np.concatenate(outT)
    k = (T2 > 1e-9) & (T2 < 1 - 1e-9); return I2[k], T2[k]

def _pieces(E, F, cell):
    I, T = _split_params(E, F, cell)
    ids = np.concatenate([np.arange(len(E)), np.arange(len(E)), I]); ts = np.concatenate([np.zeros(len(E)), np.ones(len(E)), T])
    o = np.lexsort((ts, ids)); ids, ts = ids[o], ts[o]
    same = ids[1:] == ids[:-1]; a = ts[:-1][same]; b = ts[1:][same]; e = ids[:-1][same]
    keep = (b - a) > 1e-12; a, b, e = a[keep], b[keep], e[keep]
    p = E[e, :2]; d = E[e, 2:] - p
    return p + d * a[:, None], p + d * b[:, None]

def _classify(P0, P1, F, cell):
    """Para cada tramo P0→P1: 1 dentro, 0 fuera, 2 sobre el borde con el mismo sentido, 3 sobre el borde con sentido opuesto."""
    m = (P0 + P1) / 2; out = np.zeros(len(m), np.int8)
    # ¿sobre el borde? aristas de F cercanas al punto medio (rejilla)
    M = np.hstack([m, m]); I, J = _pairs(M, F, cell)
    if len(I):
        q = F[J, :2]; s = F[J, 2:] - q; ss = np.einsum('ij,ij->i', s, s)
        tt = np.clip(np.einsum('ij,ij->i', m[I] - q, s) / np.maximum(ss, 1e-24), 0, 1)
        dist = np.hypot(*(m[I] - (q + s * tt[:, None])).T)
        on = dist <= EPS
        if on.any():
            dirp = P1[I[on]] - P0[I[on]]; dots = np.einsum('ij,ij->i', dirp, s[on])
            out[I[on]] = np.where(dots > 0, 2, 3)
    rest = np.where(out == 0)[0]
    # par-impar: rayo horizontal hacia +x, en bloques
    x1, y1, x2, y2 = F.T
    for c in range(0, len(rest), max(1, 4_000_000 // max(len(F), 1))):
        k = rest[c:c + max(1, 4_000_000 // max(len(F), 1))]; px = m[k, 0][:, None]; py = m[k, 1][:, None]
        cond = (y1 > py) != (y2 > py)
        with np.errstate(divide='ignore', invalid='ignore'):
            xi = x1 + (py - y1) * (x2 - x1) / (y2 - y1)
        out[k] = (np.sum(cond & (px < xi), axis=1) % 2).astype(np.int8)
    return out

def inter_area(A, B, cell=None):
    """A y B: listas de anillos cerrados (N,2) ya normalizados con rings_ccw."""
    # Coordenadas relativas al centro de las dos geometrías: en UTM (x≈10⁵–10⁶, y≈4·10⁶) cada tramo aporta ½(x1·y2 − x2·y1) con
    # valores enormes y un tramo dudoso junto a un borde casi coincidente pesaría millones de m². Centrado, su peso es despreciable.
    o = np.vstack(A + B).mean(axis=0); A = [r - o for r in A]; B = [r - o for r in B]
    E = edges(A); F = edges(B)
    if cell is None:
        L = np.concatenate([np.hypot(E[:, 2] - E[:, 0], E[:, 3] - E[:, 1]), np.hypot(F[:, 2] - F[:, 0], F[:, 3] - F[:, 1])])
        cell = max(float(np.percentile(L, 90)) * 2, 1.0)
    tot = 0.0
    a0, a1 = _pieces(E, F, cell); ca = _classify(a0, a1, F, cell)
    k = (ca == 1) | (ca == 2); tot += 0.5 * np.sum(a0[k, 0] * a1[k, 1] - a1[k, 0] * a0[k, 1])
    b0, b1 = _pieces(F, E, cell); cb = _classify(b0, b1, E, cell)
    kb = cb == 1; tot += 0.5 * np.sum(b0[kb, 0] * b1[kb, 1] - b1[kb, 0] * b0[kb, 1])
    # Comprobación de cierre: los tramos elegidos forman contornos cerrados, así que sus vectores deben sumar cero.
    # Un contorno abierto haría depender el área del origen de coordenadas (resultado no fiable).
    gap = float(np.hypot(*((a1[k] - a0[k]).sum(0) + (b1[kb] - b0[kb]).sum(0))))
    if gap > GAP_MAX: GAPS.append((gap, float(tot)))
    return float(tot)

SCAN_N = 8000   # número máximo de líneas de barrido del método de respaldo
STATS = {'green': 0, 'barrido': 0}

def inter_area_scan(A, B, n=None):
    """Método de respaldo, independiente de la topología: integra por líneas horizontales la longitud común de A y B.
    En cada línea, los cortes con los bordes delimitan los tramos interiores (par-impar) y la longitud común es exacta;
    el área se obtiene con la regla del punto medio. Como el ancho de A∩B es lineal a trozos en y, el error solo aparece
    en las franjas con vértices y es despreciable (orden h²). No le afectan los bordes casi coincidentes."""
    o = np.vstack(A + B).mean(axis=0); A = [r - o for r in A]; B = [r - o for r in B]
    P = np.vstack(A + B); y0, y1 = P[:, 1].min(), P[:, 1].max(); H = y1 - y0
    if H <= 0: return 0.0
    if n is None: n = int(min(SCAN_N, max(200, np.ceil(H / 0.05))))
    h = H / n; ys = y0 + (np.arange(n) + 0.5) * h
    EA = edges(A); EB = edges(B); tot = 0.0
    step = max(1, 6_000_000 // (len(EA) + len(EB)))
    for c in range(0, n, step):
        yy = ys[c:c + step][:, None]; L, X, T = [], [], []
        for lab, E in ((0, EA), (1, EB)):
            m = (E[:, 1] > yy) != (E[:, 3] > yy); li, ei = np.nonzero(m)
            e = E[ei]; x = e[:, 0] + (yy[li, 0] - e[:, 1]) * (e[:, 2] - e[:, 0]) / (e[:, 3] - e[:, 1])
            L.append(li); X.append(x); T.append(np.full(len(li), lab, np.int8))
        L = np.concatenate(L); X = np.concatenate(X); T = np.concatenate(T)
        if not len(L): continue
        o2 = np.lexsort((X, L)); L, X, T = L[o2], X[o2], T[o2]
        pa = np.cumsum(T == 0) % 2; pb = np.cumsum(T == 1) % 2   # cada línea tiene un número par de cortes de A y de B
        both = (pa[:-1] == 1) & (pb[:-1] == 1) & (L[1:] == L[:-1])
        tot += float(np.sum((X[1:] - X[:-1])[both])) * h
    return tot

def iou(A, B):
    """IoU con el método exacto (Green). Si su resultado no es fiable (contorno sin cerrar o intersección imposible),
    se recalcula con el barrido, que no depende de la topología de los bordes."""
    if len(A) == len(B) and all(a.shape == b.shape and np.array_equal(a, b) for a, b in zip(A, B)): return 1.0, area(A)
    aA, aB = area(A), area(B); n0 = len(GAPS)
    i = inter_area(A, B)
    if len(GAPS) > n0 or i < -1e-6 * max(aA, aB) or i > min(aA, aB) * (1 + 1e-9):
        i = inter_area_scan(A, B); STATS['barrido'] += 1
    else: STATS['green'] += 1
    i = min(max(i, 0.0), min(aA, aB)); u = aA + aB - i
    return (i / u if u > 0 else 0.0), i

def iou_scan(A, B):
    aA, aB = area(A), area(B); i = min(max(inter_area_scan(A, B), 0.0), min(aA, aB)); u = aA + aB - i
    return i / u if u > 0 else 0.0
