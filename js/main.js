// Orquestación: estado, selección de municipio, modalidades de mapa y paneles.
import * as D from './data.js?v=13'; import * as C from './calc.js?v=13'; import { classify } from './strength.js?v=13'; import * as M from './map.js?v=13'; import * as U from './ui.js?v=13'; import { createStore } from './store.js?v=13'; import * as H from './dhondt_view.js?v=13'; import * as T from './territorio.js?v=13'; import * as FV from './fortaleza_view.js?v=13'; import * as X from './cruce.js?v=13'; import * as XV from './cruce_view.js?v=13'; import * as E from './evolucion.js?v=13'; import * as EV from './evolucion_view.js?v=13'; import * as DG from './diagnostico.js?v=13'; import * as DV from './diagnostico_view.js?v=13';
const $ = s => document.querySelector(s);
const BLUES = ['#eff3ff', '#bdd7e7', '#6baed6', '#3182bd', '#08519c'], GREENS = ['#edf8e9', '#bae4b3', '#74c476', '#31a354', '#006d2c'], PURPLES = ['#f2f0f7', '#cbc9e2', '#9e9ac8', '#756bb1', '#54278f'], REDS = ['#fee5d9', '#fcae91', '#fb6a4a', '#de2d26', '#a50f15'], GREYS = ['#f7f7f7', '#d9d9d9', '#bdbdbd', '#737373', '#252525'];
const GRAMP = { izq: REDS, der: BLUES, na: GREYS }, isG = m => m.startsWith('g:');
const ORANGES = ['#feedde', '#fdbe85', '#fd8d3c', '#e6550d', '#a63603'];
const RAMP = { participacion: GREENS, votos: BLUES, pct: BLUES, agregado: PURPLES, peso: ORANGES };
const CATCOL = { fuerte: '#0b4f9c', medio: '#7fb2de', debil: '#dbe9f6', sin: '#d9d9d9', na: '#d9d9d9' };
const S = { election: null, index: [], cumun: null, muni: null, cands: {}, base: null, geo: [], provName: '', mode: 'participacion', cand: null, sel: new Set(), tab: 'resultados', tabs: 'abs', info: {}, tool: null, fsub: 'indicadores', fall: false, cmp: { a: null, b: null, map: 'fuerte' }, useAgg: false, val: null, view: null, names: {}, dh: { cod: null, extra: 0 }, page: 'mapa', store: null, els: [], nac: {}, evo: { ref: null, others: [], selCur: new Set(), selRef: new Set(), refMuni: null, refCands: {}, refNames: {}, refNac: {}, table: null, idx: {}, viewIsOld: false }, geoNr: new Set(), cx: { x: { kind: 'part' }, y: { kind: 'part' }, excl: true, win: null, grp: null, note: '' },
  dx: { sub: 'situacion', cod: null, sigBy: {}, rival: null, thr: DG.CRIT.thr, cat: '', dist: '', sort: { k: 'pct', dir: -1 }, all: false, mapMode: {} } };
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const isEvo = m => ['evo', 'evopart', 'comparab'].includes(m), isDx = m => m.startsWith('dx:');
// Diagnóstico: modalidad de mapa por defecto de cada subapartado (Cruces no usa el mapa)
const DXMODE = { situacion: 'pct', fortalezas: 'dx:cat', competitividad: 'dx:riv', sintesis: 'dx:cat' };
const dxOn = () => S.page === 'diagnostico', dxCruces = () => dxOn() && S.dx.sub === 'cruces', dxMap = () => dxOn() && !dxCruces();
const TOOL_ID = m => isG(m) ? 'ideologia' : m === 'agregado' ? 'suma' : ['fortaleza', 'peso', 'comp'].includes(m) ? 'fortaleza' : null;
const groupCods = g => Object.keys(S.muni.off || {}).filter(c => S.store.groupOf(S.cands[c]) === g);
const groupName = g => S.store.groups().find(x => x.id === g)?.name || g;

