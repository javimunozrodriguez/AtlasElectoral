// Diagnóstico: cálculos puros (sin DOM). Un único cálculo alimenta las tablas, el mapa y la síntesis.
// Criterios (todos explícitos y documentados en la interfaz):
//  · Situación municipal = totales oficiales del municipio (ficheros 05/06), igual que la tabla de Resultados.
//  · Análisis territorial = suma de las mesas por sección (igual que el mapa, Fortaleza y Cruces). % siempre sobre votos válidos.
//  · Las secciones sin votos válidos se excluyen (nunca cuentan como 0 votos).
//  · Fortalezas y debilidades: desviación de cada sección respecto a la media municipal, medida en desviaciones típicas
//    (ponderadas por los votos válidos de cada sección). Destacada = al menos CRIT.z desviaciones típicas.
//  · Nada de concejales, D'Hondt ni barreras: eso vive solo en «Concejales».
//  · Proximidad electoral = cercanía de porcentajes. No se interpreta como transferencia de votos.
import { totals, pct, votesOf, resultRows } from './calc.js?v=21';
import { profile } from './territorio.js?v=21';
import { regression } from './cruce.js?v=21';
import { analyzeVR } from './votorenta.js?v=21';
import { analyzeVE, IND_TXT } from './votoeducacion.js?v=21';

// Umbrales y convenciones (un único lugar). z: desviaciones típicas; thr: puntos porcentuales (ajustable por el usuario);
// rMod / rFuerte: convención de Cohen para |r|; minSecs: por debajo, los indicadores territoriales se marcan como poco fiables.
export const CRIT = { z: 1, thr: 5, rMod: 0.3, rFuerte: 0.5, minSecs: 10 };
export const CATS = { fd: 'Fortaleza destacada', enc: 'Por encima de la media', med: 'En la media', deb: 'Por debajo de la media', dd: 'Debilidad destacada' };
export const distOf = id => id.slice(5, 7);
const sq = x => x * x;

// ---------------------------------------------------------------- 1 · Situación electoral (totales oficiales)
// groupOf(siglas) -> id de agrupación o null (Ideología del usuario); groups: [{id, name}]
export function situacion(m, cands, cod, groupOf, groups) {
  const rows = resultRows(m, cands), validos = m.t[3] + m.t[1], i = rows.findIndex(r => r.cod === cod);
  if (i < 0) return { na: true };
  const sel = rows[i], others = rows.filter(r => r.cod !== cod).map(r => ({ ...r, dv: sel.votos - r.votos, dp: sel.pct - r.pct }));
  const rank = rows.filter(r => r.votos > sel.votos).length + 1, tied = rows.filter(r => r.cod !== cod && r.votos === sel.votos).length;
  const blocks = groups.map(g => { const ms = rows.filter(r => groupOf(r.siglas) === g.id); const v = ms.reduce((a, r) => a + r.votos, 0); return { id: g.id, name: g.name, n: ms.length, votos: v, pct: pct(v, validos), members: ms }; });
  const gid = groupOf(sel.siglas), b = gid ? blocks.find(x => x.id === gid) : null;
  const bloque = b ? { ...b, share: b.votos > 0 ? sel.votos / b.votos * 100 : null, rank: b.members.filter(r => r.votos > sel.votos).length + 1 } : null;
  return { na: false, rows, sel, rank, tied, n: rows.length, validos, above: i > 0 ? others.find(r => r.cod === rows[i - 1].cod) : null,
    below: i < rows.length - 1 ? others.find(r => r.cod === rows[i + 1].cod) : null, others, blocks, bloque, assigned: blocks.some(x => x.n > 0) };
}

