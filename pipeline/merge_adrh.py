#!/usr/bin/env python3
"""Une las tablas ORIGINALES del INE (ADRH, una por provincia, descargadas de jaxiT3 en CSV «csv_bdsc») en los dos CSV de entrada
de pipeline/build_renta.py. Solo selecciona filas (indicador y años); no cambia ningún valor ni ningún texto.

Uso: python3 pipeline/merge_adrh.py --orig <carpeta con <id>.csv> --manifiesto config/insumos/renta/manifiesto_originales.json \
        --out <carpeta>   → <carpeta>/merged_renta.csv y <carpeta>/merged_pob.csv
Comprueba antes la huella sha256 de cada original frente al manifiesto y se detiene si alguna no coincide."""
import argparse, csv, hashlib, json, os

HDR = ['Municipios', 'Distritos', 'Secciones']


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--orig', required=True); ap.add_argument('--manifiesto', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--anios', default='2015,2016,2019,2023'); a = ap.parse_args(); Y = set(a.anios.split(','))
    man = json.load(open(a.manifiesto)); os.makedirs(a.out, exist_ok=True)
    fr, fp = open(os.path.join(a.out, 'merged_renta.csv'), 'w', encoding='utf-8', newline=''), open(os.path.join(a.out, 'merged_pob.csv'), 'w', encoding='utf-8', newline='')
    wr, wp = csv.writer(fr, delimiter=';'), csv.writer(fp, delimiter=';')
    wr.writerow(HDR + ['Indicadores de renta media y mediana', 'Periodo', 'Total']); wp.writerow(HDR + ['Indicadores demográficos', 'Periodo', 'Total'])
    for tid, m in sorted(man.items()):
        b = open(os.path.join(a.orig, tid + '.csv'), 'rb').read()
        if hashlib.sha256(b).hexdigest() != m['sha256']: raise SystemExit(f'{tid}.csv no coincide con el manifiesto (sha256). No se continúa.')
        rows = csv.reader(b.decode('utf-8-sig').splitlines(), delimiter=';'); h = next(rows)
        if h[:3] != HDR or h[4:] != ['Periodo', 'Total']: raise SystemExit(f'{tid}.csv: cabecera inesperada {h}')
        for r in rows:
            if r[4] in Y and r[3] in ('Renta neta media por persona', 'Población'): (wr if r[3].startswith('Renta') else wp).writerow(r)
    fr.close(); fp.close(); print('OK', len(man), 'tablas originales')


if __name__ == '__main__':
    main()
