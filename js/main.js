// Orquestación: estado, selección de municipio, modalidades de mapa y paneles.
import * as D from './data.js?v=21'; import * as CV from './convocatorias.js?v=21'; import * as C from './calc.js?v=21'; import * as M from './map.js?v=21'; import * as U from './ui.js?v=21'; import { createStore } from './store.js?v=21'; import * as H from './dhondt_view.js?v=21'; import * as X from './cruce.js?v=21'; import * as XV from './cruce_view.js?v=21'; import * as E from './evolucion.js?v=21'; import * as EV from './evolucion_view.js?v=21'; import * as DG from './diagnostico.js?v=21'; import * as DV from './diagnostico_view.js?v=21'; import * as EVD from './diag_evolucion.js?v=21'; import * as RX from './renta.js?v=21'; import * as SXV from './socioeconomica_view.js?v=21'; import * as ED from './educacion.js?v=21';
const $ = s => document.querySelector(s);
const BLUES = ['#eff3ff', '#bdd7e7', '#6baed6', '#3182bd', '#08519c'], GREENS = ['#edf8e9', '#bae4b3', '#74c476', '#31a354', '#006d2c'], PURPLES = ['#f2f0f7', '#cbc9e2', '#9e9ac8', '#756bb1', '#54278f'], REDS = ['#fee5d9', '#fcae91', '#fb6a4a', '#de2d26', '#a50f15'], GREYS = ['#f7f7f7', '#d9d9d9', '#bdbdbd', '#737373', '#252525'];
const GRAMP = { izq: REDS, der: BLUES, na: GREYS }, isG = m => m.startsWith('g:');
const RAMP = { participacion: GREENS, votos: BLUES, pct: BLUES, agregado: PURPLES };
const S = { rx: { year: null, idx: null, meta: null, data: null, key: null }, ed: { year: null, idx: null, meta: null, data: null, key: null }, sx: { ind: 'renta' }, election: null, index: [], cumun: null, muni: null, cands: {}, base: null, geo: [], provName: '', mode: 'participacion', cand: null, sel: new Set(), tab: 'resultados', tabs: 'abs', info: {}, tool: null, val: null, view: null, names: {}, dh: { cod: null, extra: 0 }, page: 'mapa', store: null, els: [], nac: {}, evo: { ref: null, others: [], selCur: new Set(), selRef: new Set(), refMuni: null, refCands: {}, refNames: {}, refNac: {}, table: null, idx: {}, viewIsOld: false }, geoNr: new Set(), cx: { x: { kind: 'part' }, y: { kind: 'part' }, excl: true, win: null, grp: null, note: '' },
  dx: { edInd: 'sup', sub: 'situacion', cod: null, sigBy: {}, rival: null, thr: DG.CRIT.thr, cat: '', dist: '', sort: { k: 'pct', dir: -1 }, all: false, mapMode: {} },
  ev: { inc: {}, incUser: {}, sel: {}, sigBy: {}, metric: 'pct', scope: 'muni', sec: '', cmp: [], seq: 0, key: null, raw: null, loading: null }, evd: null };   // Evolución (Diagnóstico): estado propio, independiente del Histórico (S.evo). cmp = series de comparación [{ uid, sel: {elección: cod}, sigBy }]
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const isEvo = m => ['evo', 'evopart', 'comparab'].includes(m), isDx = m => m.startsWith('dx:'), isRx = m => m === 'renta', isEd = m => m === 'edu:sup' || m === 'edu:pri';
// ---- Socioeconómica (v20, js/renta.js): renta neta media por persona del INE por sección. Solo C y P tienen valor; null nunca es cero.
const TEALS = ['#f6eff7', '#bdc9e1', '#67a9cf', '#1c9099', '#016c59'];
async function loadRx() {   // índice + fichero de la provincia del año de renta de la convocatoria vista (caché de js/data.js)
  const X = S.rx, y = CV.rentaOf(S.election), p = S.cumun ? S.cumun.slice(0, 2) : null, key = [y, p].join('|');
  if (X.key === key) return; X.year = y; X.idx = await D.rentaIndex(); X.meta = y && X.idx && X.idx.anios ? X.idx.anios[y] || null : null;
  X.data = y && p && X.meta ? await D.renta(y, p) : null; X.key = key;
}
function computeRx() {
  const vals = {}, X = S.rx, ids = S.geo.map(f => f.properties.id);
  for (const id of ids) vals[id] = X.data ? X.data[id] || null : null;
  const br = C.breaks(ids.map(id => RX.valueOf(vals[id]))), v = { vals, cods: [], label: '', br, ramp: TEALS };
  const nd = [{ color: '#e0e0e0;border:2px dashed #d6001c', label: 'Sin correspondencia territorial (N)' }, { color: '#e0e0e0;border:2px dotted #555', label: 'Valor asignado por el INE: no disponible (A)' }, { color: '#e0e0e0', label: 'Sin dato en el INE (S)' }];
  const title = X.year ? `Renta neta media por persona, ${X.year}<br><span class="mut">euros corrientes · INE (ADRH)</span>` : 'Renta neta media por persona';
  if (!X.year) v.legend = { title, items: [{ color: '#e0e0e0', label: 'Sin datos de renta para esta convocatoria (la serie empieza en 2015)' }] };
  else if (!X.data) v.legend = { title, items: [{ color: '#e0e0e0', label: 'Datos de renta todavía no generados' }] };
  else v.legend = { title, items: (br.length < 2 ? [] : br.slice(0, -1).map((b, i) => ({ color: TEALS[i], label: `${RX.euros(b)} – ${RX.euros(br[i + 1])}` })))
    .concat([{ color: 'transparent;border:2px dashed #d98b00', label: 'Con cautela (P): límites ligeramente distintos' }], nd) };
  return v;
}
const rxText = (id, e) => { const st = RX.stateOf(e), v = RX.valueOf(e); return v != null ? RX.euros(v) + (st === 'P' ? ' · con cautela' : '') : st ? RX.ESTADOS[st].toLowerCase() : 'datos no disponibles'; };
function rxPop(id) {
  const X = S.rx, e = X.data ? X.data[id] || null : null, st = RX.stateOf(e), v = RX.valueOf(e), code = RX.ineCode(e, id);
  if (!X.year || !X.data) return `<b>${U.secLabel(id)}</b><p class="mut">${X.year ? 'Datos de renta todavía no generados.' : 'Esta convocatoria no tiene datos de renta.'}</p>`;
  return `<b>${U.secLabel(id)}</b><p class="tgt">Renta neta media por persona (${X.year}): <b>${v != null ? RX.euros(v) : 'no disponible'}</b><br><span class="lv lv-${st || 'S'}">${st || '—'}</span> ${U.esc(st ? RX.ESTADOS[st] : 'Sin entrada en el fichero de renta')}</p>`
    + `<p class="mut">${U.esc(st ? RX.ESTADO_TXT[st] : 'Datos no disponibles.')}</p>${code ? `<p class="mut">En el Atlas del INE es la sección ${U.esc(code)} (otro código, mismo territorio).</p>` : ''}<p class="mut">Euros corrientes de ${X.year}. Fuente: INE, Atlas de distribución de renta de los hogares.</p>`;
}
// ---- Socioeconómica · educación (js/educacion.js): % de la población de 15+ con estudios superiores o con primaria o inferiores, INE 1/1/2023.
// Solo C y P tienen recuentos; N y S quedan «no disponible» y no entran en cálculos. Base < 100 personas de 15+: aviso, sin excluir.
const EDRAMP = ['#edf8fb', '#b3cde3', '#8c96c6', '#8856a7', '#810f7c'];
async function loadEd() {   // índice + fichero de la provincia del año educativo de la convocatoria vista (caché de js/data.js)
  const X = S.ed, y = CV.educacionOf(S.election), p = S.cumun ? S.cumun.slice(0, 2) : null, key = [y, p].join('|');
  if (X.key === key) return; X.year = y; X.idx = await D.educacionIndex(); X.meta = y && X.idx && X.idx.anios ? X.idx.anios[y] || null : null;
  X.data = y && p && X.meta ? await D.educacion(y, p) : null; X.key = key;
}
const edInd = () => (S.mode === 'edu:pri' ? 'pri' : 'sup');
const edSecs = () => (S.ed.data ? S.ed.data.s : null);
function computeEd() {
  const vals = {}, X = S.ed, ind = edInd(), ids = S.geo.map(f => f.properties.id), d = edSecs();
  for (const id of ids) vals[id] = d ? d[id] || null : null;
  const br = C.breaks(ids.map(id => ED.pctOf(vals[id], ind))), v = { vals, cods: [], label: '', br, ramp: EDRAMP };
  const title = `${ED.IND[ind].nombre}${X.year ? `, 1/1/${X.year}` : ''}<br><span class="mut">% de la población de 15 y más años · INE, Censo Anual de Población</span>`;
  if (!X.year) v.legend = { title, items: [{ color: '#e0e0e0', label: 'Sin datos educativos para esta convocatoria (solo 2023)' }] };
  else if (!X.data) v.legend = { title, items: [{ color: '#e0e0e0', label: 'Datos educativos todavía no generados' }] };
  else v.legend = { title, items: (br.length < 2 ? [] : br.slice(0, -1).map((b, i) => ({ color: EDRAMP[i], label: `${ED.pct(b)} – ${ED.pct(br[i + 1])}` })))
    .concat([{ color: 'transparent;border:2px dotted #222', label: `Base pequeña: menos de ${ED.BASE_MIN} personas de 15 y más años` }, { color: 'transparent;border:2px dashed #d98b00', label: 'Con cautela (P): límites ligeramente distintos' },
      { color: '#e0e0e0;border:2px dashed #d6001c', label: 'Sin correspondencia territorial (N)' }, { color: '#e0e0e0', label: 'Sin dato en el INE (S)' }]) };
  return v;
}
const edText = (id, e) => { const st = ED.stateOf(e), v = ED.pctOf(e, edInd()); return v != null ? ED.pct(v) + (st === 'P' ? ' · con cautela' : '') + (ED.small(e) ? ' · base pequeña' : '') : st ? ED.ESTADOS[st].toLowerCase() : 'datos no disponibles'; };
// Bloque educativo de la ficha de la sección. full = Socioeconómica (detalle); si no, versión breve para la ficha del Mapa.
function edBlock(id, full) {
  const X = S.ed; if (!X.year) return full ? '<p class="mut">Nivel educativo: esta convocatoria no tiene datos educativos (solo hay datos del INE a 1/1/2023, vinculados a las convocatorias de 2023).</p>' : '';
  if (!X.data) return full ? '<p class="mut">Nivel educativo: datos todavía no generados.</p>' : '';
  const e = edSecs()[id] || null, st = ED.stateOf(e), v = ED.countsOf(e), code = ED.ineCode(e, id);
  const head = `Nivel educativo de las personas de 15 y más años (INE, 1/1/${X.year})`;
  if (!v) return `<p class="tgt">${head}: <b>no disponible</b><br><span class="lv lv-${st || 'S'}">${st || '—'}</span> ${U.esc(st ? ED.ESTADOS[st] : 'Sin entrada en el fichero educativo')}</p>` + (full ? `<p class="mut">${U.esc(st ? ED.ESTADO_TXT[st] : 'Datos no disponibles.')}</p>` : '');
  const sm = ED.small(e) ? `<br>⚠ Base pequeña: ${U.n0(v[0])} personas de 15 y más años; unas pocas personas cambian mucho el porcentaje.` : '';
  const pc = ED.pct(ED.pctOf(e, 'sup')), pp = ED.pct(ED.pctOf(e, 'pri'));
  if (!full) return `<p class="tgt">${head}: estudios superiores <b>${pc}</b> · primaria o inferiores <b>${pp}</b>${st === 'P' ? ' · con cautela' : ''}${sm}</p>`;
  return `<p class="tgt">${head}<br>Estudios superiores: <b>${pc}</b> (${U.n0(v[4])} de ${U.n0(v[0])})<br>Primaria o inferiores: <b>${pp}</b> (${U.n0(v[1])} de ${U.n0(v[0])})${sm}<br><span class="lv lv-${st}">${st}</span> ${U.esc(ED.ESTADOS[st])}</p>`
    + `${st === 'P' ? `<p class="mut">${U.esc(ED.ESTADO_TXT.P)}</p>` : ''}${code ? `<p class="mut">En el INE es la sección ${U.esc(code)} (otro código, mismo territorio).</p>` : ''}<p class="mut">El % con primaria o inferiores depende, entre otros factores, de la edad de la población de la sección.</p>`;
}
const sxPop = id => (isEd(S.mode) && S.page !== 'socioeconomica' ? `<b>${U.secLabel(id)}</b>${edBlock(id, true)}` : isEd(S.mode) ? `<b>${U.secLabel(id)}</b>${edBlock(id, true)}<hr>${rxPop(id).replace(/^<b>[^<]*<\/b>/, '')}` : `${rxPop(id)}<hr>${edBlock(id, true)}`);
function renderSx() {
  if (S.page !== 'socioeconomica') return; const box = $('#sx'), top = box.scrollTop, X = S.rx;
  const ids = S.muni && !S.muni.small ? S.geo.map(f => f.properties.id) : [];
  const E = S.ed, es = E.data ? E.data.s : null;
  box.innerHTML = SXV.html(S, { year: X.year, idx: X.idx, meta: X.meta, data: X.data, sum: RX.summary(X.data, ids) },
    { year: E.year, idx: E.idx, meta: E.meta, mun: E.data && S.cumun ? (S.cumun in E.data.m ? E.data.m[S.cumun] : undefined) : undefined, sup: ED.summary(es, ids, 'sup'), pri: ED.summary(es, ids, 'pri') }); box.scrollTop = top;
}
// Diagnóstico: modalidad de mapa por defecto de cada subapartado (Cruces no usa el mapa)
const DXMODE = { situacion: 'pct', fortalezas: 'dx:cat', competitividad: 'dx:riv', evolucion: 'dx:sec', sintesis: 'dx:cat', votorenta: 'renta', votoeducacion: 'edu:sup' };
const dxModeOf = sub => { const mm = S.dx.mapMode[sub]; return sub === 'votoeducacion' && (!mm || isEd(mm)) ? 'edu:' + S.dx.edInd : mm || DXMODE[sub]; };   // Voto y educación: el mapa sigue al indicador elegido
const dxOn = () => S.page === 'diagnostico', dxCruces = () => dxOn() && S.dx.sub === 'cruces', dxMap = () => dxOn() && !dxCruces();
const TOOL_ID = m => isG(m) ? 'ideologia' : m === 'agregado' ? 'suma' : null;
const groupCods = g => Object.keys(S.muni.off || {}).filter(c => S.store.groupOf(S.cands[c]) === g);
const groupName = g => S.store.groups().find(x => x.id === g)?.name || g;