// ---------------------------------------------------------------- 2 · Fortalezas y debilidades (secciones)
// Media municipal pm = V/BV (votos de la candidatura ÷ válidos, suma de secciones) = media de los % de sección ponderada por sus válidos.
// sd = desviación típica ponderada de los % de sección alrededor de pm. z = (p − pm) / sd.
export function secciones(secs, cods, crit = CRIT) {
  const P = profile(secs, cods), pm = P.pctMuni, rows = [];
  if (!P.n) return { P, pm, sd: null, cv: null, rows, n: 0, counts: {}, na: 'No hay secciones con votos válidos.' };
  const sd = P.BV > 0 ? Math.sqrt(P.rows.reduce((a, r) => a + r.validos * sq(r.pct - pm), 0) / P.BV) : null;
  const counts = { fd: 0, enc: 0, med: 0, deb: 0, dd: 0 };
  for (const r of P.rows) {
    const cmp = r.v * P.BV - r.validos * P.V;   // signo exacto con enteros: > 0 por encima de la media
    const d = r.pct - pm, z = sd > 0 ? d / sd : 0;
    const cat = P.V === 0 ? null : cmp === 0 || sd === 0 ? 'med' : cmp > 0 ? (z >= crit.z ? 'fd' : 'enc') : (z <= -crit.z ? 'dd' : 'deb');
    if (cat) counts[cat]++;
    rows.push({ id: r.id, dist: distOf(r.id), v: r.v, validos: r.validos, pct: r.pct, d, z, idx: r.idx, peso: r.peso, cat, elect: r.validos / P.BV * 100 });
  }
  const byPct = (a, b) => b.pct - a.pct || (a.id < b.id ? -1 : 1);
  return { P, pm, sd, cv: pm > 0 ? sd / pm : null, rows, n: rows.length, counts, na: P.V === 0 ? 'La candidatura no obtiene votos en las secciones del municipio.' : null,
    fuertes: rows.filter(r => r.cat === 'fd').sort(byPct), debiles: rows.filter(r => r.cat === 'dd').sort((a, b) => -byPct(a, b)),
    encima: rows.filter(r => r.cat === 'fd' || r.cat === 'enc').length, debajo: rows.filter(r => r.cat === 'dd' || r.cat === 'deb').length, caution: rows.length < crit.minSecs };
}

// ---------------------------------------------------------------- 3 · Implantación territorial
// Número mínimo de secciones que reúnen al menos la mitad de una cantidad (ordenadas de mayor a menor)
export function halfCount(values) {
  const v = values.filter(x => x > 0).sort((a, b) => b - a), T = v.reduce((a, b) => a + b, 0); if (!T) return null;
  let acc = 0; for (let i = 0; i < v.length; i++) { acc += v[i]; if (acc * 2 >= T) return i + 1; } return v.length;
}
const cvOf = (secs, cods) => { const P = profile(secs, cods); if (!P.V || !P.BV) return null; const pm = P.pctMuni; return Math.sqrt(P.rows.reduce((a, r) => a + r.validos * sq(r.pct - pm), 0) / P.BV) / pm; };
export function implantacion(secs, offCods, cod, SX) {
  const P = SX.P, rows = SX.rows; if (!P.V) return { na: true };
  // Homogeneidad (porcentajes): coeficiente de variación de la candidatura frente al de las demás del municipio
  const cvs = offCods.map(c => ({ cod: c, cv: c === cod ? SX.cv : cvOf(secs, [c]) })).filter(x => x.cv != null);
  const moreHomog = cvs.filter(x => x.cod !== cod && x.cv > SX.cv).length;   // candidaturas con un voto MENOS homogéneo
  // Volumen: secciones que reúnen la mitad de sus votos frente a las que reúnen la mitad de los votos válidos
  const half = halfCount(rows.map(r => r.v)), halfRef = halfCount(rows.map(r => r.validos));
  // Distritos (agregación de secciones por el código de distrito; suma de votos, nunca de porcentajes)
  const dm = new Map(); for (const r of rows) { const d = dm.get(r.dist) || { dist: r.dist, v: 0, validos: 0, n: 0 }; d.v += r.v; d.validos += r.validos; d.n++; dm.set(r.dist, d); }
  const dists = [...dm.values()].map(d => ({ ...d, pct: d.v / d.validos * 100, d: d.v / d.validos * 100 - SX.pm, peso: d.v / P.V * 100, elect: d.validos / P.BV * 100 })).sort((a, b) => a.dist < b.dist ? -1 : 1);
  const topVol = [...rows].sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1)).slice(0, 5), topPct = [...rows].sort((a, b) => b.pct - a.pct || (a.id < b.id ? -1 : 1)).slice(0, 5);
  const overlap = topVol.filter(r => topPct.some(q => q.id === r.id)).length;
  return { na: false, cv: SX.cv, nCands: cvs.length, moreHomog, lessHomog: cvs.length - 1 - moreHomog, half, halfRef, n: rows.length, hhi: P.hhi, hhiRef: P.hhiRef, hhiRel: P.hhiRel, top5: P.top5, dists, topVol, topPct, overlap };
}

