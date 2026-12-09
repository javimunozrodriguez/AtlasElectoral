// Diagnóstico › Evolución: series históricas de una candidatura elegida POR EL USUARIO en cada convocatoria. Funciones puras (sin DOM).
// Reutiliza el Histórico: mismos datos (data/<elección>/res), misma fuente (suma de mesas), mismas tablas de comparabilidad
// (data/comparabilidad, IoU) y mismas funciones (js/evolucion.js). No hay equivalencias automáticas ni interpolación.
//  · % de voto = votos de la candidatura ÷ votos válidos (candidaturas + blancos), suma de las mesas, en todas las convocatorias.
//  · Sección: correspondencia directa entre la convocatoria vista y cada una de las demás (sin encadenar años).
//    C (IoU ≥ 0,98) comparable · P (0,95–0,98) con cautela · N o sin tabla: Datos no disponibles.
//  · Municipios con alerta de alineación (2007): fuera de las comparaciones históricas (criterio del proyecto).
import { totals, pct, votesOf } from './calc.js?v=19';
import { muniRow, matchIndex, matchOf, pairOf, yearOf } from './evolucion.js?v=19';
import * as CV from './convocatorias.js?v=19';

// Umbrales de la lectura automática (puntos porcentuales): por debajo de stable, «estabilidad»; desde big, «cambio importante».
export const ECRIT = { stable: 1, big: 3 };
export const LV = { self: 'Convocatoria de referencia', C: 'Comparable (IoU ≥ 0,98)', P: 'Con cautela (IoU 0,95 – 0,98)' };

// e = { id, label, muni, cands, names, cod } (cod = candidatura elegida en ESA convocatoria, o '' / null)
// Posición temporal (eje X) y rótulo corto: se derivan de «date» (data/elections.json) en js/convocatorias.js.
// timeOf acepta una entrada { id, date }; sin date usa el año del id y, si lo lleva, el mes (generales-2019-04 / generales-2019-11).
// El rótulo (xl) es el año; si dos convocatorias registradas comparten año, mes y año («abr 2019», «nov 2019»).
export const timeOf = CV.timeOf;
const base = e => ({ id: e.id, label: e.label, year: yearOf(e.id), t: timeOf(e), xl: e.xl || CV.shortOf(e.id), cod: e.cod || null, siglas: e.cod ? (e.cands?.[e.cod] || e.cod) : null, name: e.cod ? (e.names?.[e.cod] || '') : '' });
export function muniPoint(e) {
  const p = base(e);
  if (!e.muni) return { ...p, ok: false, why: 'El municipio no figura en esta convocatoria.' };
  if (e.muni.small) return { ...p, ok: false, why: 'Municipio de menos de 250 habitantes en esta convocatoria: sin resultados por candidatura.' };
  if (e.muni.al) return { ...p, ok: false, why: 'Advertencia de alineación territorial (2007): fuera de las comparaciones históricas.' };
  if (!e.cod) return { ...p, ok: false, why: 'Sin candidatura seleccionada.' };
  if (!(e.muni.off || {})[e.cod]) return { ...p, ok: false, why: 'La candidatura seleccionada no se presenta en este municipio.' };
  const r = muniRow({ id: e.id, label: e.label, muni: e.muni, cods: [e.cod] });   // misma función que el Histórico (suma de mesas)
  return { ...p, ok: true, lvl: 'self', votos: r.votos, validos: r.validos, pct: r.pct };
}
// Índice de correspondencia de las secciones de la convocatoria vista (viewId) con otra (e.id), a partir de la tabla de la pareja
// oldSide (v16): lado de la tabla en que está la convocatoria vista (lo devuelve data.comparabilityFor); sin él, por fecha
export const corrIndex = (viewId, otherId, table, oldSide) => table ? matchIndex(table, oldSide ?? pairOf(viewId, otherId)[0] === viewId) : null;
// sid = sección de la convocatoria vista; idx = corrIndex(...) (null si no hay tabla); viewMuni = municipio en la convocatoria vista
export function sectionPoint(e, sid, viewId, viewMuni, idx) {
  const p = base(e), self = e.id === viewId;
  if (!e.muni) return { ...p, ok: false, why: 'El municipio no figura en esta convocatoria.' };
  if (e.muni.small) return { ...p, ok: false, why: 'Municipio de menos de 250 habitantes: sin resultados por sección.' };
  if (e.muni.al || (!self && viewMuni && viewMuni.al)) return { ...p, ok: false, why: 'Advertencia de alineación territorial (2007): fuera de las comparaciones históricas.' };
  let other = sid, lvl = 'self', iou = null;
  if (!self) {
    if (!idx) return { ...p, ok: false, why: 'No hay tabla de comparabilidad territorial entre estas dos convocatorias.' };
    const m = matchOf(idx, sid); iou = m.iou;
    if (m.lvl === 'N' || !m.other) return { ...p, ok: false, lvl: 'N', iou, why: m.iou != null ? `Sección no comparable: sus límites cambiaron (IoU ${String(m.iou.toFixed(2)).replace('.', ',')} < 0,95).` : 'Sin sección equivalente (IoU ≥ 0,95) en esta convocatoria.' };
    other = m.other; lvl = m.lvl;
  }
  const s = (e.muni.s || {})[other]; if (!s) return { ...p, ok: false, lvl, iou, other, why: 'La sección equivalente no tiene resultados en esta convocatoria.' };
  if (!e.cod) return { ...p, ok: false, lvl, iou, other, why: 'Sin candidatura seleccionada.' };
  const t = totals(s); if (t.validos <= 0) return { ...p, ok: false, lvl, iou, other, why: 'La sección no tiene votos válidos.' };
  if (!(e.muni.off || {})[e.cod]) return { ...p, ok: false, lvl, iou, other, why: 'La candidatura seleccionada no se presenta en este municipio.' };
  const v = votesOf(s, [e.cod]);
  const av = Object.keys((e.muni.av || {})[other] || {});   // v19: avisos de la sección en esa convocatoria (p. ej. delimitación incierta, generales 2015)
  return { ...p, ok: true, lvl, iou, other, votos: v, validos: t.validos, pct: pct(v, t.validos), ...(av.length ? { av } : {}) };
}
// Número de convocatorias (además de la vista) en las que una sección tiene correspondencia fiable (C o P): para el mapa
export function corrCount(sid, others) { let n = 0; for (const o of others) if (o.idx) { const m = matchOf(o.idx, sid); if (m.lvl !== 'N' && m.other) n++; } return n; }

