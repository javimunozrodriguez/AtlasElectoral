// Diagnóstico › Voto y educación: relación entre el % de voto de una candidatura y un indicador educativo de las secciones (INE,
// Censo Anual de Población a 1/1/2023). Funciones puras, sin DOM. Usa el MISMO núcleo que Voto y renta (js/votorenta.js: % sobre votos
// válidos, r de Pearson, Spearman, tercios, umbrales y sensibilidad), así que ambos análisis son comparables.
// Solo secciones con dato educativo C o P; N, S y sin entrada quedan fuera y nunca cuentan como cero. Un indicador cada vez: no se
// combinan en un índice. Solo las convocatorias con referencia educativa (2023); nunca se usa el dato de otro año.
import { analyzeRel, VCRIT } from './votorenta.js?v=21';
import * as ED from './educacion.js?v=21';

export const IND_TXT = {
  sup: { lo: 'menor porcentaje de población con estudios superiores', hi: 'mayor porcentaje de población con estudios superiores', eje: '% de población de 15+ con estudios superiores', corto: 'estudios superiores' },
  pri: { lo: 'menor porcentaje de población con estudios de primaria o inferiores', hi: 'mayor porcentaje de población con estudios de primaria o inferiores', eje: '% de población de 15+ con estudios de primaria o inferiores', corto: 'estudios de primaria o inferiores' },
};
export const AVISO_ECOLOGICA_EDU = 'Se relacionan resultados electorales y características educativas de secciones censales, no de personas: estos datos no permiten saber cómo votan las personas con un determinado nivel de estudios (falacia ecológica). Una asociación entre secciones no indica una relación causal.';
export const AVISO_POBLACION = 'Los indicadores educativos se refieren a la población residente de 15 y más años (no al censo electoral), con fecha de referencia 1 de enero de 2023.';

function texts(ind) {
  const T = IND_TXT[ind];
  return (cls, measure, name) => ({
    'alta+': { long: `${name} obtiene claramente mejores resultados en las secciones con ${T.hi}.`, short: `${name} obtiene claramente más voto en las secciones con ${T.hi}.` },
    alta: { long: `${name} obtiene mejores resultados en las secciones con ${T.hi}.`, short: `${name} obtiene más voto en las secciones con ${T.hi}.` },
    'baja+': { long: `${name} obtiene claramente mejores resultados en las secciones con ${T.lo}.`, short: `${name} obtiene claramente más voto en las secciones con ${T.lo}.` },
    baja: { long: `${name} obtiene mejores resultados en las secciones con ${T.lo}.`, short: `${name} obtiene más voto en las secciones con ${T.lo}.` },
    'pequena-alta': { long: `${name} obtiene algo más de voto en las secciones con ${T.hi}, pero la diferencia es pequeña (menos de 1 punto entre los tercios de secciones): no es una diferencia territorial relevante.`, short: `Su voto es algo mayor en las secciones con ${T.hi}, pero la diferencia es pequeña.` },
    'pequena-baja': { long: `${name} obtiene algo más de voto en las secciones con ${T.lo}, pero la diferencia es pequeña (menos de 1 punto entre los tercios de secciones): no es una diferencia territorial relevante.`, short: `Su voto es algo mayor en las secciones con ${T.lo}, pero la diferencia es pequeña.` },
    debil: { long: `La relación observada entre el porcentaje de población con ${T.corto} y el voto a ${name} es débil: no se aprecian diferencias territoriales relevantes.`, short: `La relación observada entre su voto y el porcentaje de población con ${T.corto} es débil.` },
    nula: { long: `No se observa una relación clara entre el porcentaje de población con ${T.corto} de las secciones y el porcentaje de voto de ${name}.`, short: `No se observa una relación clara entre su voto y el porcentaje de población con ${T.corto}.` },
  }[cls]);
}

// edu: { year, data (secciones: data/educacion/<año>/<prov>.json → s) } ; ind: 'sup' | 'pri'
export function analyzeVE({ secs, cods = [], name = '', edu, ind = 'sup', crit = VCRIT }) {
  const E = edu || {}, k = IND_TXT[ind] ? ind : 'sup';
  const r = analyzeRel({ secs, cods, name, crit, src: { year: E.year, data: E.data, clave: 'educacion', val: e => ED.pctOf(e, k), st: ED.stateOf, fuera: { N: 0, S: 0 }, fmt: ED.pct,
    lo: IND_TXT[k].lo, hi: IND_TXT[k].hi,
    sinAnio: { long: 'No existen datos educativos para esta convocatoria. Solo hay datos del INE con fecha de referencia 1 de enero de 2023, que se usan únicamente con las elecciones municipales y generales de 2023; no se aplican a otras convocatorias ni se estiman.', short: 'Sin datos educativos para esta convocatoria (solo 2023).' },
    sinFichero: { long: `Los datos educativos de ${E.year} no están disponibles para esta provincia: no se puede analizar la relación entre nivel educativo y voto.`, short: 'Sin datos educativos para esta provincia.' },
    sinDatos: 'dato educativo válido', tema: `el porcentaje de población con ${IND_TXT[k].corto}`, pocasShort: 'No hay datos suficientes para valorar la relación entre nivel educativo y voto.', texts: texts(k) } });
  return { ...r, ind: k, indNombre: ED.IND[k].nombre };
}