// ---------------------------------------------------------------- 4 · Competitividad electoral (sin concejales)
// Posición de la candidatura en cada sección (1 = la más votada; los empates comparten puesto)
export function sectionRanks(secs, offCods, cod) {
  const out = {}, dist = {};
  for (const [id, s] of Object.entries(secs)) {
    if (totals(s).validos <= 0) continue; const v = s[4][cod] || 0;
    const rk = offCods.filter(c => c !== cod && (s[4][c] || 0) > v).length + 1; out[id] = rk; dist[rk] = (dist[rk] || 0) + 1;
  }
  return { byId: out, dist };
}
// Diferencias por sección entre la candidatura y otra (puntos de % s/ válidos). thr = margen de proximidad (puntos).
export function rivalRows(secs, cod, rival, crit = CRIT, thr = crit.thr) {
  const rows = []; let V = 0, R = 0, BV = 0;
  for (const [id, s] of Object.entries(secs)) {
    const t = totals(s); if (t.validos <= 0) continue; const a = s[4][cod] || 0, b = s[4][rival] || 0; V += a; R += b; BV += t.validos;
    rows.push({ id, dist: distOf(id), validos: t.validos, pc: a / t.validos * 100, pr: b / t.validos * 100, d: (a - b) / t.validos * 100 });
  }
  const dm = BV > 0 ? (V - R) / BV * 100 : null, sd = BV > 0 ? Math.sqrt(rows.reduce((a, r) => a + r.validos * sq(r.d - dm), 0) / BV) : null;
  for (const r of rows) { r.z = sd > 0 ? (r.d - dm) / sd : 0; r.near = Math.abs(r.d) <= thr; r.rivalMuchAhead = r.d < 0 && r.z <= -crit.z; }
  const byAbs = (a, b) => Math.abs(a.d) - Math.abs(b.d) || (a.id < b.id ? -1 : 1);
  return { rows, dm, sd, n: rows.length, ahead: rows.filter(r => r.d > 0).length, behind: rows.filter(r => r.d < 0).length, tie: rows.filter(r => r.d === 0).length,
    near: rows.filter(r => r.near).sort(byAbs), muchAhead: rows.filter(r => r.rivalMuchAhead).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1)) };
}
export function competencia(secs, m, cands, cod, SIT, rival, thr = CRIT.thr, crit = CRIT) {
  const offCods = Object.keys(m.off || {}).filter(c => c !== cod);
  const dist = [...SIT.others].sort((a, b) => Math.abs(a.dp) - Math.abs(b.dp) || b.votos - a.votos);
  // Proximidad territorial: en cuántas secciones cada candidatura queda inmediatamente por delante o por detrás (competidora directa en la sección)
  const adj = Object.fromEntries(offCods.map(c => [c, { cod: c, siglas: cands[c] || c, above: 0, below: 0, gapA: 0, gapB: 0 }])); let nSec = 0;
  for (const s of Object.values(secs)) {
    const t = totals(s); if (t.validos <= 0) continue; nSec++; const own = s[4][cod] || 0; let up = Infinity, dn = -1;
    for (const c of offCods) { const v = s[4][c] || 0; if (v > own && v < up) up = v; if (v < own && v > dn) dn = v; }
    for (const c of offCods) { const v = s[4][c] || 0; if (v === up) { adj[c].above++; adj[c].gapA += (v - own) / t.validos * 100; } if (v === dn) { adj[c].below++; adj[c].gapB += (own - v) / t.validos * 100; } }
  }
  const terr = Object.values(adj).map(a => ({ ...a, adj: a.above + a.below, n: nSec, gapA: a.above ? a.gapA / a.above : null, gapB: a.below ? a.gapB / a.below : null }))
    .filter(a => a.adj > 0).sort((a, b) => b.adj - a.adj || (a.siglas < b.siglas ? -1 : 1));
  const rv = rival && offCods.includes(rival) ? rival : dist[0]?.cod || null;
  const ranks = sectionRanks(secs, Object.keys(m.off || {}), cod);
  // Secciones donde la candidatura queda más lejos de la más votada (otra candidatura)
  const lead = [];
  for (const [id, s] of Object.entries(secs)) {
    const t = totals(s); if (t.validos <= 0) continue; let best = null, bv = -1;
    for (const c of offCods) { const v = s[4][c] || 0; if (v > bv) { bv = v; best = c; } }
    const own = s[4][cod] || 0; if (best && bv > own) lead.push({ id, leader: best, siglas: cands[best] || best, gap: (bv - own) / t.validos * 100, pl: bv / t.validos * 100, pc: own / t.validos * 100 });
  }
  lead.sort((a, b) => b.gap - a.gap || (a.id < b.id ? -1 : 1));
  return { dist, nearest: dist[0] || null, closeMuni: [SIT.above, SIT.below].filter(r => r && Math.abs(r.dp) <= thr), terr, rival: rv, R: rv ? rivalRows(secs, cod, rv, crit, thr) : null, ranks, lead, thr };
}

