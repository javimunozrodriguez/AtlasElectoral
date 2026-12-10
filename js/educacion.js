// Socioeconómica: nivel educativo del Censo Anual de Población del INE por sección censal (solo 1/1/2023, convocatorias de 2023).
// Funciones puras, sin DOM ni red. Cada sección electoral trae [recuentos | null, estado(, sección del INE si el código difiere)]
// con recuentos = [total 15+, primaria e inferior, primera etapa de secundaria, segunda etapa y postsecundaria, superior]
// (pipeline/build_educacion.py). Solo C y P tienen recuentos y entran en los cálculos; un null NUNCA se convierte en cero.
export const ESTADOS = {
  C: 'Dato directo',
  P: 'Dato con cautela',
  N: 'Sin correspondencia territorial',
  S: 'Sin dato en el INE',
};
export const ESTADO_TXT = {
  C: 'La sección del INE con la que se publica el dato educativo tiene los mismos límites que esta sección electoral (IoU ≥ 0,98).',
  P: 'Los límites de la sección del INE difieren ligeramente de los de esta sección electoral (IoU entre 0,95 y 0,98, o un trasvase de territorio con una sección vecina). El valor se usa con cautela.',
  N: 'Entre la cartografía electoral y la del INE, esta sección se dividió, se fusionó o cambió de límites. No hay una correspondencia segura: datos no disponibles. No se reparte ni se estima.',
  S: 'El INE no publica el nivel educativo de esta sección (celda vacía en la tabla original). Datos no disponibles.',
};
// Indicadores: una sola categoría del INE (posición en los recuentos) dividida entre el total de 15 y más años
export const IND = {
  sup: { i: 4, nombre: 'Población con estudios superiores', corto: 'Estudios superiores', categoria: 'Educación superior' },
  pri: { i: 1, nombre: 'Población con estudios de primaria o inferiores', corto: 'Primaria o inferiores', categoria: 'Educación primaria e inferior' },
};
export const NIVELES = ['Educación primaria e inferior', 'Primera etapa de Educación Secundaria y similar', 'Segunda etapa de Educación Secundaria y Educación Postsecundaria no Superior', 'Educación superior'];
export const BASE_MIN = 100;   // personas de 15 y más años: por debajo, aviso de base pequeña (no se excluye)
export const AVISO_EDAD = 'Por sección el INE no publica la edad junto con el nivel de estudios. El porcentaje con estudios de primaria o inferiores depende, entre otros factores, de la estructura de edad de la sección: las generaciones mayores estudiaron menos, así que una sección envejecida tiende a tener un porcentaje más alto.';
export const AVISO_ECOLOGICA = 'Los datos describen secciones censales, no personas. Una asociación territorial no permite inferir el comportamiento individual ni indica una relación causal.';
export const usable = st => st === 'C' || st === 'P';
export const stateOf = e => (Array.isArray(e) && e[1] in ESTADOS ? e[1] : null);   // null = sección sin entrada en el fichero
// Recuentos válidos (5 enteros ≥ 0, los niveles suman el total y el total es > 0) o null
export function countsOf(e) {
  if (!usable(stateOf(e))) return null; const v = e[0];
  if (!Array.isArray(v) || v.length !== 5 || !v.every(x => Number.isInteger(x) && x >= 0) || v[0] <= 0 || v[1] + v[2] + v[3] + v[4] !== v[0]) return null;
  return v;
}
export const totalOf = e => { const v = countsOf(e); return v ? v[0] : null; };
// Porcentaje del indicador (0–100) o null. Nunca cero por falta de dato.
export const pctOf = (e, ind) => { const v = countsOf(e), k = IND[ind]; return v && k ? 100 * v[k.i] / v[0] : null; };
export const pctCounts = (v, ind) => (Array.isArray(v) && v[0] > 0 && IND[ind] ? 100 * v[IND[ind].i] / v[0] : null);   // fila municipal del INE
export const small = e => { const t = totalOf(e); return t != null && t < BASE_MIN; };
export const ineCode = (e, id) => (Array.isArray(e) && e[2] && e[2] !== id ? e[2] : null);
export const pct = v => v == null ? '—' : v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
// Recuento por estado (X = sin entrada), secciones de base pequeña y rango del indicador entre las secciones con dato
export function summary(data, ids, ind) {
  const n = { C: 0, P: 0, N: 0, S: 0, X: 0 }, vals = []; let peq = 0;
  for (const id of ids) { const e = data && data[id], st = stateOf(e); n[st || 'X']++; const v = pctOf(e, ind); if (v != null) { vals.push(v); if (small(e)) peq++; } }
  vals.sort((a, b) => a - b);
  const med = vals.length ? (vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2) : null;
  return { n, total: ids.length, conValor: vals.length, peq, min: vals[0] ?? null, max: vals.at(-1) ?? null, mediana: med };
}