function targetCods() { if (dxOn() && (S.mode === 'pct' || isDx(S.mode))) return [S.dx.cod]; if (isG(S.mode)) return groupCods(S.mode.slice(2)); return S.mode === 'agregado' || ((S.mode === 'fortaleza' || S.mode === 'peso') && S.useAgg) ? [...S.sel] : [S.cand]; }
const COMPCOL = { ambas: '#7b3294', A: '#1f77b4', B: '#ff7f0e', ninguna: '#e0e0e0', igual: '#e0e0e0' };
// ---- Comparación territorial (Fortaleza): A y B pueden ser una candidatura o una agrupación de Ideología
const cmpCods = k => !k ? [] : k.startsWith('g:') ? groupCods(k.slice(2)) : [k.slice(2)];
const cmpName = k => !k ? '—' : k.startsWith('g:') ? groupName(k.slice(2)) : (S.cands[k.slice(2)] || k.slice(2));
const cmpOptions = () => [...C.resultRows(S.muni, S.cands).map(r => ['c:' + r.cod, r.siglas]), ...S.store.groups().map(g => ['g:' + g.id, 'Ideología: ' + g.name])];
const cmpData = () => ({ data: T.compare(S.muni.s, cmpCods(S.cmp.a), cmpCods(S.cmp.b)), names: { A: cmpName(S.cmp.a), B: cmpName(S.cmp.b) }, a: S.cmp.a, b: S.cmp.b, map: S.cmp.map, options: cmpOptions() });
function initCmp() { if (!S.muni || !S.muni.off) return; const L = C.resultRows(S.muni, S.cands); S.cmp = { a: L[0] ? 'c:' + L[0].cod : null, b: L[1] ? 'c:' + L[1].cod : (L[0] ? 'c:' + L[0].cod : null), map: 'fuerte' }; S.fall = false; }
function fortCtx() { const cods = S.useAgg ? [...S.sel] : [S.cand]; return { P: T.profile(S.muni.s, cods), official: cods.reduce((a, c) => a + ((S.muni.off[c] || [0])[0]), 0), cods, label: cods.map(c => S.cands[c] || c).join(' + '), useAgg: S.useAgg, all: S.fall, cmp: S.fsub === 'comparacion' ? cmpData() : null }; }

