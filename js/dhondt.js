// Reparto de concejales por D'Hondt con barrera del 5 % (LOREG arts. 163.1 y 180). Funciones puras, aritmética entera.
// cands: [{cod, votos}]; validos = candidaturas + blancos (sin nulos); N = concejales a elegir.
export const BARRERA = 5;
export const umbralVotos = validos => Math.floor((validos * BARRERA + 99) / 100);   // ceil(5 % de válidos)
export const cumple = (votos, validos) => votos > 0 && votos * 100 >= BARRERA * validos;   // "al menos el 5 %"

export function distribute(cands, validos, N) {
  const eligible = [], excluded = [];
  for (const c of cands) (cumple(c.votos, validos) ? eligible : excluded).push({ ...c, pct: validos > 0 ? c.votos / validos * 100 : null });
  const q = [];
  for (const c of eligible) for (let k = 1; k <= N; k++) q.push({ cod: c.cod, k, v: c.votos });
  // mayor cociente (comparación cruzada exacta); empate de cocientes -> más votos totales (art. 163.1 d)
  q.sort((a, b) => (b.v * a.k - a.v * b.k) || (b.v - a.v));
  const win = q.slice(0, N), seats = {}; for (const c of eligible) seats[c.cod] = 0; for (const w of win) seats[w.cod]++;
  const last = win[N - 1] || null, nextLoser = q[N] || null; let tie = null;
  if (last && nextLoser && last.v * nextLoser.k === nextLoser.v * last.k) tie = { a: last, b: nextLoser, sorteo: last.v === nextLoser.v };  // sorteo = igualdad total de votos
  for (const c of eligible) c.seats = seats[c.cod];
  return { eligible, excluded, seats, win, last, nextLoser, tie, validos, N, umbral: umbralVotos(validos) };
}
export const nextQuotient = (c, seats) => ({ k: seats + 1, v: c.votos, q: c.votos / (seats + 1) });

// Reparto hipotético: la candidatura `cod` obtiene `extra` votos más (válidos adicionales; se recalcula la barrera con el nuevo total).
export function simulate(cands, validos, N, cod, extra) {
  return distribute(cands.map(c => c.cod === cod ? { ...c, votos: c.votos + extra } : c), validos + extra, N);
}
// Mínimo de votos adicionales (enteros) para que `cod` obtenga un concejal más. Búsqueda exacta sobre el propio reparto (incluye barrera y desempates).
export function votesNeeded(cands, validos, N, cod) {
  const base = distribute(cands, validos, N), s0 = base.seats[cod] || 0;
  if (s0 >= N) return null;
  // Solo cuenta el concejal si es seguro: un escaño que dependa de un sorteo (mismo cociente y mismos votos) no se considera conseguido.
  const gets = x => { const r = simulate(cands, validos, N, cod, x), t = r.tie; return (r.seats[cod] || 0) > s0 && !(t && t.sorteo && (t.a.cod === cod || t.b.cod === cod)); };
  let hi = 1; while (!gets(hi)) { hi *= 2; if (hi > 1e9) return null; }
  let lo = 0; while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); gets(m) ? hi = m : lo = m; }
  const sim = simulate(cands, validos, N, cod, hi);
  const lost = Object.keys(base.seats).filter(k => k !== cod && (base.seats[k] || 0) > (sim.seats[k] || 0));
  return { x: hi, base, sim, lost, gained: lost.length || Object.keys(sim.seats).some(k => k !== cod && (sim.seats[k] || 0) < (base.seats[k] || 0)) };
}
// Fórmula directa (solo explicativa): x mínimo para que (v+x)/(s+1) supere el cociente del último concejal L = vL/kL.
export function formulaX(c, seats, last) {
  if (!last || last.cod === c.cod) return null;
  const need = last.v * (seats + 1);                       // (v+x)*kL > vL*(s+1)
  let x = Math.floor(need / last.k) - c.votos + 1;
  if ((c.votos + x - 1) * last.k === need && c.votos + x - 1 > last.v) x -= 1;   // igualdad de cocientes con más votos que L gana
  return Math.max(x, 0);
}

// ================= Competitividad, coste del siguiente concejal, simulación por tramos y mayorías =================
export const mayoria = N => Math.floor(N / 2) + 1;   // mayoría absoluta del pleno
const keys = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])];
const sameSeats = (a, b) => keys(a, b).every(c => (a[c] || 0) === (b[c] || 0));
const seatDiff = (a, b) => keys(a, b).filter(c => (a[c] || 0) !== (b[c] || 0)).map(c => ({ cod: c, from: a[c] || 0, to: b[c] || 0 }));

