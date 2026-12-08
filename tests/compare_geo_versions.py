#!/usr/bin/env python3
"""Compara una versión publicada de una convocatoria con una regenerada: resultados, claves, índice y validación idénticos; desplazamiento de la geometría y alineación con otra convocatoria en secciones idénticas (IoU = 1).
Uso: python3 tests/compare_geo_versions.py <data publicada> <data corregida> <data otra convocatoria> <data/comparabilidad/par>"""
# Compara la versión publicada de 2023 con la corregida: resultados, claves, índice, validación y alineación
import json, glob, os, numpy as np
import sys
OLD, NEW, N19, CMP = sys.argv[1:5]   # publicada, corregida, otra convocatoria con fórmula exacta, carpeta de comparabilidad
J=lambda p: json.load(open(p))
rep={}
# 1) resultados: idénticos salvo el campo nuevo 'nac'
dres=0; nfiles=0
for f in sorted(glob.glob(OLD+'/res/*.json')):
    a=J(f); b=J(NEW+'/res/'+os.path.basename(f)); b.pop('nac',None); nfiles+=1
    if a!=b: dres+=1
rep['ficheros_resultados']=nfiles; rep['ficheros_resultados_distintos']=dres
rep['index_identico']=J(OLD+'/index.json')==J(NEW+'/index.json')
rep['validation_identico']=J(OLD+'/validation.json')==J(NEW+'/validation.json')
# 2) claves y geometría
keysdiff=0; shifts={'peninsula_baleares':[], 'canarias':[]}; verts_changed=0
G={}
for f in sorted(glob.glob(OLD+'/geo/*.json')):
    p=os.path.basename(f)[:2]; a=J(f)['features']; b=J(NEW+'/geo/'+os.path.basename(f))['features']
    if [x['properties'] for x in a]!=[x['properties'] for x in b]: keysdiff+=1
    for fa,fb in zip(a,b):
        ca=np.array([pt for poly in fa['geometry']['coordinates'] for ring in poly for pt in ring]); cb=np.array([pt for poly in fb['geometry']['coordinates'] for ring in poly for pt in ring])
        if ca.shape!=cb.shape: verts_changed+=1; continue
        d=np.hypot((ca[:,0]-cb[:,0])*111320*np.cos(np.radians(ca[:,1])),(ca[:,1]-cb[:,1])*110574)
        shifts['canarias' if p in ('35','38') else 'peninsula_baleares'].append(d)
        G[fb['properties']['id']]=(ca,cb)
rep['provincias_con_claves_distintas']=keysdiff; rep['poligonos_con_distinto_numero_de_vertices']=verts_changed
for k,v in shifts.items():
    v=np.concatenate(v); rep['desplazamiento_'+k+'_m']={'mediana':round(float(np.median(v)),2),'p95':round(float(np.percentile(v,95)),2),'max':round(float(v.max()),2)}
# 3) alineación con 2019 (generado con la fórmula exacta) en secciones comparables con IoU = 1 y la misma clave
T={}; [T.update(J(f)) for f in glob.glob(CMP+'/[0-9]*.json')]
g19={}
for f in glob.glob(N19+'/geo/*.json'):
    for x in J(f)['features']: g19[x['properties']['id']]=np.array([pt for poly in x['geometry']['coordinates'] for ring in poly for pt in ring])
al={'canarias':{'antes':[],'despues':[]},'peninsula_baleares':{'antes':[],'despues':[]}}
for k,(o,iou,l) in T.items():
    if o!=k or iou!=1.0 or k not in g19 or k not in G: continue
    c19=g19[k]; ca,cb=G[k]
    if c19.shape!=ca.shape: continue
    reg='canarias' if k[:2] in ('35','38') else 'peninsula_baleares'
    f=lambda c: float(np.hypot((c[:,0].mean()-c19[:,0].mean())*111320*np.cos(np.radians(c19[:,1].mean())),(c[:,1].mean()-c19[:,1].mean())*110574))   # distancia entre centroides de vértices (independiente del orden)
    al[reg]['antes'].append(f(ca)); al[reg]['despues'].append(f(cb))
rep['alineacion_con_2019_secciones_identicas_distancia_centroides_m']={r:{'n':len(v['antes']),'antes':{'mediana':round(float(np.median(v['antes'])),2),'p95':round(float(np.percentile(v['antes'],95)),2)},'despues':{'mediana':round(float(np.median(v['despues'])),2),'p95':round(float(np.percentile(v['despues'],95)),2)}} for r,v in al.items()}
print(json.dumps(rep,ensure_ascii=False,indent=1))
json.dump(rep,open(NEW+'/comparacion_publicada_vs_corregida.json','w'),ensure_ascii=False,indent=1)
