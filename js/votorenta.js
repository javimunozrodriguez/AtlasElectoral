// Diagnóstico › Voto y renta (v20): relación entre el % de voto de una candidatura y la renta neta media por persona de las secciones.
// Funciones puras, sin DOM. Reutiliza la regresión y Spearman de Cruces (js/cruce.js) y los estados de renta (js/renta.js).
// Criterios: % sobre votos válidos; solo renta C y P (P marcada); A, N y S fuera, nunca como cero; una sola convocatoria y su
// año de renta; se describe una asociación entre secciones, nunca una relación causal ni individual.
import { totals, votesOf } from './calc.js?v=21';
import { regression, spearman } from './cruce.js?v=21';
import * as RX from './renta.js?v=21';

export const VCRIT = { minSecs: 10, rNula: 0.1, rMod: 0.3, rFuerte: 0.5, minDif: 1 };   // r de Pearson (convención de Cohen) y diferencia mínima en puntos
const fp = (v, d = 1) => v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const eu = RX.euros;

// Núcleo común (Voto y renta, Voto y educación): relación entre el % de voto (o la participación) y una variable socioeconómica de las
// secciones. src describe la variable: { year, data, val(e) → número | null, st(e) → estado | null, fuera: {estados excluidos: 0},
// fmt(x), lo / hi ('menor renta' / 'mayor renta'), sinAnio / sinFichero ({ long, short }), sinDatos ('renta válida'), tema ('la renta'),
// texts(cls, measure, name) → { long, short } }. Solo entran las secciones con valor (val ≠ null); el resto, fuera y nunca como cero.
export function analyzeRel({ secs, cods = [], name = '', src, measure = 'cand', crit = VCRIT }) {
  const R = src || {}, out = { year: R.year || null, name, measure, n: 0, nC: 0, nP: 0, fuera: { ...(R.fuera || {}), X: 0 }, sinRes: 0, points: [] };
  if (!R.year) return { ...out, na: 'sin-' + (R.clave || 'dato'), ...R.sinAnio };
  if (!R.data) return { ...out, na: 'sin-fichero', ...R.sinFichero };
  for (const [id, s] of Object.entries(secs || {})) {
    const e = R.data[id], st = R.st(e), x = R.val(e), t = totals(s);
    if (x == null) { out.fuera[st && st in out.fuera ? st : 'X']++; continue; }   // sin valor válido o sin entrada: fuera del análisis
    const valid = measure === 'part' ? t.censo : t.validos; if (!(valid > 0)) { out.sinRes++; continue; }
    const num = measure === 'part' ? t.emitidos : votesOf(s, cods);
    out.points.push({ id, x, y: num / valid * 100, num, den: valid, st }); st === 'P' ? out.nP++ : out.nC++;
  }
  out.n = out.points.length;
  const what = measure === 'part' ? 'la participación' : `el porcentaje de voto de ${name}`;
  if (out.n < crit.minSecs) return { ...out, na: 'pocas', long: `${out.n === 0 ? 'No hay ninguna sección' : out.n === 1 ? 'Solo hay 1 sección' : `Solo hay ${out.n} secciones`} con ${R.sinDatos} y resultados (se necesitan al menos ${crit.minSecs}): no hay datos suficientes para valorar la relación entre ${R.tema} y ${what}.`, short: R.pocasShort };
  const xs = out.points.map(p => p.x), ys = out.points.map(p => p.y), reg = regression(xs, ys), sp = spearman(xs, ys);
  // Terciles de la variable: tercio de secciones con el valor más bajo frente al tercio con el más alto (% agregado: votos ÷ válidos del grupo)
  const sorted = [...out.points].sort((a, b) => a.x - b.x || (a.id < b.id ? -1 : 1)), k = Math.floor(out.n / 3);
  const grp = list => ({ n: list.length, min: list[0].x, max: list.at(-1).x, pct: list.reduce((a, p) => a + p.num, 0) / list.reduce((a, p) => a + p.den, 0) * 100 });
  const low = grp(sorted.slice(0, k)), high = grp(sorted.slice(-k)), dif = high.pct - low.pct;
  const r = reg.ok ? reg.r : null, cls = classify(r, dif, crit);
  const quant = `En el tercio de secciones con ${R.lo} (hasta ${R.fmt(low.max)}) ${measure === 'part' ? 'la participación es del' : 'obtiene el'} ${fp(low.pct)} %${measure === 'part' ? '' : ' de los votos válidos'}; en el tercio con ${R.hi} (desde ${R.fmt(high.min)}), el ${fp(high.pct)} %${Math.abs(dif) >= 0.05 ? ` (${fp(Math.abs(dif))} puntos ${dif > 0 ? 'más' : 'menos'})` : ''}.`;
  const { long, short } = R.texts(cls, measure, name);
  // Sensibilidad: ¿cambia la conclusión sin las secciones con cautela (P)?
  let sens = null;
  if (out.nP) { const c = out.points.filter(p => p.st === 'C'); if (c.length >= crit.minSecs) { const rc = regression(c.map(p => p.x), c.map(p => p.y)), sc = [...c].sort((a, b) => a.x - b.x), kc = Math.floor(c.length / 3), dc = grp(sc.slice(-kc)).pct - grp(sc.slice(0, kc)).pct; sens = classify(rc.ok ? rc.r : null, dc, crit) === cls ? 'igual' : 'cambia'; } else sens = 'pocas'; }
  return { ...out, na: null, reg, sp, r, low, high, dif, cls, quant, long, short, sens, strength: strengthOf(r, crit) };
}