// ---- Lectura automática: solo describe la serie (sin causas). metric 'pct' (puntos) o 'votos'.
const fp = v => v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), fn = v => Math.round(v).toLocaleString('es-ES');
const ft = v => v.toLocaleString('es-ES', { maximumFractionDigits: 2 });
const sg = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v));
export function interpret(points, scope, metric = 'pct', crit = ECRIT) {
  const P = points.filter(p => p.ok).sort((a, b) => (a.t - b.t) || CV.byDate(a.id, b.id)), miss = points.filter(p => !p.ok), obs = [], ind = [], it = [];
  const val = p => metric === 'pct' ? p.pct : p.votos, f = metric === 'pct' ? (v => fp(v) + ' %') : (v => fn(v) + ' votos'), d = metric === 'pct' ? (v => sg(v, fp) + ' p.') : (v => sg(v, fn) + ' votos');
  obs.push(`${scope}: ${P.length ? P.map(p => `${p.year} ${f(val(p))} (${p.siglas})`).join(' · ') : 'ninguna convocatoria con datos'}.`);
  if (miss.length) obs.push(`Sin dato: ${miss.map(p => `${p.year} (${p.why.replace(/\.$/, '').toLowerCase()})`).join('; ')}. No se rellenan ni se interpolan.`);
  if (P.length < 2) { it.push(`No hay al menos dos convocatorias con datos ${scope === 'Municipio' ? 'municipales' : 'de la sección'}: no se puede describir una evolución.`); return { obs, ind, it, n: P.length }; }
  const first = P[0], last = P[P.length - 1], tot = val(last) - val(first), steps = P.slice(1).map((p, i) => ({ a: P[i], b: p, d: val(p) - val(P[i]) }));
  const st = metric === 'pct' ? crit.stable : null, bg = metric === 'pct' ? crit.big : null;
  ind.push(`Variación ${first.year}–${last.year}: ${d(tot)}`);
  const mx = P.reduce((a, b) => val(b) > val(a) ? b : a), mn = P.reduce((a, b) => val(b) < val(a) ? b : a);
  ind.push(`Máximo: ${f(val(mx))} en ${mx.year}. Mínimo: ${f(val(mn))} en ${mn.year}.`);
  if (metric === 'pct') {
    it.push(Math.abs(tot) < st ? `Estabilidad: entre ${first.year} y ${last.year} el porcentaje varía menos de ${ft(st)} ${st === 1 ? 'punto' : 'puntos'}${Math.abs(val(mx) - val(mn)) >= st ? `, aunque entre medias oscila entre ${f(val(mn))} y ${f(val(mx))}` : ''}.` : tot > 0 ? `Crecimiento: el porcentaje de voto aumenta ${fp(tot)} puntos entre ${first.year} y ${last.year}.` : `Retroceso: el porcentaje de voto disminuye ${fp(-tot)} puntos entre ${first.year} y ${last.year}.`);
    const big = steps.filter(s => Math.abs(s.d) >= bg); if (big.length) it.push(`Cambios importantes (${ft(bg)} puntos o más entre convocatorias consecutivas de la serie): ${big.map(s => `${s.a.year}→${s.b.year} ${d(s.d)}`).join('; ')}.`);
    for (let i = 0; i < steps.length - 1; i++) { const dn = steps[i], up = steps.slice(i + 1).find(s => s.d >= st);
      if (dn.d <= -st && up) { it.push(`Recuperación tras una caída: baja ${fp(-dn.d)} puntos en ${dn.a.year}→${dn.b.year} y sube ${fp(up.d)} puntos en ${up.a.year}→${up.b.year}${val(up.b) >= val(dn.a) ? `, hasta superar el nivel de ${dn.a.year}` : ''}.`); break; } }
  } else it.push(tot > 0 ? `En votos absolutos aumenta en ${fn(tot)} entre ${first.year} y ${last.year}.` : tot < 0 ? `En votos absolutos disminuye en ${fn(-tot)} entre ${first.year} y ${last.year}.` : 'En votos absolutos no varía entre la primera y la última convocatoria.');
  if (metric === 'votos') it.push('Los votos absolutos dependen también del censo y de la participación de cada convocatoria; el porcentaje es más comparable.');
  const names = [...new Set(P.map(p => p.siglas))]; if (names.length > 1) it.push(`La serie une candidaturas con denominaciones distintas (${names.join(', ')}): la correspondencia entre ellas la has establecido tú.`);
  const caut = P.filter(p => p.lvl === 'P'); if (caut.length) it.push(`Con cautela: en ${caut.map(p => p.year).join(', ')} la sección equivalente tiene límites ligeramente distintos (IoU entre 0,95 y 0,98).`);
  if (P.length < points.length) it.push('La serie tiene huecos: las variaciones se calculan solo entre convocatorias con datos.');
  return { obs, ind, it, n: P.length };
}