// ---------------------------------------------------------------- 5 · Participación y % de voto (para la síntesis; mismo cálculo que Cruces)
export function partAssoc(secs, cods) {
  const xs = [], ys = [];
  for (const s of Object.values(secs)) { const t = totals(s); if (t.censo <= 0 || t.validos <= 0) continue; xs.push(t.part); ys.push(votesOf(s, cods) / t.validos * 100); }
  return regression(xs, ys);
}
export const strength = (r, crit = CRIT) => r == null ? null : Math.abs(r) >= crit.rFuerte ? 'fuerte' : Math.abs(r) >= crit.rMod ? 'moderada' : Math.abs(r) >= 0.1 ? 'débil' : 'prácticamente nula';

// ---------------------------------------------------------------- 6 · Síntesis: reglas transparentes. Cada bloque separa datos observados, indicadores e interpretación.
const fp = (v, d = 1) => v == null ? '—' : v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const fn = v => Math.round(v).toLocaleString('es-ES');
const ord = n => n + '.ª';
export function sintesis(D, crit = CRIT) {
  const { SIT, SX, IMP, COMP, PA, VR, VE, m, secLabel, name } = D, out = [], att = [];
  if (SIT.na) return { items: [], att: [] };
  const s = SIT.sel;
  // ¿Posición?
  { const obs = [`${fn(s.votos)} votos (${fp(s.pct, 2)} % de los votos válidos). Candidaturas en el municipio: ${SIT.n}.`], ind = [`Posición: ${ord(SIT.rank)} de ${SIT.n}${SIT.tied ? ' (empatada en votos)' : ''}.`], it = [];
    if (SIT.above) ind.push(`Distancia a la candidatura inmediatamente superior (${SIT.above.siglas}): ${fp(-SIT.above.dp, 2)} puntos (${fn(-SIT.above.dv)} votos).`);
    if (SIT.below) ind.push(`Ventaja sobre la inmediatamente inferior (${SIT.below.siglas}): ${fp(SIT.below.dp, 2)} puntos (${fn(SIT.below.dv)} votos).`);
    it.push(SIT.rank === 1 ? `Es la candidatura más votada del municipio${SIT.below ? `, con ${fp(SIT.below.dp, 2)} puntos de ventaja sobre la segunda` : ''}.` : `Es la ${ord(SIT.rank)} fuerza en votos; para alcanzar a ${SIT.above.siglas} le faltan ${fp(-SIT.above.dp, 2)} puntos.`);
    if (SIT.bloque) { ind.push(`Peso en su bloque (${SIT.bloque.name}): ${fp(SIT.bloque.share, 1)} % de los votos del bloque; ${ord(SIT.bloque.rank)} de ${SIT.bloque.n}.`);
      it.push(SIT.bloque.rank === 1 ? `Es la candidatura principal de su bloque según tu clasificación de Ideología.` : `Dentro de su bloque, según tu clasificación de Ideología, no es la candidatura principal.`); }
    out.push({ id: 'posicion', q: '¿Cuál es la posición electoral de la candidatura?', obs, ind, it });
  }
  if (SX.na || !SX.n) { att.push(SX.na || 'Sin secciones con datos.'); return { items: out, att }; }
  // ¿Fortalezas?
  const top = (list, k) => list.slice(0, k).map(r => `${secLabel(r.id)} (${fp(r.pct)} %)`).join('; ');
  out.push({ id: 'fortalezas', q: '¿Dónde presenta sus principales fortalezas?', obs: [`Media municipal (suma de secciones): ${fp(SX.pm, 2)} %. Rango por sección: ${fp(Math.min(...SX.rows.map(r => r.pct)))} % – ${fp(Math.max(...SX.rows.map(r => r.pct)))} %.`],
    ind: [`Fortaleza destacada (≥ +${crit.z} desviación típica, ${fp(SX.sd, 2)} puntos): ${SX.counts.fd} de ${SX.n} secciones.`, `Por encima de su media: ${SX.encima} secciones.`],
    it: [SX.fuertes.length ? `Sus resultados más destacados por arriba se dan en: ${top(SX.fuertes, 5)}${SX.fuertes.length > 5 ? ` y ${SX.fuertes.length - 5} más` : ''}.` : 'Ninguna sección se separa de la media al menos una desviación típica por arriba: no hay fortalezas destacadas.'] });
  // ¿Debilidades?
  out.push({ id: 'debilidades', q: '¿Dónde tiene sus principales debilidades?', obs: [`Secciones por debajo de su media municipal: ${SX.debajo} de ${SX.n}.`],
    ind: [`Debilidad destacada (≤ −${crit.z} desviación típica): ${SX.counts.dd} secciones.`],
    it: [SX.debiles.length ? `Sus resultados más destacados por abajo se dan en: ${top(SX.debiles, 5)}${SX.debiles.length > 5 ? ` y ${SX.debiles.length - 5} más` : ''}.` : 'Ninguna sección se separa de la media al menos una desviación típica por abajo: no hay debilidades destacadas.'] });
  // ¿Distribución?
  if (!IMP.na) {
    const it = [`En porcentaje, su voto es ${IMP.lessHomog === 0 && IMP.nCands > 1 ? 'el más homogéneo' : IMP.moreHomog === 0 && IMP.nCands > 1 ? 'el menos homogéneo' : `más homogéneo que el de ${IMP.moreHomog} de las otras ${IMP.nCands - 1} candidaturas`} del municipio.`];
    if (IMP.half != null && IMP.halfRef != null) it.push(IMP.half < IMP.halfRef ? `En volumen, sus votos están más concentrados que el conjunto del electorado: la mitad de sus votos procede de ${IMP.half} secciones, cuando la mitad de los votos válidos procede de ${IMP.halfRef}.` : IMP.half > IMP.halfRef ? `En volumen, sus votos están más repartidos que el conjunto del electorado: la mitad de sus votos procede de ${IMP.half} secciones (${IMP.halfRef} para el conjunto de votos válidos).` : `En volumen, sus votos se reparten como el conjunto del electorado (la mitad procede de ${IMP.half} secciones en ambos casos).`);
    out.push({ id: 'distribucion', q: '¿Cómo está distribuido territorialmente su voto?', obs: [`Secciones analizadas: ${IMP.n}. Distritos: ${IMP.dists.length}.`],
      ind: [`Coeficiente de variación de su % por sección: ${fp(IMP.cv, 2)}.`, `HHI relativo (concentración del volumen frente al electorado): ${fp(IMP.hhiRel, 2)}.`, `Secciones que reúnen la mitad de sus votos: ${IMP.half ?? '—'} (referencia, votos válidos: ${IMP.halfRef ?? '—'}).`], it });
  }
  // ¿Proximidad?
  if (COMP && COMP.nearest) {
    const n = COMP.nearest, t = COMP.terr[0];
    out.push({ id: 'proximidad', q: '¿Con qué candidaturas presenta mayor proximidad electoral?', obs: [`Candidatura con el porcentaje municipal más cercano: ${n.siglas} (${fp(n.pct, 2)} % frente a ${fp(s.pct, 2)} %).`],
      ind: [`Diferencia municipal con ${n.siglas}: ${fp(Math.abs(n.dp), 2)} puntos (${fn(Math.abs(n.dv))} votos).`, t ? `Competidora directa más frecuente en las secciones (inmediatamente por delante o por detrás): ${t.siglas}, en ${t.adj} de ${t.n} secciones.` : ''].filter(Boolean),
      it: [`${COMP.closeMuni.length ? `De las candidaturas inmediatamente por delante y por detrás en el municipio, ${COMP.closeMuni.map(r => r.siglas).join(' y ')} ${COMP.closeMuni.length > 1 ? 'están' : 'está'} a ${fp(COMP.thr, 0)} puntos o menos.` : `Las candidaturas inmediatamente por delante y por detrás están a más de ${fp(COMP.thr, 0)} puntos a escala municipal.`} Proximidad de porcentajes no significa intercambio de votos: los datos agregados no permiten conocer el comportamiento individual.`] });
  }
  // ¿Renta y voto? (v20, Diagnóstico › Voto y renta): misma conclusión, en versión breve
  if (VR) {
    const fpe = v => Math.round(v).toLocaleString('es-ES') + ' €';
    out.push({ id: 'renta', q: '¿Cómo se relaciona su voto con la renta de las secciones?',
      obs: VR.year ? [`Renta neta media por persona de ${VR.year} (INE). Secciones con renta válida y resultados: ${VR.n} (${VR.nP} con cautela). Sin renta válida: ${VR.fuera.N + VR.fuera.A + VR.fuera.S + VR.fuera.X}.`] : ['Esta convocatoria no tiene datos de renta.'],
      ind: VR.na ? [] : [`r de Pearson = ${fp(VR.r, 2)} (relación ${VR.strength}). Tercio de menor renta (hasta ${fpe(VR.low.max)}): ${fp(VR.low.pct)} %; tercio de mayor renta (desde ${fpe(VR.high.min)}): ${fp(VR.high.pct)} %.`],
      it: [VR.short + (VR.na ? '' : ' Es una asociación entre secciones, no entre personas.')] });
  }
  // ¿Nivel educativo y voto? (Diagnóstico › Voto y educación): misma conclusión, en versión breve, para el indicador elegido
  if (VE) {
    const nd = VE.fuera.N + VE.fuera.S + VE.fuera.X;
    out.push({ id: 'educacion', q: '¿Cómo se relaciona su voto con el nivel educativo de las secciones?',
      obs: VE.year ? [`${VE.indNombre} (% de la población de 15 y más años), INE, 1/1/${VE.year}. Secciones con dato educativo y resultados: ${VE.n}${VE.nP ? ` (${VE.nP} con cautela)` : ''}. Sin dato educativo: ${nd}.`] : ['Esta convocatoria no tiene datos educativos (solo hay datos de 2023).'],
      ind: VE.na ? [] : [`r de Pearson = ${fp(VE.r, 2)} (relación ${VE.strength}). Tercio con ${IND_TXT[VE.ind].lo} (hasta ${fp(VE.low.max)} %): ${fp(VE.low.pct)} %; tercio con ${IND_TXT[VE.ind].hi} (desde ${fp(VE.high.min)} %): ${fp(VE.high.pct)} %.`],
      it: [VE.short + (VE.na ? '' : ' Es una asociación entre secciones, no entre personas, y no indica causa.')] });
  }
  // ¿Qué mirar con más detalle?
  if (m.diff) att.push('Los totales oficiales del municipio (fichero 05) no coinciden con la suma de sus mesas: la situación municipal usa los oficiales y el análisis territorial, la suma de mesas.');
  if (m.al) att.push('Advertencia de alineación territorial (2007): la cartografía de este municipio no coincide con la de 2011.');
  if (SX.caution) att.push(`Solo hay ${SX.n} secciones con datos: los indicadores territoriales son poco fiables con menos de ${crit.minSecs}.`);
  const nSec = SX.n, fdLow = SX.rows.filter(r => r.cat === 'fd' && r.elect < 100 / nSec), ddBig = SX.rows.filter(r => r.cat === 'dd' && r.elect > 100 / nSec);
  if (fdLow.length) att.push(`${fdLow.length} de sus ${SX.counts.fd} secciones con fortaleza destacada tienen menos votos válidos que la sección media: su peso en el total es limitado (aportan el ${fp(fdLow.reduce((a, r) => a + r.peso, 0))} % de sus votos).`);
  if (ddBig.length) att.push(`${ddBig.length} secciones con debilidad destacada tienen más votos válidos que la sección media y reúnen el ${fp(ddBig.reduce((a, r) => a + r.elect, 0))} % de los votos válidos del municipio.`);
  if (COMP && COMP.closeMuni.length) att.push(`Diferencia municipal de ${fp(COMP.thr, 0)} puntos o menos con la candidatura inmediatamente por delante o por detrás: ${COMP.closeMuni.map(r => `${r.siglas} (${fp(Math.abs(r.dp), 2)} p.)`).join(', ')}. Conviene revisar su distribución por secciones en Competitividad.`);
  if (PA && PA.ok && PA.r != null && Math.abs(PA.r) >= crit.rMod) att.push(`Asociación ${strength(PA.r, crit)} entre participación y % de voto en las secciones (r = ${fp(PA.r, 2)}). Puede explorarse en Cruces; es una relación entre secciones, no entre personas, y no indica causa.`);
  if (SIT.assigned && !SIT.bloque) att.push(`${name} no está asignada a ningún bloque en Ideología: su peso dentro de un bloque no se puede calcular.`);
  return { items: out, att };
}