// ---- Valores del mapa: Fortaleza, peso y comparación salen de js/territorio.js (los mismos números que las tablas)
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
  const key = [S.election, S.cumun, S.dx.cod, S.dx.rival, S.dx.thr, sigs].join('#');
  if (dxCache.key !== key) dxCache = { key, R: DG.diagnose({ m: S.muni, cands: S.cands, cod: S.dx.cod, groupOf: s => S.store.groupOf(s), groups: S.store.groups(), rival: S.dx.rival, thr: S.dx.thr, secLabel: U.secLabel }) };
  return dxCache.R;
}
function computeDx() {
  const R = dxResult(), vals = {}, v = { vals, cods: [S.dx.cod], label: S.cands[S.dx.cod] || '' };
  if (!R || R.na) { v.legend = { title: 'Diagnóstico', items: [] }; return v; }
  if (S.mode === 'dx:cat') {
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
  if (isEvo(S.mode)) return computeEvo();
  if (isDx(S.mode)) return computeDx();
  const secs = S.muni.s, cods = targetCods(), vals = {}, prof = ['fortaleza', 'peso'].includes(S.mode) ? T.profile(secs, cods) : null, cmp = S.mode === 'comp' ? cmpData() : null;
  const rowOf = cmp && !cmp.data.na ? Object.fromEntries(cmp.data.rows.map(r => [r.id, r])) : {};
  for (const [id, s] of Object.entries(secs)) {
    const t = C.totals(s), vs = C.votesOf(s, cods), pr = prof && prof.byId[id];
    if (S.mode === 'participacion') vals[id] = t.part;
    else if (S.mode === 'votos') vals[id] = vs;
    else if (S.mode === 'fortaleza') vals[id] = pr ? { cat: pr.cat, idx: pr.idx } : { cat: 'sin', idx: null };   // sección sin votos válidos: sin clasificar (no es un 0)
    else if (S.mode === 'peso') vals[id] = pr ? pr.peso : null;
    else if (S.mode === 'comp') vals[id] = rowOf[id] ? T.compCat(rowOf[id], S.cmp.map) : null;
    else vals[id] = C.pct(vs, t.validos);
  }
  const label = isG(S.mode) ? groupName(S.mode.slice(2)) : cods.map(c => S.cands[c] || c).join(' + ');
  const v = { vals, P: prof, cmp, rowOf, cods, label, V: prof ? prof.V : C.votesOf(S.base, cods), BV: prof ? prof.BV : S.base[3] + S.base[1] };
  if (S.mode === 'fortaleza') v.legend = { title: 'Fortaleza', items: [['fuerte', 'Fuerte · índice > 1,5'], ['medio', 'Medio · 0,5 – 1,5'], ['debil', 'Débil · índice < 0,5'], ['sin', v.V === 0 ? 'No aplicable' : 'Sin clasificar']].map(([k, l]) => ({ color: CATCOL[k], label: l })) };
  else if (S.mode === 'comp') {
    const nm = cmp.names, e = U.esc, its = S.cmp.map === 'fuerte' ? [['ambas', 'Ambas con presencia elevada'], ['A', 'Solo ' + e(nm.A)], ['B', 'Solo ' + e(nm.B)], ['ninguna', 'Ninguna']] : [['A', 'Mayor índice: ' + e(nm.A)], ['B', 'Mayor índice: ' + e(nm.B)], ['igual', 'Igual']];
    v.legend = { title: S.cmp.map === 'fuerte' ? 'Comparación · presencia elevada (índice > 1,5)' : 'Comparación · quién tiene mayor índice', items: cmp.data.na ? [{ color: '#d9d9d9', label: 'No aplicable (una candidatura sin votos)' }] : its.map(([k, l]) => ({ color: COMPCOL[k], label: l })) };
  } else {
    const br = C.breaks(Object.values(vals)), ramp = isG(S.mode) ? GRAMP[S.mode.slice(2)] || GREYS : RAMP[S.mode], f = S.mode === 'votos' ? U.n0 : S.mode === 'peso' ? (x => U.p2(x) + ' %') : U.p1;
    v.br = br; v.ramp = ramp;
    const title = isG(S.mode) ? `${v.label}: % s/ válidos` : { participacion: 'Participación (%)', votos: 'Votos: ' + v.label, pct: '% s/ válidos: ' + v.label, agregado: 'Suma (% s/ válidos): ' + v.label, peso: 'Peso de la sección en el voto de ' + v.label }[S.mode];
    v.legend = { title, items: br.length < 2 ? [] : br.slice(0, -1).map((b, i) => ({ color: ramp[Math.min(i, 4)], label: `${f(b)} – ${f(br[i + 1])}` })) };
  }
  return v;
}
const styleFn = id => {
  const base = { weight: .6, color: '#555', fillOpacity: .78 }, v = S.view;
  if (S.geoNr.has(id)) return { ...base, fillColor: '#bbb', fillOpacity: .3, dashArray: '3' };
  const x = v.vals[id];
  if (isEvo(S.mode)) {   // ruptura de la serie: gris con borde rojo discontinuo; cautela: borde ámbar discontinuo
    if (x.lvl === 'N') return { ...base, fillColor: '#e0e0e0', fillOpacity: .55, color: '#d6001c', weight: 1.4, dashArray: '4 3' };
    const fill = S.mode === 'comparab' ? LVCOL[x.lvl] : x.d == null ? '#e0e0e0' : DIV[Math.min(C.classIndex(x.d, v.br), 4)];
    return x.lvl === 'P' ? { ...base, fillColor: fill, color: '#d98b00', weight: 2, dashArray: '5 3' } : { ...base, fillColor: fill };
  }
  if (S.mode === 'dx:cat') return { ...base, fillColor: x ? DV.DXCOL[x.cat] || '#d9d9d9' : '#d9d9d9' };
  if (S.mode === 'dx:riv') return { ...base, fillColor: x && v.br && v.br.length > 1 ? DIV[Math.min(C.classIndex(x.d, v.br), 4)] : '#d9d9d9' };
  if (S.mode === 'fortaleza') return { ...base, fillColor: CATCOL[x.cat] };
  if (S.mode === 'comp') return { ...base, fillColor: x == null ? '#d9d9d9' : COMPCOL[x] };
  return { ...base, fillColor: x == null ? '#d9d9d9' : v.ramp[Math.min(C.classIndex(x, v.br), 4)] };
};
const evoText = x => x.lvl === 'N' ? 'no comparable: datos no disponibles' : S.mode === 'comparab' ? E.LEVELS[x.lvl].toLowerCase() + ' (IoU ' + U.p2(x.iou) + ')'
  : (x.d == null ? 'sin dato' : (x.d > 0 ? '+' : '') + U.p2(x.d) + ' puntos') + (x.lvl === 'P' ? ' · con cautela' : '');
const valText = id => {
  const x = S.view.vals[id], nm = S.view.cmp && S.view.cmp.names;
  if (isEvo(S.mode)) return evoText(x);
  if (S.mode === 'dx:cat') return x ? `${U.p1(x.pct)} · ${DG.CATS[x.cat]}` : 'sin votos válidos';
  if (S.mode === 'dx:riv') return x ? `${U.p1(x.pc)} frente a ${U.p1(x.pr)} (${x.d > 0 ? '+' : ''}${U.p2(x.d)} p.)` : 'sin votos válidos';
  if (S.mode === 'fortaleza') return U.CAT_TXT[x.cat] + (x.idx != null ? ' · índice ' + U.p2(x.idx) : '');
  if (S.mode === 'comp') return x == null ? 'sin datos' : ({ ambas: 'ambas con presencia elevada', A: S.cmp.map === 'fuerte' ? 'destaca ' + nm.A : 'mayor índice: ' + nm.A, B: S.cmp.map === 'fuerte' ? 'destaca ' + nm.B : 'mayor índice: ' + nm.B, ninguna: 'ninguna destaca', igual: 'igual índice' })[x];
  if (S.mode === 'peso') return x == null ? 'sin datos' : U.p2(x) + ' % del voto de la candidatura';
  return x == null ? 'sin datos' : S.mode === 'votos' ? U.n0(x) + ' votos' : U.p1(x);
};
const popFn = id => {
  const s = S.muni.s[id]; if (!s) return `<b>${U.secLabel(id)}</b><p class="warn">Sin resultados electorales para esta sección.</p>`;
  const v = S.view, t = C.totals(s); let extra = '';
  if (isEvo(S.mode)) {
    const x = v.vals[id], ref = evoLabel(S.evo.ref), cur = evoLabel(S.election);
    if (x.lvl === 'N') extra = `<p class="tgt"><b>Comparación con ${U.esc(ref)}: datos no disponibles.</b><br>${x.iou != null ? `La sección con el mismo código cambió de límites (IoU ${U.p2(x.iou)} &lt; 0,95).` : 'No hay ninguna sección equivalente (IoU ≥ 0,95) en la otra convocatoria.'} No se calculan variaciones ni se reparten votos.</p>`;
    else { const f = S.mode === 'comparab' ? null : (S.mode === 'evopart' ? 'Participación' : 'Selección (% s/ válidos)');
      extra = `<p class="tgt"><b>${E.LEVELS[x.lvl]}</b> con ${U.esc(ref)} (IoU ${U.p2(x.iou)})${x.other !== id ? `<br>En ${U.esc(ref)} es la ${U.secLabel(x.other)} (cambió de código)` : ''}${x.lvl === 'P' ? '<br>⚠ Límites ligeramente distintos: interpreta la variación con cautela.' : ''}
        ${f ? `<br>${f}: ${U.esc(cur)} ${x.cur == null ? '—' : U.p2(x.cur) + ' %'} · ${U.esc(ref)} ${x.ref == null ? '—' : U.p2(x.ref) + ' %'}<br>Variación: <b>${x.d == null ? '—' : (x.d > 0 ? '+' : '') + U.p2(x.d) + ' puntos'}</b>` : ''}</p>`; }
    return U.popup(S, id, s, extra);
  }
  if (S.mode === 'dx:cat' || S.mode === 'dx:riv') {
    const x = v.vals[id], nm = U.esc(v.label);
    extra = !x ? '<p class="tgt">Sección sin votos válidos: no se clasifica.</p>' : S.mode === 'dx:cat'
      ? `<p class="tgt"><b>${nm}</b>: ${U.n0(x.v)} votos · ${U.p2(x.pct)} %<br>Diferencia con su media municipal: <b>${x.d > 0 ? '+' : ''}${U.p2(x.d)} puntos</b> (z = ${U.p2(x.z)})<br>Clasificación: <b>${DG.CATS[x.cat]}</b></p>`
      : `<p class="tgt"><b>${nm}</b> ${U.p2(x.pc)} % · <b>${U.esc(v.rival)}</b> ${U.p2(x.pr)} %<br>Diferencia: <b>${x.d > 0 ? '+' : ''}${U.p2(x.d)} puntos</b>${x.near ? ' · resultados próximos' : ''}</p>`;
    return U.popup(S, id, s, extra);
  }
  if (S.mode === 'comp') {
    const r = v.rowOf[id], nm = v.cmp.names, line = (n, q) => `<b>${U.esc(n)}</b>: ${U.p2(q.pct)} % · índice ${U.p2(q.idx)} (${U.CAT_TXT[q.cat]})`;
    extra = r ? `<p class="tgt">${line(nm.A, r.a)}<br>${line(nm.B, r.b)}</p>` : '<p class="tgt">Comparación no disponible (sección sin votos válidos o candidatura sin votos).</p>';
    return U.popup(S, id, s, extra);
  }
  const vs = C.votesOf(s, v.cods);
  if (S.mode !== 'participacion') extra = `<p class="tgt"><b>${U.esc(v.label)}</b>: ${U.n0(vs)} votos · ${U.p2(C.pct(vs, t.validos))} %`;
  if (S.mode === 'fortaleza' || S.mode === 'peso') {
    const pr = v.P.byId[id];
    if (!pr) extra += '<br>Sección sin votos válidos: sin clasificar';
    else extra += v.V === 0 ? '<br>Fortaleza: no aplicable (0 votos en el municipio)' : `<br>Media municipal: ${U.p2(v.P.pctMuni)} %<br>Índice de fortaleza: <b>${U.p2(pr.idx)}</b> → <b>${U.CAT_TXT[pr.cat]}</b><br>Peso en el voto de la candidatura: <b>${U.p2(pr.peso)} %</b>`;
  }
  return U.popup(S, id, s, extra + (extra ? '</p>' : ''));
};

function render() {
  const p = $('#panel'), top = p.scrollTop; $('#tabs').innerHTML = U.tabsHtml(S.tab);
  if (!S.muni) p.innerHTML = '<p class="mut">Busca un municipio para ver sus resultados.</p>';
  else if (S.muni.small || S.tab === 'resumen') p.innerHTML = U.resumen(S);
  else p.innerHTML = U.resultados(S);
  p.scrollTop = top;   // al repintar no se pierde la posición de desplazamiento
  renderTools(); renderHx(); renderDx();
}
// Menú inferior: independiente de la pestaña lateral (misma lógica de cálculo, solo cambia dónde se monta)
function renderTools() {
  const body = $('#toolbody'), top = body.scrollTop; $('#toolnav').innerHTML = U.toolNav(S);
  if (!S.tool) { body.hidden = true; body.innerHTML = ''; }
  else { body.innerHTML = U.toolPanel(S, S.store, !S.muni || S.muni.small ? '' : S.tool === 'fortaleza' ? FV.html(S, fortCtx()) : ''); body.hidden = false; body.scrollTop = top; }
  M.resize();
}
function openTool(id) {
  if (S.tool === id) { S.tool = null; render(); return; }   // pulsar de nuevo la herramienta activa la cierra
  S.tool = id;
  if (S.muni && !S.muni.small) { S.mode = id === 'ideologia' ? (isG(S.mode) ? S.mode : 'g:izq') : id === 'suma' ? 'agregado' : 'fortaleza'; $('#mode').value = S.mode; refresh(false); } else render();
}
function refresh(redraw) {
  if (!S.muni || S.muni.small) { render(); return; }
  S.view = compute(); M.showLegend(S.view.legend);
  if (redraw) M.draw(S.geo, styleFn, id => U.secLabel(id) + ' · ' + (S.geoNr.has(id) ? 'sin resultados' : valText(id)), popFn); else M.restyle(styleFn);
  render();
}
async function selectMuni(cumun) { await selectMuni0(cumun); renderDh(); renderCx(); renderDx(); }
async function selectMuni0(cumun) {
  const e = S.index.find(x => x[0] === cumun); S.cumun = cumun; S.provName = e[2]; $('#q').value = e[1] + ' (' + e[2] + ')'; $('#results').hidden = true;
  S.muni = null; S.geo = []; M.clear();
  if (e[3] === 0) { S.tab = 'resumen'; $('#panel').innerHTML = `<h2>${U.esc(e[1])}</h2><p class="sub">${U.esc(e[2])}</p><p class="warn">Este municipio tiene polígono en la cartografía pero no aparece en ningún fichero de resultados.</p>`; $('#tabs').innerHTML = U.tabsHtml('resumen'); return; }
  const { res, geo } = await D.province(S.election, cumun.slice(0, 2));
  S.muni = res.muni[cumun]; S.cands = res.cands; S.names = res.names || {}; S.nac = res.nac || {};
  if (S.muni.small) { S.tab = 'resumen'; refresh(true); return; }
  S.geo = geo.features.filter(f => f.properties.id.startsWith(cumun)); S.geoNr = new Set(S.geo.filter(f => f.properties.nr).map(f => f.properties.id));
  S.base = C.sumSections(S.muni.s);
  const rows = C.resultRows(S.muni, S.cands); S.cand = rows[0]?.cod; S.sel = new Set(S.cand ? [S.cand] : []);
  $('#cand').innerHTML = rows.map(r => `<option value="${r.cod}">${U.esc(r.siglas)} (${U.n0(r.votos)})</option>`).join('');
  S.dh = { cod: S.cand, extra: 0 }; initDx(rows); initCx(); initCmp(); await loadEvo(); S.tab = 'resultados'; refresh(true);
}
// Carga la convocatoria de comparación (solo resultados) y la tabla de comparabilidad de la pareja; la selección de candidaturas empieza vacía
async function loadEvo() {
  const V = S.evo; V.others = S.els.filter(e => e.id !== S.election); V.selCur = new Set(); V.selRef = new Set(); V.refMuni = null; V.table = null; V.idx = {};
  if (!V.others.length) { V.ref = null; return; }
  if (!V.others.some(o => o.id === V.ref)) V.ref = V.others[0].id;
  if (!S.muni || S.muni.small) return;
  const p = S.cumun.slice(0, 2), [old, nw] = E.pairOf(S.election, V.ref);
  const [res, table] = await Promise.all([D.results(V.ref, p).catch(() => null), D.comparability(old, nw, p)]);
  V.refMuni = res && res.muni[S.cumun] || null; V.refCands = res ? res.cands : {}; V.refNames = res && res.names || {}; V.refNac = res && res.nac || {};
  V.table = table; V.viewIsOld = old === S.election; V.idx = E.matchIndex(table, V.viewIsOld);
}
function search(q) {
  const box = $('#results'), n = norm(q.trim()); if (n.length < 2) { box.hidden = true; return; }
  const hits = S.index.filter(x => norm(x[1]).startsWith(n)).concat(S.index.filter(x => !norm(x[1]).startsWith(n) && norm(x[1]).includes(n))).slice(0, 12);
  box.innerHTML = hits.map(x => `<li data-m="${x[0]}">${U.esc(x[1])} <span>${U.esc(x[2])}${x[3] === 1 ? ' · sin mapa (<250 hab.)' : x[3] === 0 ? ' · sin resultados' : ''}</span></li>`).join('') || '<li class="mut">Sin coincidencias</li>'; box.hidden = false;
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
function renderDx() {
  if (!dxMap()) return; const box = $('#dx'), top = box.scrollTop;
  S.elLabel = evoLabel(S.election); box.innerHTML = DV.html(S, dxResult()); box.scrollTop = top;
}
// Localizar una sección de las tablas en el mapa (en pantallas estrechas el mapa queda arriba: se desplaza hasta él)
function dxFocus(id) { if (M.focus(id) && window.innerWidth && window.innerWidth <= 900) $('#map').scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }
function setDxSub(sub) {
  const was = dxCruces(); S.dx.sub = sub;
  if (sub !== 'cruces') { S.mode = S.dx.mapMode[sub] || DXMODE[sub]; }
  if (was !== dxCruces()) { setPage('diagnostico'); return; }
  layout(); renderDxNav(); if (dxCruces()) renderCx(); else { $('#dx').scrollTop = 0; refresh(false); }
}
function layout() {
  const p = S.page, map = p === 'mapa' || p === 'historico' || dxMap();
  $('main').hidden = !map; $('#hx').hidden = p !== 'historico'; $('#dx').hidden = !dxMap(); $('#dh').hidden = p !== 'concejales'; $('#cx').hidden = !dxCruces(); $('#toolbar').hidden = p !== 'mapa';
  document.body.dataset.view = p; document.body.dataset.dxsub = dxOn() ? S.dx.sub : '';
  return map;
}
function setPage(p) {
  if (p === 'cruce') { S.dx.sub = 'cruces'; p = 'diagnostico'; }                                   // compatibilidad: el antiguo «Análisis» vive ahora en Diagnóstico › Cruces
  if (p === 'historico' && !isEvo(S.mode)) S.mode = 'comparab';                                   // los modos del histórico solo viven en esta sección
  if (p === 'diagnostico' && S.dx.sub !== 'cruces') S.mode = S.dx.mapMode[S.dx.sub] || DXMODE[S.dx.sub];   // y los del diagnóstico, en la suya
  if (p === 'mapa' && (isEvo(S.mode) || isDx(S.mode) || S.page === 'diagnostico')) { S.mode = 'participacion'; $('#mode').value = S.mode; }   // al volver a Mapa se parte de la participación
  S.page = p; const map = layout(); renderDxNav();
  if (map) { M.resize(); if (S.muni && !S.muni.small) refresh(true); else render(); } else { renderDh(); renderCx(); }
}
async function loadElection(id) {
  const keep = S.cumun; S.election = id; S.index = await D.index(id); S.val = await D.validation(id); S.store.setElection(id); S.muni = null; S.cumun = null; M.clear();
  if (isEvo(S.mode) && S.evo.ref === id) S.evo.ref = null;   // la de comparación pasa a ser otra
  if (keep && S.index.some(x => x[0] === keep)) { await selectMuni(keep); return; }   // al cambiar de año se conserva el municipio si existe
  render();
}
async function init() {
  document.querySelector('.ver').textContent = 'v13';   // marca visible: confirma que se ha cargado el JavaScript nuevo
  if (location.protocol === 'file:') $('#panel').innerHTML = '<p class="warn">Abre la aplicación desde un servidor local: <code>python3 -m http.server</code> y visita http://localhost:8000</p>';
  S.store = createStore(); M.init('map'); const els = await D.elections(); S.els = els; $('#elec').innerHTML = els.map(e => `<option value="${e.id}">${e.label}</option>`).join('');
  $('#elec').onchange = e => loadElection(e.target.value); await loadElection(els[0].id);
  $('#q').oninput = e => search(e.target.value);
  $('#q').onkeydown = e => { if (e.key === 'Enter') { const li = $('#results li[data-m]'); if (li) selectMuni(li.dataset.m); } };
  $('#results').onclick = e => { const li = e.target.closest('li[data-m]'); if (li) selectMuni(li.dataset.m); };
  $('#mode').onchange = e => { S.mode = e.target.value; S.tab = S.mode === 'participacion' ? 'resumen' : 'resultados'; const t = TOOL_ID(S.mode); if (t) S.tool = t; if (S.mode === 'peso') S.fsub = 'concentracion'; if (S.mode === 'comp') S.fsub = 'comparacion'; refresh(false); $('#panel').scrollTop = 0; };
  $('#cand').onchange = e => { S.cand = e.target.value; refresh(false); };
  $('#base').onchange = e => M.toggleBase(e.target.checked);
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
  $('#toolnav').onclick = e => { const b = e.target.closest('[data-tool]'); if (b) openTool(b.dataset.tool); };
  $('#tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { S.tab = b.dataset.tab; render(); $('#panel').scrollTop = 0; } };
  $('#panel').onclick = $('#toolbody').onclick = $('#hx').onclick = e => { const b = e.target.closest('[data-tm]'); if (b) { S.tabs = b.dataset.tm; render(); } if (e.target.matches('[data-clear]')) { S.sel.clear(); refresh(false); } if (e.target.closest('[data-closetool]')) { S.tool = null; render(); } const fs = e.target.closest('[data-fsub]'); if (fs) { S.fsub = fs.dataset.fsub; render(); } if (e.target.closest('[data-fall]')) { S.fall = !S.fall; render(); } const inf = e.target.closest('[data-info]'); if (inf) { S.info[inf.dataset.info] = !S.info[inf.dataset.info]; render(); } const vm = e.target.closest('[data-viewmode]'); if (vm) { S.mode = vm.dataset.viewmode; $('#mode').value = S.mode; refresh(false); } const g = e.target.closest('[data-viewg]'); if (g) { S.mode = 'g:' + g.dataset.viewg; $('#mode').value = S.mode; refresh(false); } };
  $('#panel').onchange = $('#toolbody').onchange = $('#hx').onchange = e => {
    if (e.target.dataset.cod) { e.target.checked ? S.sel.add(e.target.dataset.cod) : S.sel.delete(e.target.dataset.cod); S.mode = 'agregado'; $('#mode').value = 'agregado'; refresh(false); }
    if (e.target.dataset.sig) { S.store.set(e.target.dataset.sig, e.target.checked ? e.target.dataset.g : null); isG(S.mode) ? refresh(false) : render(); }
    if (e.target.dataset.cmp) { S.cmp[e.target.dataset.cmp] = e.target.value; S.mode === 'comp' ? refresh(false) : render(); }
    if (e.target.id === 'useAgg') { S.useAgg = e.target.checked; refresh(false); }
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
    if (inf) { S.info[inf.dataset.dxinfo] = !S.info[inf.dataset.dxinfo]; renderDx(); }
    else if (so) { const k = so.dataset.dxsort, F = S.dx.sort; S.dx.sort = { k, dir: F.k === k ? -F.dir : (k === 'id' || k === 'dist' || k === 'cat' ? 1 : -1) }; renderDx(); }
    else if (c('[data-dxall]')) { S.dx.all = !S.dx.all; renderDx(); }
    else if (go) setDxSub(go.dataset.dxgo);
    else if (mp) { S.mode = mp.dataset.dxmap; S.dx.mapMode[S.dx.sub] = S.mode; refresh(false); }
    else if (sec) dxFocus(sec.dataset.dxsec); };
  $('#dx').onkeydown = e => { const sec = e.key === 'Enter' && e.target.closest('[data-dxsec]'); if (sec) dxFocus(sec.dataset.dxsec); };
  $('#dx').onchange = e => { const k = e.target.dataset.dxf; if (!k) return;
    if (k === 'thr') { const v = +String(e.target.value).replace(',', '.'); if (!(v > 0)) return; S.dx.thr = v; } else S.dx[k] = e.target.value;
    if (k === 'cat' || k === 'dist') S.dx.all = false;
    if (k === 'rival' || k === 'thr') refresh(false); else renderDx(); };
  window.addEventListener('resize', M.resize);
}
init().catch(err => { $('#panel').innerHTML = `<p class="warn">No se pudieron cargar los datos: ${U.esc(err.message)}. Ejecuta pipeline/build_data.py y sirve la carpeta con un servidor local.</p>`; });
