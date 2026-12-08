"""Lectura mínima de capas de GeoPackage (SQLite + geometrías WKB) solo con la biblioteca estándar y numpy.
Devuelve lo mismo que read_dbf + read_shp: una lista de atributos y una lista de anillos por registro, con la convención
del shapefile (exterior en sentido horario, huecos en antihorario), para que el resto del pipeline no cambie.
Se usa para la cartografía depurada de 2007, que se entregó como GeoPackage (ETRS89 / UTM 30N, EPSG:25830)."""
import sqlite3, struct
import numpy as np


def _ring_area(r):
    return 0.5 * float(np.sum(r[:-1, 0] * r[1:, 1] - r[1:, 0] * r[:-1, 1]))


def _wkb(b, o, out):
    """Lee una geometría WKB desde el desplazamiento o; añade sus anillos (orientados) a out y devuelve el nuevo desplazamiento."""
    bo = '<' if b[o] == 1 else '>'; t = struct.unpack(bo + 'I', b[o + 1:o + 5])[0]; o += 5
    t2 = t % 1000; dim = 3 if (t // 1000) in (1, 2) else 4 if (t // 1000) == 3 else 2   # ISO Z/M/ZM
    if t & 0x80000000 or t & 0x40000000: sys_err(f'WKB EWKB no admitido (tipo {t})')
    if t2 == 3:   # Polygon
        n = struct.unpack(bo + 'I', b[o:o + 4])[0]; o += 4
        for i in range(n):
            m = struct.unpack(bo + 'I', b[o:o + 4])[0]; o += 4
            pts = np.frombuffer(b, bo + 'f8', m * dim, o).reshape(-1, dim)[:, :2].astype(float); o += 8 * m * dim
            a = _ring_area(pts)
            if (i == 0 and a > 0) or (i > 0 and a < 0): pts = pts[::-1]   # exterior horario, huecos antihorarios
            out.append(pts)
        return o
    if t2 == 6:   # MultiPolygon
        n = struct.unpack(bo + 'I', b[o:o + 4])[0]; o += 4
        for _ in range(n): o = _wkb(b, o, out)
        return o
    sys_err(f'tipo de geometría WKB no admitido: {t}')


def sys_err(msg):
    raise SystemExit(msg)


def geom_rings(blob):
    if blob is None: return []
    b = bytes(blob)
    if b[:2] != b'GP': sys_err('geometría sin cabecera GeoPackage')
    flags = b[3]; env = (flags >> 1) & 7; hdr = 8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[env]
    if flags & 0x10: return []   # geometría vacía
    out = []; _wkb(b, hdr, out); return out


def read_gpkg(path, layer):
    """Devuelve (atributos, anillos, srs_id, columna de geometría)."""
    c = sqlite3.connect(f'file:{path}?mode=ro', uri=True)
    gcol, srs = c.execute('select column_name, srs_id from gpkg_geometry_columns where table_name=?', (layer,)).fetchone()
    cols = [r[1] for r in c.execute(f'pragma table_info("{layer}")')]
    attrs, shapes = [], []
    for row in c.execute(f'select * from "{layer}" order by fid'):
        d = dict(zip(cols, row)); g = d.pop(gcol)
        attrs.append({k: ('' if v is None else v if isinstance(v, (int, float)) else str(v)) for k, v in d.items()})
        shapes.append(geom_rings(g))
    c.close()
    return attrs, shapes, srs, gcol