// ---- Comparación de varias candidaturas (v15). Cada serie = una candidatura elegida A MANO en cada convocatoria (sin equivalencias
// automáticas). Los puntos se calculan con las MISMAS funciones que la serie principal (muniPoint / sectionPoint), así que comparten
// fuente (suma de mesas), correspondencia territorial (tablas de comparabilidad) y tratamiento de los huecos (Datos no disponibles).
export const MAX_CMP = 5;
// Colores: principal = rojo corporativo; comparación = paleta categórica validada (daltonismo y visión normal), en orden fijo, nunca rotada
export const SERIES_COL = ['#d6001c', '#257de0', '#00b894', '#6a4ce2', '#008a17', '#ee7fac'];
// entries = convocatorias incluidas (como en muniPoint); codOf(id) = candidatura de la serie en esa convocatoria; scope 'muni' | 'sec'
export function seriesPoints(entries, codOf, scope, sec) {
  return entries.map(e => { const x = { ...e, cod: codOf(e.id) || '' };
    return scope === 'sec' ? sectionPoint(x, sec.sid, sec.viewId, sec.viewMuni, e.idx) : muniPoint(x); });
}
// Nombre de una serie para la leyenda: las denominaciones elegidas (de la más reciente a la más antigua), sin fusionarlas
export function seriesName(points, fallback) {
  const s = [...new Set(points.filter(p => p.siglas).sort((a, b) => b.t - a.t).map(p => p.siglas))];
  return s.length ? s.join(' / ') : fallback;
}
// Lectura comparativa (solo describe): distancia en puntos entre la principal y otra serie en las convocatorias con dato en ambas
export function compareRead(main, other, mainName, otherName) {
  const byId = Object.fromEntries(other.filter(p => p.ok).map(p => [p.id, p])), both = main.filter(p => p.ok && byId[p.id]).sort((a, b) => a.t - b.t);
  const d = p => p.pct - byId[p.id].pct, out = { obs: [], ind: [], it: [], n: both.length };
  if (!both.length) { out.it.push(`${mainName} y ${otherName} no coinciden con datos en ninguna convocatoria: no se calcula la distancia.`); return out; }
  out.obs.push(`Convocatorias con dato en ambas: ${both.map(p => p.xl).join(', ')}.`);
  out.ind.push(`Distancia (${mainName} − ${otherName}): ${both.map(p => `${p.xl} ${sg(d(p), fp)} p.`).join(' · ')}`);
  if (both.length >= 2) { const a = both[0], b = both[both.length - 1], ch = d(b) - d(a), ab = Math.abs(d(b)) - Math.abs(d(a));
    out.it.push(Math.abs(ch) < ECRIT.stable ? `Entre ${a.xl} y ${b.xl} la distancia apenas cambia (menos de ${ft(ECRIT.stable)} punto).`
      : Math.sign(d(a)) !== Math.sign(d(b)) && d(a) !== 0 && d(b) !== 0 ? `Entre ${a.xl} y ${b.xl} se invierte el orden: ${d(b) > 0 ? mainName : otherName} pasa a ir por delante.`
      : `Entre ${a.xl} y ${b.xl} la distancia ${ab < 0 ? 'se reduce' : 'aumenta'} en ${fp(Math.abs(ab))} puntos.`); }
  return out;
}