// Votos que una candidatura con concejales podría perder antes de perder (o quedar a sorteo) su último concejal.
// Se recalcula el reparto completo restando votos (también baja el total de válidos y se vuelve a comprobar la barrera).
export function votesToLose(cands, validos, N, cod) {
  const c = cands.find(k => k.cod === cod), s0 = distribute(cands, validos, N).seats[cod] || 0;
  if (!c || s0 === 0) return null;
  const lost = x => { const r = simulate(cands, validos, N, cod, -x), t = r.tie; return (r.seats[cod] || 0) < s0 || !!(t && t.sorteo && (t.a.cod === cod || t.b.cod === cod)); };
  let lo = 0, hi = c.votos; if (!lost(hi)) return null;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; lost(m) ? hi = m : lo = m; }
  const base = distribute(cands, validos, N).seats, sim = simulate(cands, validos, N, cod, -hi);
  return { x: hi, sim, gained: Object.keys(sim.seats).filter(k => k !== cod && (sim.seats[k] || 0) > (base[k] || 0)), sorteo: (sim.seats[cod] || 0) >= s0 };
}

// Tramos de la simulación: para votos adicionales crecientes (1..maxExtra) devuelve cada punto en que cambia el reparto completo.
// Entre dos cambios de la barrera del 5 % la elegibilidad es fija y el reparto D'Hondt es monótono (la candidatura solo gana concejales
// y el resto solo pierde), así que cada ganancia se localiza por búsqueda binaria; en cada cambio de barrera se revisa el reparto completo.
export function timeline(cands, validos, N, cod, maxExtra, maxEvents = 15) {
  const c0 = cands.find(c => c.cod === cod); if (!c0 || maxExtra < 1) return [];
  const v = c0.votos, seatsAt = y => simulate(cands, validos, N, cod, y).seats, own = y => seatsAt(y)[cod] || 0;
  const cuts = new Set();   // valores de x en los que cambia la lista de candidaturas elegibles
  if (!cumple(v, validos)) cuts.add(Math.ceil((BARRERA * validos - 100 * v) / (100 - BARRERA)));
  for (const o of cands) if (o.cod !== cod && cumple(o.votos, validos)) cuts.add(20 * o.votos - validos + 1);
  const bounds = [...cuts].filter(x => x >= 1 && x <= maxExtra).sort((a, b) => a - b), out = [];
  let prev = distribute(cands, validos, N).seats, x = 0;
  const push = (y, s) => { out.push({ x: y, seats: s, changes: seatDiff(prev, s), tie: simulate(cands, validos, N, cod, y).tie }); prev = s; };
  const firstGain = (from, upper, s0) => {   // mínimo y en [from, upper] con más concejales que s0
    if (from > upper || own(upper) <= s0) return null; let lo = from - 1, hi = upper; while (hi - lo > 1) { const m = (lo + hi) >> 1; own(m) > s0 ? hi = m : lo = m; } return hi; };
  for (let i = 0; i <= bounds.length && out.length < maxEvents; i++) {
    const upper = (i < bounds.length ? bounds[i] - 1 : maxExtra);
    for (let y; out.length < maxEvents && (y = firstGain(x + 1, upper, prev[cod] || 0)) != null;) { push(y, seatsAt(y)); x = y; }
    if (i < bounds.length && out.length < maxEvents) { x = bounds[i]; const s = seatsAt(x); if (!sameSeats(prev, s)) push(x, s); }
  }
  return out;
}

// Combinaciones MATEMÁTICAS mínimas de candidaturas cuyos concejales suman mayoría absoluta (no son acuerdos políticos).
export function majorities(list, N) {
  const M = mayoria(N), reps = list.filter(s => s.seats > 0).sort((a, b) => b.seats - a.seats), n = reps.length;
  const singles = reps.filter(s => s.seats >= M), combos = [];
  if (n <= 16) for (let mask = 1; mask < (1 << n); mask++) {
    const m = []; let sum = 0; for (let i = 0; i < n; i++) if (mask & (1 << i)) { m.push(reps[i]); sum += reps[i].seats; }
    if (m.length >= 2 && sum >= M && m.every(x => sum - x.seats < M)) combos.push({ members: m, seats: sum });
  }
  combos.sort((a, b) => a.members.length - b.members.length || b.seats - a.seats);
  return { M, singles, combos, skipped: n > 16 };
}

// Análisis completo del municipio (cands: [{cod, votos, conc}] con concejales OFICIALES en conc)
export function analysis(cands, validos, N) {
  const base = distribute(cands, validos, N), L = base.last, sorted = [...cands].sort((a, b) => b.votos - a.votos);
  const rows = sorted.map(c => { const s = base.seats[c.cod] || 0, elig = base.eligible.some(e => e.cod === c.cod), need = votesNeeded(cands, validos, N, c.cod);
    return { ...c, pct: validos > 0 ? c.votos / validos * 100 : null, calc: s, elig, next: elig ? nextQuotient(c, s) : null, need: need ? need.x : null, displaced: need ? need.lost : [], margin: s > 0 ? votesToLose(cands, validos, N, c.cod) : null }; });
  const closest = rows.filter(r => r.need != null).sort((a, b) => a.need - b.need).slice(0, 5);
  const narrow = rows.filter(r => r.margin).sort((a, b) => a.margin.x - b.margin.x).slice(0, 5);
  return { base, L, rows, closest, narrow, maj: majorities(cands.map(c => ({ cod: c.cod, seats: c.conc })), N) };
}