// measure: 'cand' (% de voto de cods sobre válidos) o 'part' (participación). Devuelve puntos, estadísticos, terciles y conclusión.
export function analyzeVR({ secs, cods = [], name = '', renta, measure = 'cand', crit = VCRIT }) {
  const R = renta || {};
  return analyzeRel({ secs, cods, name, measure, crit, src: { year: R.year, data: R.data, clave: 'renta', val: RX.valueOf, st: RX.stateOf, fuera: { N: 0, A: 0, S: 0 }, fmt: eu, lo: 'menor renta', hi: 'mayor renta',
    sinAnio: { long: 'Esta convocatoria no tiene datos de renta (la serie empieza en 2015): no se puede analizar la relación entre renta y voto.', short: 'Sin datos de renta para esta convocatoria.' },
    sinFichero: { long: `Los datos de renta de ${R.year} no están disponibles para esta provincia: no se puede analizar la relación entre renta y voto.`, short: 'Sin datos de renta para esta provincia.' },
    sinDatos: 'renta válida', tema: 'la renta', pocasShort: 'No hay datos suficientes para valorar la relación entre renta y voto.', texts } });
}

export const strengthOf = (r, crit = VCRIT) => r == null ? null : Math.abs(r) >= crit.rFuerte ? 'fuerte' : Math.abs(r) >= crit.rMod ? 'moderada' : Math.abs(r) >= crit.rNula ? 'débil' : 'prácticamente nula';
// Clase de la conclusión: 'alta' / 'baja' (más voto con más / menos renta; '+' = fuerte), 'pequena-alta' / 'pequena-baja' (mismo sentido,
// pero menos de minDif puntos entre tercios), 'debil' o 'nula'
export function classify(r, dif, crit = VCRIT) {
  if (r == null || !Number.isFinite(r) || Math.abs(r) < crit.rNula || Math.abs(dif) < 0.05) return 'nula';
  if (Math.abs(r) < crit.rMod) return 'debil';
  if (Math.sign(r) !== Math.sign(dif)) return 'nula';   // la recta y los terciles no coinciden: no hay un patrón claro
  if (Math.abs(dif) < crit.minDif) return 'pequena' + (r > 0 ? '-alta' : '-baja');   // patrón consistente, pero diferencia de menos de minDif puntos
  return (r > 0 ? 'alta' : 'baja') + (Math.abs(r) >= crit.rFuerte ? '+' : '');
}
function texts(cls, measure, name) {
  if (measure === 'part') return {
    'alta+': { long: 'La participación es claramente mayor en las secciones con mayor renta.', short: '' }, alta: { long: 'La participación tiende a ser mayor en las secciones con mayor renta.', short: '' },
    'baja+': { long: 'La participación es claramente mayor en las secciones con menor renta.', short: '' }, baja: { long: 'La participación tiende a ser mayor en las secciones con menor renta.', short: '' },
    'pequena-alta': { long: 'La participación es algo mayor en las secciones con mayor renta, pero la diferencia es pequeña.', short: '' }, 'pequena-baja': { long: 'La participación es algo mayor en las secciones con menor renta, pero la diferencia es pequeña.', short: '' },
    debil: { long: 'La relación entre renta y participación es débil: no se aprecian diferencias territoriales relevantes.', short: '' },
    nula: { long: 'No se observa una relación clara entre la renta de las secciones y la participación.', short: '' } }[cls];
  return {
    'alta+': { long: `${name} obtiene claramente mejores resultados en las secciones con mayor renta.`, short: `${name} obtiene claramente más voto en las secciones con mayor renta.` },
    alta: { long: `${name} obtiene mejores resultados en las secciones con mayor renta.`, short: `${name} obtiene más voto en las secciones con mayor renta.` },
    'baja+': { long: `El apoyo a ${name} es claramente mayor en las secciones de menor renta.`, short: `${name} obtiene claramente más voto en las secciones con menor renta.` },
    baja: { long: `El apoyo a ${name} es mayor en las secciones de menor renta.`, short: `${name} obtiene más voto en las secciones con menor renta.` },
    'pequena-alta': { long: `${name} obtiene algo más de voto en las secciones con mayor renta, pero la diferencia es pequeña (menos de 1 punto entre las secciones de renta baja y alta): no es una diferencia territorial relevante.`, short: `Su voto es algo mayor en las secciones con mayor renta, pero la diferencia es pequeña.` },
    'pequena-baja': { long: `${name} obtiene algo más de voto en las secciones con menor renta, pero la diferencia es pequeña (menos de 1 punto entre las secciones de renta baja y alta): no es una diferencia territorial relevante.`, short: `Su voto es algo mayor en las secciones con menor renta, pero la diferencia es pequeña.` },
    debil: { long: `La relación entre renta y voto a ${name} es débil, por lo que no se aprecian diferencias territoriales relevantes.`, short: `Su voto apenas varía con la renta de las secciones (relación débil).` },
    nula: { long: `No se observa una relación clara entre la renta de las secciones y el porcentaje de voto de ${name}.`, short: `No se observa una relación clara entre su voto y la renta de las secciones.` } }[cls];
}
