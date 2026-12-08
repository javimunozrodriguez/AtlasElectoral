// Agrupaciones ideológicas configurables, guardadas en localStorage (por navegador). Sin clasificación predeterminada: todo lo decide el usuario.
// Desde v9 la asignación se guarda POR CONVOCATORIA: dentro de una misma convocatoria la candidatura se identifica por sus siglas
// (se recuerda al cambiar de municipio), pero no se traslada a otros años: no se asumen equivalencias entre convocatorias.
export const DEFAULT_GROUPS = [{ id: 'izq', name: 'Izquierdas' }, { id: 'der', name: 'Derechas' }, { id: 'na', name: 'No alineadas' }];
export const KEY = 'atlas-electoral.agrupaciones.v2';
export const KEY_V1 = 'atlas-electoral.agrupaciones.v1';   // formato anterior (solo 2023): se migra a municipales-2023 sin borrarlo
export const safeStorage = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } };
export function createStore(storage = safeStorage(), election = 'municipales-2023') {
  let st = { byElection: {} }, cur = election;
  try { const j = JSON.parse(storage?.getItem(KEY) || 'null'); if (j && typeof j.byElection === 'object') st = j; } catch (e) { /* datos corruptos: se ignoran */ }
  if (!Object.keys(st.byElection).length) {
    try { const v1 = JSON.parse(storage?.getItem(KEY_V1) || 'null'); if (v1 && typeof v1.assign === 'object' && Object.keys(v1.assign).length) st.byElection['municipales-2023'] = { ...v1.assign }; } catch (e) { /* ignorar */ }
  }
  const save = () => { try { storage?.setItem(KEY, JSON.stringify(st)); } catch (e) { /* almacenamiento no disponible */ } };
  const A = () => st.byElection[cur] ??= {};
  return {
    groups: () => DEFAULT_GROUPS, groupOf: s => (st.byElection[cur] || {})[s] || null,
    setElection(e) { cur = e; }, election: () => cur,
    set(siglas, g) { g ? A()[siglas] = g : delete A()[siglas]; save(); },   // una candidatura pertenece como máximo a una agrupación
    clear() { st.byElection[cur] = {}; save(); },
  };
}
