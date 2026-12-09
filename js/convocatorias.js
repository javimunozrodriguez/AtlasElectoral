// Metadatos de convocatorias y cartografías (v16). Funciones puras, sin DOM ni red.
// Cada convocatoria de data/elections.json lleva tipo (municipales | generales), date (AAAA-MM-DD, campo canónico de la fecha;
// la de cada convocatoria sale de su fichero 02) y cartografia. La identidad de una convocatoria es su id; el ORDEN es su
// fecha (puede haber varias en un mismo año: generales de abril, municipales de mayo y generales de noviembre de 2019).
// El año y el rótulo corto se DERIVAN de date: no se guardan aparte.
// Sin metadatos (elections.json antiguo), todo se comporta como hasta v14: año (y, si lo hay, mes) extraído del id.
const R = { els: new Map(), cartos: new Map(), order: [] };
export function register(els = [], cartos = []) {
  R.els = new Map((els || []).map(e => [e.id, e])); R.cartos = new Map((cartos || []).map(c => [c.id, c])); R.order = (cartos || []).map(c => c.id);
}
export const meta = id => R.els.get(id) || null;
export const yearOf = id => +(String(id).match(/(\d{4})/) || [0, 0])[1];   // solo para etiquetas: nunca identifica una convocatoria
export const dateOf = id => meta(id)?.date || '';
export const tipoOf = id => meta(id)?.tipo || (/^municipales/.test(id) ? 'municipales' : /^generales/.test(id) ? 'generales' : null);
// Concejales (y por tanto D'Hondt, barrera del 5 % y la sección «Concejales») solo existen en las municipales. Sin tipo: municipales (como hasta v15).
export const hasConcejales = id => tipoOf(id) !== 'generales';
// ¿Se mezclan tipos (municipales y generales)? Entonces los censos y las convocatorias no son equivalentes (aviso metodológico).
export const mixedTypes = ids => new Set((ids || []).map(tipoOf)).size > 1;
export const MIXED_WARN = 'Se mezclan elecciones municipales y generales. Son convocatorias distintas: el censo no es el mismo (en las generales votan también los residentes en el extranjero, el C.E.R.A., que aquí se excluye de municipios y secciones; en las municipales votan los extranjeros de la UE y de países con convenio), y cambian las candidaturas, la campaña y la movilización. Las diferencias de porcentaje entre ambas no miden un cambio de apoyo a la misma opción, y la participación de unas y otras no es directamente comparable.';
export const cartoOf = id => meta(id)?.cartografia || null;
// Cartografía con geometría compartida en data/geo/<id> (registro data/cartografias.json, estado «disponible»)
export const cartoReady = c => !!c && R.cartos.get(c)?.estado === 'disponible';
// Posición en el tiempo (años con decimales, por meses) para ejes y orden. Acepta un id o una entrada { id, date }.
// Usa date (de la entrada o de data/elections.json); sin date, el año del id y, si lo lleva, el mes (generales-2019-04).
export function timeOf(x) {
  const id = typeof x === 'object' && x ? x.id : x, date = (typeof x === 'object' && x ? x.date : null) || dateOf(id);
  const d = String(date || '').match(/^(\d{4})-(\d{2})/) || String(id).match(/(\d{4})(?:[-_](\d{2}))?/);
  return d ? +d[1] + (d[2] ? (+d[2] - 1) / 12 : 0) : 0;
}
// Orden cronológico: fecha completa si ambas la tienen; si no, posición temporal; a igualdad, id
export const byDate = (a, b) => {
  const x = dateOf(a), y = dateOf(b);
  if (x && y && x !== y) return x < y ? -1 : 1;
  const t = timeOf(a) - timeOf(b); if (!(x && y) && t) return t < 0 ? -1 : 1;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
};
// Pareja de convocatorias: de la más antigua a la más reciente
export const pairOf = (a, b) => (byDate(a, b) <= 0 ? [a, b] : [b, a]);
// Rótulo corto para ejes y lecturas: el año; si otra convocatoria de «among» (por defecto, todas las registradas) comparte año,
// mes y año («abr 2019»). Un gráfico pasa solo las convocatorias que muestra: con solo municipales, los rótulos siguen siendo años.
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function shortOf(id, among) {
  if (!Array.isArray(among)) among = [...R.els.keys()];   // (también si se usa en .map(), que pasa el índice)
  const y = yearOf(id), d = dateOf(id).match(/^\d{4}-(\d{2})/);
  const shared = among.some(o => o !== id && yearOf(o) === y);
  return shared && d ? `${MES[+d[1] - 1]} ${y}` : String(y);
}
// Pareja de cartografías en el sentido de las tablas de comparabilidad (antigua__reciente): orden del registro
export function cartoPair(a, b) {
  const i = R.order.indexOf(a), j = R.order.indexOf(b), ok = i >= 0 && j >= 0 ? i <= j : String(a) <= String(b);
  return ok ? [a, b] : [b, a];
}