function targetCods() { if (dxOn() && (S.mode === 'pct' || isDx(S.mode))) return [S.dx.cod]; if (isG(S.mode)) return groupCods(S.mode.slice(2)); return S.mode === 'agregado' ? [...S.sel] : [S.cand]; }
// ---- Evolución entre convocatorias (js/evolucion.js): variación por sección solo donde la sección es comparable
const DIV = ['#b35806', '#f1a340', '#f7f7f7', '#998ec3', '#542788'], LVCOL = { C: '#1a9850', P: '#fdae61', N: '#e0e0e0' };
const evoLabel = id => (S.els.find(e => e.id === id) || { label: id }).label;
function evoCtx() { const V = S.evo; return { idx: V.idx, curSecs: S.muni.s, refSecs: V.refMuni && !V.refMuni.small ? V.refMuni.s || {} : {}, curCods: [...V.selCur], refCods: [...V.selRef], viewIsOld: V.viewIsOld }; }
function computeEvo() {
  const ctx = evoCtx(), vals = {}, ids = Object.keys(S.muni.s), V = S.evo, [old, nw] = E.pairOf(S.election, V.ref || S.election);
  for (const id of ids) vals[id] = S.mode === 'comparab' ? E.matchOf(ctx.idx, id) : E.sectionDelta(id, ctx, S.mode === 'evopart' ? 'part' : 'sel');
  const v = { vals, cods: [], label: '' }, pair = `<br><span class="mut">${U.esc(evoLabel(old))} → ${U.esc(evoLabel(nw))}</span>`;
  const brk = { color: 'transparent;border:2px dashed #d6001c', label: 'No comparable: datos no disponibles' };
  if (!V.ref) v.legend = { title: 'Histórico', items: [{ color: '#e0e0e0', label: 'Solo hay una convocatoria cargada' }] };
  else if (S.mode === 'comparab') v.legend = { title: 'Comparabilidad de secciones' + pair, items: [['C', 'Comparable (IoU ≥ 0,98)'], ['P', 'Con cautela (IoU 0,95 – 0,98)']].map(([k, l]) => ({ color: LVCOL[k], label: l })).concat([brk]) };
  else {
    const br = E.divBreaks(Object.values(vals).map(x => x.d)); v.br = br;
    const title = S.mode === 'evopart' ? 'Variación de la participación (puntos)' + pair : 'Variación de la selección (puntos de % s/ válidos)' + pair;
    const none = S.mode === 'evo' && (!V.selCur.size || !V.selRef.size);
    v.legend = { title, items: (none ? [{ color: '#e0e0e0', label: 'Marca candidaturas de ambas convocatorias en el panel inferior' }] : br.slice(0, -1).map((b, i) => ({ color: DIV[i], label: `${U.p2(b)} – ${U.p2(br[i + 1])}` })))
      .concat([{ color: 'transparent;border:2px dashed #d98b00', label: 'Con cautela (IoU 0,95 – 0,98)' }, brk]) };
  }
  return v;
}
// ---- Diagnóstico (js/diagnostico.js): un único cálculo, en caché, alimenta panel, mapa y síntesis
let dxCache = { key: null, R: null };
function dxResult() {
  if (!S.muni || S.muni.small || !S.muni.off || !S.dx.cod) return null;
  const sigs = Object.keys(S.muni.off).map(c => S.cands[c] + ':' + (S.store.groupOf(S.cands[c]) || '')).join('|');
  const key = [S.election, S.cumun, S.dx.cod, S.dx.rival, S.dx.thr, sigs, S.rx.key, !!S.rx.data, S.ed.key, !!S.ed.data, S.dx.edInd].join('#');   // v20: también el año de renta cargado; y el dato educativo y su indicador
  if (dxCache.key !== key) dxCache = { key, R: DG.diagnose({ m: S.muni, cands: S.cands, cod: S.dx.cod, groupOf: s => S.store.groupOf(s), groups: S.store.groups(), rival: S.dx.rival, thr: S.dx.thr, secLabel: U.secLabel, renta: { year: S.rx.year, data: S.rx.data }, educacion: { year: S.ed.year, data: S.ed.data ? S.ed.data.s : null, ind: S.dx.edInd } }) };
  return dxCache.R;
}
const EVCOL = (k, n) => n ? ['#f2f0f7', '#cbc9e2', '#9e9ac8', '#756bb1', '#54278f'][Math.round(k / n * 4)] : '#e0e0e0';
function computeDx() {
  const R = dxResult(), vals = {}, v = { vals, cods: [S.dx.cod], label: S.cands[S.dx.cod] || '' };
  if (!R || R.na) { v.legend = { title: 'Diagnóstico', items: [] }; return v; }
  if (S.mode === 'dx:sec') {
    const Dd = S.evd; v.n = Dd ? Dd.others : 0; for (const id of Object.keys(S.muni.s)) vals[id] = Dd ? Dd.secN[id] ?? 0 : null;
    v.legend = { title: 'Evolución · convocatorias con sección equivalente fiable<br><span class="mut">(IoU ≥ 0,95; la seleccionada, con borde rojo)</span>', items: !Dd ? [{ color: '#e0e0e0', label: 'Cargando…' }] : Array.from({ length: v.n + 1 }, (_, k) => ({ color: EVCOL(k, v.n), label: k === v.n ? `${k} de ${v.n} (serie completa)` : `${k} de ${v.n}` })) };
  } else if (S.mode === 'dx:cat') {
    for (const r of R.SX.rows) vals[r.id] = r;
    v.legend = { title: `Fortalezas y debilidades: ${U.esc(v.label)}<br><span class="mut">Media municipal ${U.p2(R.SX.pm)} % · desviación típica ${U.p2(R.SX.sd)} p.</span>`, items: DV.CAT_ORDER.map(k => ({ color: DV.DXCOL[k], label: DG.CATS[k] })).concat([{ color: '#d9d9d9', label: 'Sin votos válidos' }]) };
  } else {
    const M = R.COMP.R; if (M) for (const r of M.rows) vals[r.id] = r;
    const rv = M ? (R.COMP.dist.find(o => o.cod === R.COMP.rival) || {}).siglas : '';
    const br = E.divBreaks(Object.values(vals).map(x => x.d)); v.br = br; v.rival = rv;
    v.legend = { title: `${U.esc(v.label)} − ${U.esc(rv || '—')} (puntos de % s/ válidos)`, items: br.slice(0, -1).map((b, i) => ({ color: DIV[i], label: `${U.p2(b)} – ${U.p2(br[i + 1])}` })).concat([{ color: '#d9d9d9', label: 'Sin votos válidos' }]) };
  }
  return v;
}
function compute() {
  if (isRx(S.mode)) return computeRx();
  if (isEd(S.mode)) return computeEd();
  if (isEvo(S.mode)) return computeEvo();
  if (isDx(S.mode)) return computeDx();
  const secs = S.muni.s, cods = targetCods(), vals = {};
  for (const [id, s] of Object.entries(secs)) {
    const t = C.totals(s), vs = C.votesOf(s, cods);
    if (S.mode === 'participacion') vals[id] = t.part;
    else if (S.mode === 'votos') vals[id] = vs;
    else vals[id] = C.pct(vs, t.validos);
  }
  const label = isG(S.mode) ? groupName(S.mode.slice(2)) : cods.map(c => S.cands[c] || c).join(' + ');
  const v = { vals, cods, label };
  {
    const br = C.breaks(Object.values(vals)), ramp = isG(S.mode) ? GRAMP[S.mode.slice(2)] || GREYS : RAMP[S.mode], f = S.mode === 'votos' ? U.n0 : U.p1;
    v.br = br; v.ramp = ramp;
    const title = isG(S.mode) ? `${v.label}: % s/ válidos` : { participacion: 'Participación (%)', votos: 'Votos: ' + v.label, pct: '% s/ válidos: ' + v.label, agregado: 'Suma (% s/ válidos): ' + v.label }[S.mode];
    v.legend = { title, items: br.length < 2 ? [] : br.slice(0, -1).map((b, i) => ({ color: ramp[Math.min(i, 4)], label: `${f(b)} – ${f(br[i + 1])}` })) };
  }
  return v;
}
const styleFn = id => {
  const base = { weight: .6, color: '#555', fillOpacity: .78 }, v = S.view;
  if (isRx(S.mode)) {   // la renta no depende de los resultados: también se colorean las secciones sin resultados electorales
    const e = v.vals[id], st = RX.stateOf(e), val = RX.valueOf(e);
    if (val != null) { const fill = v.ramp[Math.min(C.classIndex(val, v.br), 4)]; return st === 'P' ? { ...base, fillColor: fill, color: '#d98b00', weight: 2, dashArray: '5 3' } : { ...base, fillColor: fill }; }
    if (st === 'N') return { ...base, fillColor: '#e0e0e0', fillOpacity: .55, color: '#d6001c', weight: 1.4, dashArray: '4 3' };
    if (st === 'A') return { ...base, fillColor: '#e0e0e0', fillOpacity: .55, color: '#555', weight: 1.4, dashArray: '1 3' };
    return { ...base, fillColor: '#e0e0e0', fillOpacity: .55 };
  }
  if (isEd(S.mode)) {   // tampoco depende de los resultados electorales
    const e = v.vals[id], st = ED.stateOf(e), val = ED.pctOf(e, edInd());
    if (val != null) { const fill = v.ramp[Math.min(C.classIndex(val, v.br), 4)]; return st === 'P' ? { ...base, fillColor: fill, color: '#d98b00', weight: 2, dashArray: '5 3' } : ED.small(e) ? { ...base, fillColor: fill, color: '#222', weight: 1.8, dashArray: '1 3' } : { ...base, fillColor: fill }; }
    if (st === 'N') return { ...base, fillColor: '#e0e0e0', fillOpacity: .55, color: '#d6001c', weight: 1.4, dashArray: '4 3' };
    return { ...base, fillColor: '#e0e0e0', fillOpacity: .55 };
  }
  if (S.geoNr.has(id)) return { ...base, fillColor: '#bbb', fillOpacity: .3, dashArray: '3' };
  const x = v.vals[id];
  if (isEvo(S.mode)) {   // ruptura de la serie: gris con borde rojo discontinuo; cautela: borde ámbar discontinuo
    if (x.lvl === 'N') return { ...base, fillColor: '#e0e0e0', fillOpacity: .55, color: '#d6001c', weight: 1.4, dashArray: '4 3' };
    const fill = S.mode === 'comparab' ? LVCOL[x.lvl] : x.d == null ? '#e0e0e0' : DIV[Math.min(C.classIndex(x.d, v.br), 4)];
    return x.lvl === 'P' ? { ...base, fillColor: fill, color: '#d98b00', weight: 2, dashArray: '5 3' } : { ...base, fillColor: fill };
  }
  if (S.mode === 'dx:sec') return id === S.ev.sec ? { ...base, fillColor: x == null ? '#e0e0e0' : EVCOL(x, v.n), color: '#d6001c', weight: 3.5, fillOpacity: .9 } : { ...base, fillColor: x == null ? '#e0e0e0' : EVCOL(x, v.n) };
  if (S.mode === 'dx:cat') return { ...base, fillColor: x ? DV.DXCOL[x.cat] || '#d9d9d9' : '#d9d9d9' };
  if (S.mode === 'dx:riv') return { ...base, fillColor: x && v.br && v.br.length > 1 ? DIV[Math.min(C.classIndex(x.d, v.br), 4)] : '#d9d9d9' };
  return { ...base, fillColor: x == null ? '#d9d9d9' : v.ramp[Math.min(C.classIndex(x, v.br), 4)] };
};
const evoText = x => x.lvl === 'N' ? 'no comparable: datos no disponibles' : S.mode === 'comparab' ? E.LEVELS[x.lvl].toLowerCase() + ' (IoU ' + U.p2(x.iou) + ')'
  : (x.d == null ? 'sin dato' : (x.d > 0 ? '+' : '') + U.p2(x.d) + ' puntos') + (x.lvl === 'P' ? ' · con cautela' : '');