// ---------------------------------------------------------------- Todo el diagnóstico de una candidatura (lo usa la interfaz y la síntesis)
export function diagnose({ m, cands, cod, groupOf, groups, rival = null, thr = CRIT.thr, secLabel = id => id, crit = CRIT, renta = null, educacion = null }) {   // renta (v20): { year, data } o null; educacion: { year, data (secciones), ind } o null
  const SIT = situacion(m, cands, cod, groupOf, groups);
  if (SIT.na) return { SIT, na: true };
  const secs = m.s || {}, offCods = Object.keys(m.off || {}), SX = secciones(secs, [cod], crit), IMP = SX.na ? { na: true } : implantacion(secs, offCods, cod, SX);
  const COMP = competencia(secs, m, cands, cod, SIT, rival, thr, crit), PA = SX.na ? null : partAssoc(secs, [cod]);
  const VR = renta ? analyzeVR({ secs, cods: [cod], name: cands[cod] || cod, renta }) : null, VRP = renta ? analyzeVR({ secs, renta, measure: 'part' }) : null;
  const VE = educacion ? analyzeVE({ secs, cods: [cod], name: cands[cod] || cod, edu: educacion, ind: educacion.ind }) : null;
  const SYN = sintesis({ SIT, SX, IMP, COMP, PA, VR, VE, m, secLabel, name: cands[cod] || cod }, crit);
  return { na: false, SIT, SX, IMP, COMP, PA, VR, VRP, VE, SYN, cod, name: cands[cod] || cod };
}
