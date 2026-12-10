// Socioeconómica (v20): renta neta media por persona del INE (Atlas de distribución de renta de los hogares) por sección censal.
// Funciones puras, sin DOM ni red. Cada sección electoral trae [valor | null, estado(, sección del INE si el código difiere)]
// (pipeline/build_renta.py). Solo los estados C y P tienen valor y entran en los cálculos; un null NUNCA se convierte en cero.
export const ESTADOS = {
  C: 'Renta directa',
  P: 'Renta con cautela',
  N: 'Sin correspondencia territorial',
  A: 'Valor asignado por el INE (menos de 100 habitantes)',
  S: 'Sin dato en el INE',
};
export const ESTADO_TXT = {
  C: 'La sección del INE con la que se publica la renta tiene los mismos límites que esta sección electoral (IoU ≥ 0,98).',
  P: 'Los límites de la sección del INE difieren ligeramente de los de esta sección electoral (IoU entre 0,95 y 0,98, o un trasvase de territorio con una sección vecina). El valor se usa con cautela.',
  N: 'Entre la cartografía electoral y la del INE para la renta, esta sección se dividió, se fusionó o cambió de límites. No hay una correspondencia segura: datos no disponibles. No se reparte ni se estima la renta.',
  A: 'El INE asigna a las secciones (o municipios) de menos de 100 habitantes el valor de su distrito, municipio o comarca. No es una medición propia de la sección: datos no disponibles.',
  S: 'El INE no publica renta para esta sección (umbral de población, renta negativa o territorio sin datos por sección).',
};
// Texto obligatorio (criterio del usuario, 10-12-2026)
export const AVISO_EUROS = 'Los importes están expresados en euros corrientes de cada año. No son directamente comparables entre distintos años, ya que no se ha aplicado ningún ajuste por inflación.';
export const AVISO_ECOLOGICA = 'Los datos describen secciones censales, no personas. Una asociación territorial entre renta y voto no permite inferir el comportamiento individual de los electores.';
export const usable = st => st === 'C' || st === 'P';
export const stateOf = e => (Array.isArray(e) && e[1] in ESTADOS ? e[1] : null);   // null = sección sin entrada en el fichero de renta
export const valueOf = e => { const st = stateOf(e), v = st && e[0]; return usable(st) && typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null; };
export const ineCode = (e, id) => (Array.isArray(e) && e[2] && e[2] !== id ? e[2] : null);
export const euros = v => v == null ? '—' : Math.round(v).toLocaleString('es-ES') + ' €';
// Recuento por estado (X = sin entrada) y rango de las secciones con valor
export function summary(data, ids) {
  const n = { C: 0, P: 0, N: 0, A: 0, S: 0, X: 0 }, vals = [];
  for (const id of ids) { const e = data && data[id], st = stateOf(e); n[st || 'X']++; const v = valueOf(e); if (v != null) vals.push(v); }
  vals.sort((a, b) => a - b);
  const med = vals.length ? (vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2) : null;
  return { n, total: ids.length, conValor: vals.length, min: vals[0] ?? null, max: vals.at(-1) ?? null, mediana: med };
}
// Años de renta disponibles según las convocatorias (campo «renta» de data/elections.json), del más reciente al más antiguo
export function years(els) {
  const by = new Map();
  for (const e of els || []) if (e.renta) { if (!by.has(e.renta)) by.set(e.renta, []); by.get(e.renta).push(e); }
  return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([year, list]) => ({ year, els: [...list].sort((a, b) => String(a.date).localeCompare(String(b.date))) }));
}
// Convocatoria a la que se salta al elegir un año de renta: la actual si ya usa ese año; si no, una del mismo tipo; si no, la primera
export function electionFor(year, els, current, tipo) {
  const ys = (els || []).filter(e => e.renta === year); if (!ys.length) return null;
  if (ys.some(e => e.id === current)) return current;
  return (ys.find(e => e.tipo === tipo) || ys[0]).id;
}