const valText = id => {
  const x = S.view.vals[id];
  if (isEvo(S.mode)) return evoText(x);
  if (S.mode === 'dx:sec') return x == null ? 'cargando' : `sección equivalente fiable en ${x} de ${S.view.n} convocatorias`;
  if (S.mode === 'dx:cat') return x ? `${U.p1(x.pct)} · ${DG.CATS[x.cat]}` : 'sin votos válidos';
  if (S.mode === 'dx:riv') return x ? `${U.p1(x.pc)} frente a ${U.p1(x.pr)} (${x.d > 0 ? '+' : ''}${U.p2(x.d)} p.)` : 'sin votos válidos';
  return x == null ? 'sin datos' : S.mode === 'votos' ? U.n0(x) + ' votos' : U.p1(x);
};
const popFn = id => {
  if (isEd(S.mode) || (isRx(S.mode) && S.page === 'socioeconomica')) return sxPop(id);
  if (isRx(S.mode)) return rxPop(id);
  const s = S.muni.s[id]; if (!s) return `<b>${U.secLabel(id)}</b><p class="warn">Sin resultados electorales para esta sección.</p>`;
  const v = S.view, t = C.totals(s); let extra = '';
  if (isEvo(S.mode)) {
    const x = v.vals[id], ref = evoLabel(S.evo.ref), cur = evoLabel(S.election);
    if (x.lvl === 'N') extra = `<p class="tgt"><b>Comparación con ${U.esc(ref)}: datos no disponibles.</b><br>${x.iou != null ? `La sección con el mismo código cambió de límites (IoU ${U.p2(x.iou)} &lt; 0,95).` : 'No hay ninguna sección equivalente (IoU ≥ 0,95) en la otra convocatoria.'} No se calculan variaciones ni se reparten votos.</p>`;
    else { const f = S.mode === 'comparab' ? null : (S.mode === 'evopart' ? 'Participación' : 'Selección (% s/ válidos)');
      extra = `<p class="tgt"><b>${E.LEVELS[x.lvl]}</b> con ${U.esc(ref)} (IoU ${U.p2(x.iou)})${x.other !== id ? `<br>En ${U.esc(ref)} es la ${U.secLabel(x.other)} (cambió de código)` : ''}${x.lvl === 'P' ? '<br>⚠ Límites ligeramente distintos: interpreta la variación con cautela.' : ''}
        ${f ? `<br>${f}: ${U.esc(cur)} ${x.cur == null ? '—' : U.p2(x.cur) + ' %'} · ${U.esc(ref)} ${x.ref == null ? '—' : U.p2(x.ref) + ' %'}<br>Variación: <b>${x.d == null ? '—' : (x.d > 0 ? '+' : '') + U.p2(x.d) + ' puntos'}</b>` : ''}</p>`;
      const ra = S.evo.refMuni && S.evo.refMuni.av && S.evo.refMuni.av[x.other];   // v19: avisos de la sección equivalente en la otra convocatoria (p. ej. delimitación incierta en 2015)
      if (ra) extra += `<p class="mut">En ${U.esc(ref)}:</p>${U.secAvisos(ra)}`; }
    return U.popup(S, id, s, extra);
  }
  if (S.mode === 'dx:sec') return U.popup(S, id, s, `<p class="tgt">Sección equivalente fiable en <b>${v.vals[id] ?? '—'} de ${v.n}</b> convocatorias.<br><button class="link" data-evpick="${id}">Ver la evolución de esta sección</button></p>`);
  if (S.mode === 'dx:cat' || S.mode === 'dx:riv') {
    const x = v.vals[id], nm = U.esc(v.label);
    extra = !x ? '<p class="tgt">Sección sin votos válidos: no se clasifica.</p>' : S.mode === 'dx:cat'
      ? `<p class="tgt"><b>${nm}</b>: ${U.n0(x.v)} votos · ${U.p2(x.pct)} %<br>Diferencia con su media municipal: <b>${x.d > 0 ? '+' : ''}${U.p2(x.d)} puntos</b> (z = ${U.p2(x.z)})<br>Clasificación: <b>${DG.CATS[x.cat]}</b></p>`
      : `<p class="tgt"><b>${nm}</b> ${U.p2(x.pc)} % · <b>${U.esc(v.rival)}</b> ${U.p2(x.pr)} %<br>Diferencia: <b>${x.d > 0 ? '+' : ''}${U.p2(x.d)} puntos</b>${x.near ? ' · resultados próximos' : ''}</p>`;
    return U.popup(S, id, s, extra);
  }
  const vs = C.votesOf(s, v.cods);
  if (S.mode !== 'participacion') extra = `<p class="tgt"><b>${U.esc(v.label)}</b>: ${U.n0(vs)} votos · ${U.p2(C.pct(vs, t.validos))} %`;
  return U.popup(S, id, s, extra + (extra ? '</p>' : '') + (S.page === 'mapa' ? edBlock(id, false) : ''));   // ficha del Mapa: nivel educativo (solo convocatorias con dato)
};

