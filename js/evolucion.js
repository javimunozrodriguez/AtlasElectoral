// Evolución entre convocatorias: cálculos puros (sin DOM).
// Criterios fijados por el usuario:
//  · Fuente de referencia = suma de las mesas (secciones). Los concejales son los oficiales (fichero 06): es la única fuente de escaños.
//  · Sin equivalencias automáticas de candidaturas: el usuario elige qué candidaturas de cada año compara.
//  · Comparabilidad por pareja de convocatorias (tabla data/comparabilidad/<antigua>__<reciente>/<prov>.json, IoU sobre cartografía original):
//    C (IoU ≥ 0,98) comparable · P (0,95–0,98) con cautela · N (< 0,95) no comparable → «Datos no disponibles», sin variación.
//  · Sin repartos estimados entre secciones divididas o fusionadas.
//  · v16: el orden y las parejas se deciden por la FECHA de cada convocatoria (js/convocatorias.js), no por el año; la tabla
//    depende de las cartografías. Dos convocatorias con la misma cartografía se corresponden directamente por código.
import { totals, pct, votesOf, sumSections } from './calc.js?v=20';
import * as CV from './convocatorias.js?v=20';
// Se re-exportan para no romper a quien los importaba de aquí (una línea por nombre: lo exige pipeline/build_single.py)
export const yearOf = CV.yearOf;
export const pairOf = CV.pairOf;
export const byDate = CV.byDate;

export const LEVELS = { C: 'Comparable', P: 'Comparable con cautela', N: 'No comparable' };

// La tabla está indexada por la sección de la convocatoria antigua: {secAntigua: [secReciente|null, iou|null, nivel]}.
// Devuelve un índice para la convocatoria que se está viendo: {secVista: {other, iou, lvl}}
export function matchIndex(table, viewIsOld) {
  const out = {};
  if (!table) return out;
  if (table.__identidad) return { __identidad: true };   // misma cartografía: cada sección se corresponde consigo misma
  for (const [k, [o, iou, lvl]] of Object.entries(table)) {
    if (viewIsOld) out[k] = { other: lvl === 'N' ? null : o, iou, lvl };
    else if (o && lvl !== 'N') out[o] = { other: k, iou, lvl };
  }
  return out;
}
// Nivel de una sección de la convocatoria vista (las que no están en la tabla, p. ej. secciones nuevas: N)
export const matchOf = (idx, id) => idx && idx.__identidad ? { other: id, iou: 1, lvl: 'C' } : (idx && idx[id]) || { other: null, iou: null, lvl: 'N' };

// Serie municipal: una fila por convocatoria con la selección manual de candidaturas de ESA convocatoria
// e = { id, label, muni (objeto res.muni[cumun]), cods: [..] }
export function muniRow(e) {
  const m = e.muni;
  if (!m) return { id: e.id, label: e.label, na: 'El municipio no figura en esta convocatoria (Datos no disponibles).' };
  if (m.small) return { id: e.id, label: e.label, na: 'Municipio de menos de 250 habitantes en esta convocatoria: excluido del histórico.' };
  const b = sumSections(m.s || {}), t = totals(b), v = votesOf(b, e.cods);
  const seats = CV.hasConcejales(e.id);   // generales: no hay concejales (el fichero 06 del Congreso no los trae): null, nunca 0
  const conc = seats ? e.cods.reduce((a, c) => a + ((m.off || {})[c] || [0, 0])[1], 0) : null, off = e.cods.reduce((a, c) => a + ((m.off || {})[c] || [0])[0], 0);
  return { id: e.id, label: e.label, censo: t.censo, part: t.part, validos: t.validos, votos: v, pct: pct(v, t.validos), conc, N: seats ? m.t[4] : null,
    nsel: e.cods.length, diff05: !!m.diff, offVotos: off, diff06: off !== v };
}
// Variación entre dos filas (de la más antigua a la más reciente); nada si falta alguna o no hay selección en ambas
export function muniDelta(a, b) {
  if (!a || !b || a.na || b.na) return null;
  return { part: b.part != null && a.part != null ? b.part - a.part : null, votos: b.nsel && a.nsel ? b.votos - a.votos : null,
    pct: b.nsel && a.nsel && b.pct != null && a.pct != null ? b.pct - a.pct : null, conc: b.nsel && a.nsel && a.conc != null && b.conc != null ? b.conc - a.conc : null };
}

// Valor de una sección para el mapa de evolución. metric: 'sel' (puntos de % s/ válidos de la selección) o 'part' (puntos de participación).
// Devuelve { lvl, iou, cur, ref, d } — d = null cuando no hay comparación válida.
export function sectionDelta(id, ctx, metric) {
  const mt = matchOf(ctx.idx, id), s = ctx.curSecs[id];
  const r = mt.other ? ctx.refSecs[mt.other] : null;
  const val = (x, cods) => { if (!x) return null; const t = totals(x); return metric === 'part' ? t.part : (cods.length ? pct(votesOf(x, cods), t.validos) : null); };
  const cur = val(s, ctx.curCods), ref = mt.lvl === 'N' ? null : val(r, ctx.refCods);
  const ok = mt.lvl !== 'N' && cur != null && ref != null;
  return { lvl: mt.lvl, iou: mt.iou, other: mt.other, cur, ref, d: ok ? (ctx.viewIsOld ? ref - cur : cur - ref) : null };
}
// Recuento de niveles entre las secciones de la convocatoria vista
export function levelCounts(ids, idx) {
  const n = { C: 0, P: 0, N: 0 };
  for (const id of ids) n[matchOf(idx, id).lvl]++;
  return n;
}
// Cortes simétricos alrededor de 0 para la escala divergente (5 clases)
export function divBreaks(values) {
  const v = values.filter(x => x != null && isFinite(x)); if (!v.length) return [];
  const m = Math.max(...v.map(Math.abs)) || 1; return [-m, -0.6 * m, -0.2 * m, 0.2 * m, 0.6 * m, m];
}
