// Carga de datos (separada de la interfaz). Todo se lee de data/ generado por el pipeline.
// v16: la geometría se lee de data/geo/<cartografía> (compartida por todas las convocatorias que usan esa cartografía) y la
// comparabilidad de data/comparabilidad/<cartografía_a>__<cartografía_b>. Las rutas anteriores (data/<elección>/geo y
// data/comparabilidad/<elección_a>__<elección_b>) siguen funcionando como respaldo.
import * as C from './convocatorias.js?v=21';
const cache = new Map();
const get = async url => { if (!cache.has(url)) cache.set(url, fetch(url).then(r => { if (!r.ok) throw new Error(url + ' → ' + r.status); return r.json(); })); return cache.get(url); };
export const elections = () => get('data/elections.json').then(j => j.elections);
export const cartographies = () => get('data/cartografias.json').then(j => j.cartografias).catch(() => []);   // sin registro: rutas antiguas
// Carga los metadatos (convocatorias + cartografías) en js/convocatorias.js y devuelve la lista de convocatorias
export const init = async () => { const [els, cartos] = await Promise.all([elections(), cartographies()]); C.register(els, cartos); return els; };
export const index = e => get(`data/${e}/index.json`);          // [cumun, nombre, provincia, estado(2=mapa,1=pequeño,0=sin datos)]
export const validation = e => get(`data/${e}/validation.json`);
// Geometría de una provincia: compartida por cartografía; si no está disponible, la de la convocatoria (formato anterior)
export const geometry = async (e, p) => {
  const c = C.cartoOf(e);
  if (C.cartoReady(c)) { try { return await get(`data/geo/${c}/${p}.json`); } catch (x) { /* respaldo: ruta anterior */ } }
  return get(`data/${e}/geo/${p}.json`);
};
export const province = async (e, p) => { const [res, geo] = await Promise.all([get(`data/${e}/res/${p}.json`), geometry(e, p)]); return { res, geo }; };
export const results = (e, p) => get(`data/${e}/res/${p}.json`);   // solo resultados (sin geometría): para comparar con otra convocatoria
// Tabla de correspondencia de secciones entre la convocatoria vista y otra (pipeline/build_comparability.py).
// Devuelve { table, oldSide } con oldSide = true si la convocatoria vista está en el lado ANTIGUO de la tabla.
//  · Misma cartografía: correspondencia directa por código (table = IDENTITY; misma sección, IoU 1).
//  · Cartografías distintas: data/comparabilidad/<antigua>__<reciente>/<prov>.json (orden de data/cartografias.json).
//  · Sin metadatos o sin esa tabla: ruta anterior por convocatoria. Si tampoco existe: table = null (la app lo indica; no se inventa).
export const IDENTITY = Object.freeze({ __identidad: true });
export async function comparabilityFor(view, other, p) {
  const ca = C.cartoOf(view), cb = C.cartoOf(other);
  if (ca && cb && ca === cb) return { table: IDENTITY, oldSide: C.byDate(view, other) <= 0, same: true };
  if (ca && cb) {
    const [o, n] = C.cartoPair(ca, cb), t = await get(`data/comparabilidad/${o}__${n}/${p}.json`).catch(() => null);
    if (t) return { table: t, oldSide: o === ca };
  }
  const [a, b] = C.pairOf(view, other), t = await get(`data/comparabilidad/${a}__${b}/${p}.json`).catch(() => null);
  return { table: t, oldSide: a === view };
}
// Formato anterior (a = antigua, b = reciente): solo la tabla
export const comparability = (a, b, p) => comparabilityFor(a, b, p).then(r => r.table);
// v20 · Socioeconómica: renta por año (data/renta/<año>/<prov>.json, pipeline/build_renta.py). Sin índice o sin fichero: null
// (la app dice que los datos no están generados; nunca se sustituyen por los de otro año).
export const rentaIndex = () => get('data/renta/index.json').catch(() => null);
export const renta = (year, p) => get(`data/renta/${year}/${p}.json`).catch(() => null);
// Socioeconómica · educación (data/educacion/<año>/<prov>.json, pipeline/build_educacion.py): { s: secciones, m: filas municipales del INE }.
// Sin índice o sin fichero: null (la app dice que los datos no están generados; nunca se sustituyen por los de otro año).
export const educacionIndex = () => get('data/educacion/index.json').catch(() => null);
export const educacion = (year, p) => get(`data/educacion/${year}/${p}.json`).catch(() => null);