function render() {
  const p = $('#panel'), top = p.scrollTop; $('#tabs').innerHTML = U.tabsHtml(S.tab);
  if (!S.muni) p.innerHTML = '<p class="mut">Busca un municipio para ver sus resultados.</p>';
  else if (S.muni.small || S.tab === 'resumen') p.innerHTML = U.resumen(S);
  else p.innerHTML = U.resultados(S);
  p.scrollTop = top;   // al repintar no se pierde la posición de desplazamiento
  renderTools(); renderHx(); renderDx(); renderSx();
}
// Menú inferior: independiente de la pestaña lateral (misma lógica de cálculo, solo cambia dónde se monta)
function renderTools() {
  const body = $('#toolbody'), top = body.scrollTop; $('#toolnav').innerHTML = U.toolNav(S);
  if (!S.tool) { body.hidden = true; body.innerHTML = ''; }
  else { body.innerHTML = U.toolPanel(S, S.store); body.hidden = false; body.scrollTop = top; }
  M.resize();
}
function openTool(id) {
  if (S.tool === id) { S.tool = null; render(); return; }   // pulsar de nuevo la herramienta activa la cierra
  S.tool = id;
  if (S.muni && !S.muni.small) { S.mode = id === 'ideologia' ? (isG(S.mode) ? S.mode : 'g:izq') : 'agregado'; $('#mode').value = S.mode; refresh(false); } else render();
}
function refresh(redraw) {
  if (!S.muni || S.muni.small) { render(); return; }
  S.view = compute(); M.showLegend(S.view.legend);
  if (redraw) M.draw(S.geo, styleFn, id => U.secLabel(id) + ' · ' + (isRx(S.mode) ? rxText(id, S.view.vals[id]) : isEd(S.mode) ? edText(id, S.view.vals[id]) : S.geoNr.has(id) ? 'sin resultados' : valText(id)), popFn); else M.restyle(styleFn);
  render();
}
async function selectMuni(cumun) { await selectMuni0(cumun); renderDxNav(); renderDh(); renderCx(); renderDx(); }   // v20: también el selector de candidatura del Diagnóstico
async function selectMuni0(cumun) {
  const e = S.index.find(x => x[0] === cumun); S.cumun = cumun; S.provName = e[2]; $('#q').value = e[1] + ' (' + e[2] + ')'; $('#results').hidden = true;
  S.muni = null; S.geo = []; M.clear();
  if (e[3] === 0) { S.tab = 'resumen'; $('#panel').innerHTML = `<h2>${U.esc(e[1])}</h2><p class="sub">${U.esc(e[2])}</p><p class="warn">Este municipio tiene polígono en la cartografía pero no aparece en ningún fichero de resultados.</p>`; $('#tabs').innerHTML = U.tabsHtml('resumen'); return; }
  const { res, geo } = await D.province(S.election, cumun.slice(0, 2));
  await loadRx(); await loadEd();   // v20: renta del año de esta convocatoria (Socioeconómica y Cruces); nivel educativo (Socioeconómica y ficha)
  S.muni = res.muni[cumun]; S.cands = res.cands; S.names = res.names || {}; S.nac = res.nac || {}; S.tr = res.tr || {};
  if (S.muni.small) { S.tab = 'resumen'; refresh(true); return; }
  S.geo = geo.features.filter(f => f.properties.id.startsWith(cumun)); S.geoNr = new Set(S.geo.filter(f => f.properties.nr || !(f.properties.id in (S.muni.s || {}))).map(f => f.properties.id));   // «sin resultados»: la geometría compartida (v16) no lo trae; se deduce de los resultados de ESTA convocatoria
  S.base = C.sumSections(S.muni.s);
  const rows = C.resultRows(S.muni, S.cands); S.cand = rows[0]?.cod; S.sel = new Set(S.cand ? [S.cand] : []);
  $('#cand').innerHTML = rows.map(r => `<option value="${r.cod}">${U.esc(r.siglas)} (${U.n0(r.votos)})</option>`).join('');
  S.dh = { cod: S.cand, extra: 0 }; initDx(rows); initCx(); await loadEvo(); S.tab = 'resultados'; refresh(true);
}
// Carga la convocatoria de comparación (solo resultados) y la tabla de comparabilidad de la pareja; la selección de candidaturas empieza vacía
async function loadEvo() {
  const V = S.evo; V.others = S.els.filter(e => e.id !== S.election); V.selCur = new Set(); V.selRef = new Set(); V.refMuni = null; V.table = null; V.idx = {};
  if (!V.others.length) { V.ref = null; return; }
  if (!V.others.some(o => o.id === V.ref)) V.ref = (V.others.find(o => CV.tipoOf(o.id) === CV.tipoOf(S.election)) || V.others[0]).id;   // por defecto, la más reciente del mismo tipo
  if (S.mode === 'evopart' && CV.mixedTypes([S.election, V.ref])) S.mode = 'comparab';   // municipales frente a generales: la participación no es equiparable
  if (!S.muni || S.muni.small) return;
  const p = S.cumun.slice(0, 2), [old] = E.pairOf(S.election, V.ref);   // orden por fecha (js/convocatorias.js)
  const [res, cmp] = await Promise.all([D.results(V.ref, p).catch(() => null), D.comparabilityFor(S.election, V.ref, p)]), table = cmp.table;
  V.refMuni = res && res.muni[S.cumun] || null; V.refCands = res ? res.cands : {}; V.refNames = res && res.names || {}; V.refNac = res && res.nac || {}; V.refTr = res && res.tr || {};
  V.table = table; V.viewIsOld = old === S.election; V.idx = E.matchIndex(table, cmp.oldSide);   // viewIsOld: sentido temporal de la variación; oldSide: lado de la tabla (cartografías)
}
function search(q) {
  const box = $('#results'), n = norm(q.trim()); if (n.length < 2) { box.hidden = true; return; }
  const hits = S.index.filter(x => norm(x[1]).startsWith(n)).concat(S.index.filter(x => !norm(x[1]).startsWith(n) && norm(x[1]).includes(n))).slice(0, 12);
  box.innerHTML = hits.map(x => `<li data-m="${x[0]}">${U.esc(x[1])} <span>${U.esc(x[2])}${x[3] === 1 ? ' · sin mapa (<250 hab.)' : x[3] === 3 ? ' · sin mapa (sin cartografía)' : x[3] === 0 ? ' · sin resultados' : ''}</span></li>`).join('') || '<li class="mut">Sin coincidencias</li>'; box.hidden = false;
}
// ---- Cruces (Diagnóstico › Cruces; antes «Análisis» y «Cruce»). Los identificadores internos (#cx, js/cruce.js) se conservan
function cxCtx() { return X.makeCtx({ secs: S.muni.s, cands: S.cands, off: S.muni.off, sel: S.sel, groupOf: s => S.store.groupOf(s), groups: S.store.groups() }); }
function initCx() {
  S.cx = { x: { kind: 'part' }, y: { kind: 'part' }, excl: true, win: null, grp: null, note: '' };
  if (S.muni && S.muni.off) { const p = X.presets(cxCtx(), S.dx.cod || S.cand)[0]; if (p) { S.cx.x = { ...p.x }; S.cx.y = { ...p.y }; } }
}
function cxFix(sp) {   // valores por defecto coherentes al cambiar de variable
  const cm = X.hasMeasure(sp.kind);
  if (sp.kind === 'cand' && !S.muni.off[sp.cod]) sp.cod = S.dx.cod || S.cand; if (sp.kind === 'grupo' && !sp.group) sp.group = 'izq';
  if (cm) { if (!X.MEASURES[cm].some(m => m[0] === sp.measure)) sp.measure = cm === 'bn' ? 'abs' : 'pct'; } else delete sp.measure;
}
function toggleSet(cur, all, key) { const s = new Set(cur || all); s.has(key) ? s.delete(key) : s.add(key); return s.size === all.length ? null : s; }
function renderCx() {
  if (!dxCruces()) return; const box = $('#cx'), top = box.scrollTop, a = document.activeElement;
  const keep = a && box.contains?.(a) && a.dataset ? (a.dataset.ax ? `[data-ax="${a.dataset.ax}"][data-f="${a.dataset.f}"]` : a.dataset.flt ? `[data-flt="${a.dataset.flt}"]` : null) : null;
  if (!S.muni || S.muni.small || !S.muni.off) box.innerHTML = '<p class="mut">Busca un municipio con resultados por sección para usar Cruces.</p>';
  else { const ctx = cxCtx(); ctx.presetList = X.presets(ctx, S.dx.cod || S.cand); box.innerHTML = XV.html(S, ctx, X.dataset(ctx, S.cx), S.cx); }
  box.scrollTop = top; if (keep) box.querySelector(keep)?.focus();   // tras repintar (p. ej. al elegir una variable) se devuelve el foco al mismo selector
}
function renderDh() { if (S.page === 'concejales') $('#dh').innerHTML = H.html(S); }
// ---- Histórico (sección principal): usa el mismo mapa que «Mapa», con sus tres modos propios; el menú inferior no se muestra
function renderHx() {
  if (S.page !== 'historico') return; const box = $('#hx'), top = box.scrollTop;
  const body = !S.muni ? '<p class="mut">Busca un municipio en el buscador superior para ver su evolución entre convocatorias.</p>'
    : S.muni.small ? '<p class="mut">Municipio de menos de 250 habitantes: excluido del histórico (no tiene resultados por sección).</p>' : EV.html(S, { ...S.evo, label: evoLabel });
  box.innerHTML = U.historico(S, body); box.scrollTop = top;
}
// ---- Diagnóstico: candidatura propia (se recuerda por siglas dentro de la convocatoria, como Ideología; nunca entre años)
function initDx(rows) {
  const D = S.dx, sig = D.sigBy[S.election], hit = sig && rows.find(r => r.siglas === sig);
  D.cod = hit ? hit.cod : rows[0]?.cod || null; D.rival = null; D.cat = ''; D.dist = ''; D.all = false;
}
function renderDxNav() {
  const nav = $('#dxnav'); if (!dxOn()) { nav.hidden = true; return; } nav.hidden = false;
  nav.innerHTML = DV.nav(S, S.muni && S.muni.off && !S.muni.small ? C.resultRows(S.muni, S.cands) : []);
}
// ---- Diagnóstico › Evolución: datos de todas las convocatorias (los mismos ficheros y tablas que el Histórico; caché de js/data.js)
async function loadEv() {
  const key = S.election + '|' + S.cumun, V = S.ev; if (V.key === key && V.raw) return; if (V.loading && V.loading.key === key) return V.loading.p;
  const p = (async () => {
    const prov = S.cumun.slice(0, 2), raw = {};
    await Promise.all(S.els.map(async e => { const [res, table] = await Promise.all([e.id === S.election ? Promise.resolve({ muni: { [S.cumun]: S.muni }, cands: S.cands, names: S.names }) : D.results(e.id, prov).catch(() => null),
      e.id === S.election ? null : D.comparabilityFor(S.election, e.id, prov)]);
      raw[e.id] = { res, idx: e.id === S.election ? null : EVD.corrIndex(S.election, e.id, table && table.table, table && table.oldSide) }; }));
    if (S.election + '|' + S.cumun !== key) return;
    V.raw = raw; V.key = key; V.sec = '';
    for (const e of S.els) { const m = raw[e.id].res && raw[e.id].res.muni[S.cumun], cands = raw[e.id].res ? raw[e.id].res.cands : {}, sig = V.sigBy[e.id];
      // Por defecto, solo las del mismo tipo que la vista (no se mezclan municipales y generales salvo que el usuario las marque). El valor por defecto
      // se recalcula al cambiar de convocatoria; lo que el usuario haya marcado o desmarcado a mano se respeta.
      if (!V.incUser[e.id]) V.inc[e.id] = CV.tipoOf(e.id) === CV.tipoOf(S.election);
      const hit = sig && m && m.off ? Object.keys(m.off).find(c => cands[c] === sig) : null;   // memoria por siglas SOLO dentro de la misma convocatoria
      V.sel[e.id] = hit || (e.id === S.election ? S.dx.cod || '' : '');
      for (const c of V.cmp) { const sg = c.sigBy[e.id], h = sg && m && m.off ? Object.keys(m.off).find(k => cands[k] === sg) : null; c.sel[e.id] = h || ''; } }
  })();
  V.loading = { key, p }; await p; V.loading = null; buildEvd();
}
function buildEvd() {
  const V = S.ev; if (!V.raw || V.key !== S.election + '|' + S.cumun) { S.evd = null; return; }
  const incIds = S.els.filter(e => V.inc[e.id]).map(e => e.id);   // rótulo del eje: año, o mes y año si dos convocatorias MOSTRADAS comparten año
  const all = [...S.els].sort((a, b) => E.byDate(a.id, b.id)).map(e => { const r = V.raw[e.id], m = r.res && r.res.muni[S.cumun] || null, cands = r.res ? r.res.cands : {}, names = r.res && r.res.names || {};
    const list = m && m.off && !m.small ? C.resultRows(m, cands).map(x => ({ ...x, name: names[x.cod] || '' })) : [];
    return { id: e.id, label: e.label, date: e.date, xl: CV.shortOf(e.id, incIds), muni: m, cands, names, idx: r.idx, inc: !!V.inc[e.id], cod: V.sel[e.id] || '', list, noList: !m ? 'El municipio no figura en esta convocatoria' : m.small ? 'Menos de 250 habitantes: sin candidaturas' : 'Sin candidaturas' }; });
  const inc = all.filter(e => e.inc), others = all.filter(e => e.id !== S.election && (e.inc || CV.tipoOf(e.id) === CV.tipoOf(S.election))), sec = { sid: V.sec, viewId: S.election, viewMuni: S.muni };
  // Serie principal + series de comparación: mismas funciones (EVD.seriesPoints → muniPoint / sectionPoint) para todas
  const series = [{ uid: 'main', main: true, sel: V.sel }, ...V.cmp.map(c => ({ uid: c.uid, main: false, sel: c.sel }))].map((x, i) => {
    const muniPts = EVD.seriesPoints(inc, id => x.sel[id], 'muni'), secPts = V.sec ? EVD.seriesPoints(inc, id => x.sel[id], 'sec', sec) : [];
    return { ...x, col: EVD.SERIES_COL[i], muniPts, secPts, name: EVD.seriesName(muniPts, x.main ? 'Candidatura principal' : 'Candidatura ' + (i + 1)) }; });
  const muniPts = series[0].muniPts, secPts = series[0].secPts, cmpRead = { muniPts: {}, secPts: {} };
  for (const s of series.slice(1)) { cmpRead.muniPts[s.uid] = EVD.compareRead(muniPts, s.muniPts, series[0].name, s.name); if (V.sec) cmpRead.secPts[s.uid] = EVD.compareRead(secPts, s.secPts, series[0].name, s.name); }
  const secList = Object.keys(S.muni.s || {}).sort(), secN = Object.fromEntries(secList.map(id => [id, S.muni.al ? 0 : EVD.corrCount(id, others.filter(o => !(o.muni && o.muni.al)))]));
  S.evd = { entries: all, series, cmpRead, maxCmp: EVD.MAX_CMP, muniPts, secPts, secList, secN, others: others.length, viewLabel: evoLabel(S.election),
    muniRead: EVD.interpret(muniPts, 'Municipio', V.metric), secRead: V.sec ? EVD.interpret(secPts, U.secLabel(V.sec), V.metric) : null };
}
function renderDx() {
  if (!dxMap()) return; const box = $('#dx'), top = box.scrollTop;
  if (S.dx.sub === 'evolucion' && S.muni && S.muni.off && !S.muni.small) {
    if (S.ev.key !== S.election + '|' + S.cumun) { S.evd = null; loadEv().then(() => { if (S.dx.sub === 'evolucion' && dxMap()) refresh(false); }); } else buildEvd();
  }
  S.elLabel = evoLabel(S.election); box.innerHTML = DV.html(S, dxResult()); box.scrollTop = top;
}
// Localizar una sección de las tablas en el mapa (en pantallas estrechas el mapa queda arriba: se desplaza hasta él)
function dxFocus(id) { if (M.focus(id) && window.innerWidth && window.innerWidth <= 900) $('#map').scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }
function setDxSub(sub) {
  const was = dxCruces(); S.dx.sub = sub;
  if (sub !== 'cruces') { S.mode = dxModeOf(sub); }
  if (was !== dxCruces()) { setPage('diagnostico'); return; }
  layout(); renderDxNav(); if (dxCruces()) renderCx(); else { $('#dx').scrollTop = 0; refresh(false); }
}
function layout() {
  const p = S.page, map = p === 'mapa' || p === 'historico' || p === 'socioeconomica' || dxMap();
  $('main').hidden = !map; $('#hx').hidden = p !== 'historico'; $('#sx').hidden = p !== 'socioeconomica'; $('#dx').hidden = !dxMap(); $('#dh').hidden = p !== 'concejales'; $('#cx').hidden = !dxCruces(); $('#toolbar').hidden = p !== 'mapa';
  document.body.dataset.view = p; document.body.dataset.dxsub = dxOn() ? S.dx.sub : '';
  return map;
}
function setPage(p) {
  if (p === 'cruce') { S.dx.sub = 'cruces'; p = 'diagnostico'; }                                   // compatibilidad: el antiguo «Análisis» vive ahora en Diagnóstico › Cruces
  if (p === 'historico' && !isEvo(S.mode)) S.mode = 'comparab';                                   // los modos del histórico solo viven en esta sección
  if (p === 'socioeconomica') S.mode = S.sx.ind === 'renta' ? 'renta' : 'edu:' + S.sx.ind;   // modos propios de Socioeconómica: renta o un indicador educativo
  if (p === 'diagnostico' && S.dx.sub !== 'cruces') S.mode = dxModeOf(S.dx.sub);   // y los del diagnóstico, en la suya
  if (p === 'mapa' && (isEvo(S.mode) || isDx(S.mode) || isRx(S.mode) || isEd(S.mode) || S.page === 'diagnostico')) { S.mode = 'participacion'; $('#mode').value = S.mode; }   // al volver a Mapa se parte de la participación
  S.page = p; const map = layout(); renderDxNav();
  if (map) { M.resize(); if (S.muni && !S.muni.small) refresh(true); else { if (p === 'socioeconomica') Promise.all([loadRx(), loadEd()]).then(render); else render(); } } else { renderDh(); renderCx(); }
}
async function loadElection(id) {
  // Generales: no hay concejales. Se oculta «Concejales» y, si se estaba en ella, se vuelve a «Mapa» (sin D'Hondt ni barrera del 5 %).
  const seats = CV.hasConcejales(id); document.querySelector('.main-nav [data-view=concejales]').hidden = !seats;
  if (!seats && S.page === 'concejales') setPage('mapa');
  const keep = S.cumun; S.election = id; S.index = await D.index(id); S.val = await D.validation(id); S.store.setElection(id); S.muni = null; S.cumun = null; M.clear();
  if (isEvo(S.mode) && S.evo.ref === id) S.evo.ref = null;   // la de comparación pasa a ser otra
  if (keep && S.index.some(x => x[0] === keep)) { await selectMuni(keep); return; }   // al cambiar de año se conserva el municipio si existe
  await loadRx(); await loadEd(); render();
}
async function init() {
  document.querySelector('.ver').textContent = 'v21';   // marca visible: confirma que se ha cargado el JavaScript nuevo
  if (location.protocol === 'file:') $('#panel').innerHTML = '<p class="warn">Abre la aplicación desde un servidor local: <code>python3 -m http.server</code> y visita http://localhost:8000</p>';
  S.store = createStore(); M.init('map'); const els = await D.init(); S.els = els;   // v16: D.init registra también tipo, date y cartografía (js/convocatorias.js)
  // Un único selector. Si hay municipales y generales, se agrupan («Municipales» / «Generales»), cada grupo de la más reciente a la más antigua
  // (elections.json ya viene ordenado por fecha). Se abre la municipal más reciente, como hasta ahora.
  const opt = e => `<option value="${e.id}">${e.label}</option>`, of = t => els.filter(e => CV.tipoOf(e.id) === t);
  $('#elec').innerHTML = of('generales').length ? [['municipales', 'Municipales'], ['generales', 'Generales']].map(([t, l]) => of(t).length ? `<optgroup label="${l}">${of(t).map(opt).join('')}</optgroup>` : '').join('') : els.map(opt).join('');
  const first = of('municipales')[0] || els[0]; $('#elec').value = first.id;
  $('#elec').onchange = e => loadElection(e.target.value); await loadElection(first.id);
  $('#q').oninput = e => search(e.target.value);
  $('#q').onkeydown = e => { if (e.key === 'Enter') { const li = $('#results li[data-m]'); if (li) selectMuni(li.dataset.m); } };
  $('#results').onclick = e => { const li = e.target.closest('li[data-m]'); if (li) selectMuni(li.dataset.m); };
  $('#mode').onchange = e => { S.mode = e.target.value; S.tab = S.mode === 'participacion' ? 'resumen' : 'resultados'; const t = TOOL_ID(S.mode); if (t) S.tool = t; refresh(false); $('#panel').scrollTop = 0; };
  $('#cand').onchange = e => { S.cand = e.target.value; refresh(false); };
  $('#base').onchange = e => M.toggleBase(e.target.checked);
  // Socioeconómica: el año de renta está vinculado a las convocatorias (elegir un año abre una convocatoria de ese año; si la actual ya lo usa, no cambia)
  $('#sx').onchange = async e => {
    if (e.target.id === 'sxInd') { S.sx.ind = e.target.value; S.mode = S.sx.ind === 'renta' ? 'renta' : 'edu:' + S.sx.ind; if (S.muni && !S.muni.small) refresh(false); else render(); return; }   // indicador del mapa
    if (e.target.id !== 'rxYear' || !e.target.value) return; const id = RX.electionFor(e.target.value, S.els, S.election, CV.tipoOf(S.election));
    if (id && id !== S.election) { $('#elec').value = id; await loadElection(id); } };
  $('#cx').onchange = e => { const d = e.target.dataset;
    if (d.ax) { const sp = S.cx[d.ax]; sp[d.f] = e.target.value; if (d.f === 'kind') cxFix(sp); S.cx.note = ''; } else if (d.flt === 'incomplete') S.cx.excl = e.target.checked; renderCx(); };
  $('#cx').onclick = e => { const c = e.target.closest.bind(e.target), pr = c('[data-preset]'), w = c('[data-win]'), g = c('[data-grp]'), sw = c('[data-swap]'), rs = c('[data-resetf]');
    if (!(pr || w || g || sw || rs)) return;   // un clic sobre un desplegable (o cualquier zona sin acción) NO repinta: repintar destruiría el <select> recién abierto
    const ctx = cxCtx();
    if (pr) { const p = X.presets(ctx, S.dx.cod || S.cand).find(q => q.id === pr.dataset.preset); if (p) { S.cx.x = { ...p.x }; S.cx.y = { ...p.y }; S.cx.note = p.warn || ''; } }
    if (w) S.cx.win = toggleSet(S.cx.win, [...X.dataset(ctx, S.cx).winCounts.keys()], w.dataset.win);
    if (g) S.cx.grp = toggleSet(S.cx.grp, [...ctx.groups.map(q => q.id), X.WIN_NONE], g.dataset.grp);
    if (sw) [S.cx.x, S.cx.y] = [S.cx.y, S.cx.x];
    if (rs) { S.cx.excl = true; S.cx.win = null; S.cx.grp = null; }
    renderCx(); };
  $('#cx').onmouseover = $('#cx').onmousemove = e => { const c = e.target.closest('[data-tip]'), tip = $('#cxTip'); if (!c) { tip.hidden = true; return; }
    tip.textContent = c.dataset.tip; tip.hidden = false; const r = $('#cxChart').getBoundingClientRect?.() || { left: 0, top: 0 }; tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; };
  $('#cx').onmouseout = () => { $('#cxTip').hidden = true; };
  const dxTip = () => (S.dx.sub === 'votoeducacion' ? ['#veTip', '#veChart'] : ['#vrTip', '#vrChart']);   // gráfico de Voto y renta o de Voto y educación
  $('#dx').onmouseout = () => { const t = $(dxTip()[0]); if (t && t.dataset) t.hidden = true; };
  $('#dx').onmouseover = $('#dx').onmousemove = e => { const c = e.target.closest && e.target.closest('[data-tip]'), [ti, ch] = dxTip(), tip = $(ti); if (!tip || !tip.dataset) return; if (!c) { tip.hidden = true; return; }
    tip.textContent = c.dataset.tip; tip.hidden = false; const r = $(ch).getBoundingClientRect?.() || { left: 0, top: 0 }; tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; };
  $('#toolnav').onclick = e => { const b = e.target.closest('[data-tool]'); if (b) openTool(b.dataset.tool); };
  $('#tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { S.tab = b.dataset.tab; render(); $('#panel').scrollTop = 0; } };
  $('#panel').onclick = $('#toolbody').onclick = $('#hx').onclick = e => { const b = e.target.closest('[data-tm]'); if (b) { S.tabs = b.dataset.tm; render(); } if (e.target.matches('[data-clear]')) { S.sel.clear(); refresh(false); } if (e.target.closest('[data-closetool]')) { S.tool = null; render(); } const inf = e.target.closest('[data-info]'); if (inf) { S.info[inf.dataset.info] = !S.info[inf.dataset.info]; render(); } const vm = e.target.closest('[data-viewmode]'); if (vm) { S.mode = vm.dataset.viewmode; $('#mode').value = S.mode; refresh(false); } const g = e.target.closest('[data-viewg]'); if (g) { S.mode = 'g:' + g.dataset.viewg; $('#mode').value = S.mode; refresh(false); } };
  $('#panel').onchange = $('#toolbody').onchange = $('#hx').onchange = e => {
    if (e.target.dataset.cod) { e.target.checked ? S.sel.add(e.target.dataset.cod) : S.sel.delete(e.target.dataset.cod); S.mode = 'agregado'; $('#mode').value = 'agregado'; refresh(false); }
    if (e.target.dataset.sig) { S.store.set(e.target.dataset.sig, e.target.checked ? e.target.dataset.g : null); isG(S.mode) ? refresh(false) : render(); }
    if (e.target.dataset.evoc) { const set = e.target.dataset.evoc === 'cur' ? S.evo.selCur : S.evo.selRef; e.target.checked ? set.add(e.target.dataset.cod) : set.delete(e.target.dataset.cod); if (!isEvo(S.mode) || S.mode === 'comparab') { S.mode = 'evo'; $('#mode').value = 'evo'; } refresh(false); }
    if (e.target.dataset.evo === 'ref') { S.evo.ref = e.target.value; loadEvo().then(() => refresh(false)); }
  };
  document.querySelector('.main-nav').onclick = e => { const b = e.target.closest('[data-view]'); if (b) setPage(b.dataset.view); };
  $('#dh').onchange = e => { if (e.target.id === 'dhCand') { S.dh.cod = e.target.value; S.dh.extra = 0; } if (e.target.id === 'dhExtra') S.dh.extra = Math.max(0, Math.floor(+e.target.value || 0)); renderDh(); };
  $('#dh').onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; S.dh.extra = b.dataset.act === 'need' ? H.needed(S) : 0; renderDh(); };
  // Diagnóstico: pestañas, candidatura, filtros y tablas. Un clic sobre un desplegable NO repinta (solo los botones con acción).
  $('#dxnav').onclick = e => { const b = e.target.closest('[data-dxsub]'); if (b && b.dataset.dxsub !== S.dx.sub) setDxSub(b.dataset.dxsub); };
  $('#dxnav').onchange = e => { if (e.target.id !== 'dxCand') return; S.dx.cod = e.target.value; S.dx.sigBy[S.election] = S.cands[S.dx.cod]; S.dx.rival = null; S.dx.cat = ''; S.dx.all = false;
    renderDxNav(); if (dxCruces()) { initCx(); renderCx(); } else refresh(false); };
  $('#dx').onclick = e => { const c = s => e.target.closest(s), inf = c('[data-dxinfo]'), so = c('[data-dxsort]'), sec = c('[data-dxsec]'), go = c('[data-dxgo]'), mp = c('[data-dxmap]');
    const em = c('[data-evmet]');
    const esc_ = c('[data-evscope]'), del = c('[data-evdel]');
    if (em) { S.ev.metric = em.dataset.evmet; renderDx(); } else if (c('[data-evall]')) { for (const k of Object.keys(S.ev.inc)) { S.ev.inc[k] = true; S.ev.incUser[k] = true; } renderDx(); }
    else if (esc_) { S.ev.scope = esc_.dataset.evscope; renderDx(); }
    else if (del) { S.ev.cmp = S.ev.cmp.filter(x => x.uid !== del.dataset.evdel); renderDx(); }
    else if (c('[data-evclear]')) { for (const k of Object.keys(S.ev.sel)) S.ev.sel[k] = ''; S.ev.sigBy = {}; for (const x of S.ev.cmp) { for (const k of Object.keys(x.sel)) x.sel[k] = ''; x.sigBy = {}; } renderDx(); }
    else if (inf) { S.info[inf.dataset.dxinfo] = !S.info[inf.dataset.dxinfo]; renderDx(); }
    else if (so) { const k = so.dataset.dxsort, F = S.dx.sort; S.dx.sort = { k, dir: F.k === k ? -F.dir : (k === 'id' || k === 'dist' || k === 'cat' ? 1 : -1) }; renderDx(); }
    else if (c('[data-dxall]')) { S.dx.all = !S.dx.all; renderDx(); }
    else if (go) setDxSub(go.dataset.dxgo);
    else if (mp) { S.mode = mp.dataset.dxmap; S.dx.mapMode[S.dx.sub] = S.mode; refresh(false); }
    else if (sec) dxFocus(sec.dataset.dxsec); };
  const evPick = id => { S.ev.sec = id; S.ev.scope = 'sec'; if (S.dx.sub !== 'evolucion') setDxSub('evolucion'); else refresh(false); };
  $('#map').onclick = e => { const b = e.target.closest && e.target.closest('[data-evpick]'); if (b) evPick(b.dataset.evpick); };
  $('#dx').onkeydown = e => { const sec = e.key === 'Enter' && e.target.closest('[data-dxsec]'); if (sec) dxFocus(sec.dataset.dxsec); };
  $('#dx').onchange = e => { const t = e.target, ds = t.dataset;
    if (t.id === 'veInd') { S.dx.edInd = t.value; if (isEd(S.mode)) S.mode = 'edu:' + t.value; refresh(false); return; }   // Voto y educación: indicador (conclusión, gráfico, mapa y Síntesis)
    if (ds.evinc) { S.ev.inc[ds.evinc] = t.checked; S.ev.incUser[ds.evinc] = true; renderDx(); return; }
    if (ds.evsel) { S.ev.sel[ds.evsel] = t.value; const r = S.ev.raw[ds.evsel].res; if (t.value && r) S.ev.sigBy[ds.evsel] = r.cands[t.value]; else delete S.ev.sigBy[ds.evsel]; renderDx(); return; }
    if ('evadd' in ds) { if (!t.value || S.ev.cmp.length >= EVD.MAX_CMP) return; const uid = 'c' + (++S.ev.seq), x = { uid, sel: {}, sigBy: {} };
      if (t.value !== '*') { x.sel[S.election] = t.value; x.sigBy[S.election] = S.cands[t.value]; } S.ev.cmp.push(x); renderDx(); return; }
    if (ds.evcsel) { const x = S.ev.cmp.find(q => q.uid === ds.evs); if (!x) return; x.sel[ds.evcsel] = t.value; const r = S.ev.raw[ds.evcsel].res; if (t.value && r) x.sigBy[ds.evcsel] = r.cands[t.value]; else delete x.sigBy[ds.evcsel]; renderDx(); return; }
    if ('evsec' in ds) { S.ev.sec = t.value; refresh(false); if (t.value) dxFocus(t.value); return; }
    const k = ds.dxf; if (!k) return;
    if (k === 'thr') { const v = +String(e.target.value).replace(',', '.'); if (!(v > 0)) return; S.dx.thr = v; } else S.dx[k] = e.target.value;
    if (k === 'cat' || k === 'dist') S.dx.all = false;
    if (k === 'rival' || k === 'thr') refresh(false); else renderDx(); };
  window.addEventListener('resize', M.resize);
}
init().catch(err => { $('#panel').innerHTML = `<p class="warn">No se pudieron cargar los datos: ${U.esc(err.message)}. Ejecuta pipeline/build_data.py y sirve la carpeta con un servidor local.</p>`; });
