// Evolución entre convocatorias: interfaz (HTML). No calcula; recibe valores de js/evolucion.js.
import { esc, n0, p1, p2 } from './ui.js?v=18';
import { muniRow, muniDelta, levelCounts, byDate } from './evolucion.js?v=18';
import { mixedTypes, MIXED_WARN } from './convocatorias.js?v=18';

const sgn = (x, f) => x == null ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '±') + f(Math.abs(x));
function candList(side, d, sel) {
  if (!d.muni || d.muni.small || !d.muni.off) return '<p class="mut">Sin candidaturas con resultados por sección en esta convocatoria.</p>';
  const b = {}; for (const s of Object.values(d.muni.s || {})) for (const [c, v] of Object.entries(s[4])) b[c] = (b[c] || 0) + v;
  const rows = Object.keys(d.muni.off).map(c => ({ c, v: b[c] || 0 })).sort((x, y) => y.v - x.v);
  return `<div class="checks evo-c">${rows.map(({ c, v }) => { const nac = d.nac?.[c];
    return `<label title="${esc(d.names?.[c] || '')}"><input type="checkbox" data-evoc="${side}" data-cod="${c}" ${sel.has(c) ? 'checked' : ''}> <span><b>${esc(d.cands[c] || c)}</b><br><span class="mut">${esc(d.names?.[c] || '')}${nac ? ` · cabecera nacional: ${esc(nac[0])}` : ''}</span></span> <span class="mut">${n0(v)}</span></label>`; }).join('')}</div>`;
}
export function html(S, E) {
  if (!E.others.length) return '<p class="mut">Solo hay una convocatoria cargada: no hay con qué comparar.</p>';
  if (E.loading) return '<p class="mut">Cargando la convocatoria de comparación…</p>';
  const cur = { id: S.election, label: E.label(S.election), muni: S.muni, cods: [...E.selCur] }, ref = { id: E.ref, label: E.label(E.ref), muni: E.refMuni, cods: [...E.selRef] };
  const al = [cur, ref].find(e => e.muni && e.muni.al);   // alerta de alineación (2007): sin variación municipal ni por sección
  const rows = [muniRow(cur), muniRow(ref)].sort((a, b) => byDate(a.id, b.id)), dl = al ? null : muniDelta(rows[0], rows[1]), mixed = mixedTypes([cur.id, ref.id]);   // municipales frente a generales: aviso y sin variación de participación
  const sel = `<label>Comparar ${esc(cur.label)} con <select data-evo="ref">${E.others.map(o => `<option value="${o.id}" ${o.id === E.ref ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
  const notes = [], top = al ? `<p class="warn">⚠ ${esc(`${al.label}: advertencia de alineación territorial. La cartografía de este municipio no coincide con la de 2011 (IoU municipal < 0,95), así que el municipio queda fuera de las comparaciones históricas: no se calcula la variación municipal ni por sección (Datos no disponibles). Los resultados de cada convocatoria se muestran solo como consulta.`)}</p>` : '';
  for (const r of rows) {
    if (r.na) notes.push(`${r.label}: ${r.na}`);
    else { if (r.diff05) notes.push(`${r.label}: el total oficial del municipio (fichero 05) no coincide con la suma de sus mesas. Aquí se usa la suma de mesas.`);
      if (r.nsel && r.diff06) notes.push(`${r.label}: los votos oficiales de la selección (fichero 06: ${n0(r.offVotos)}) no coinciden con la suma de mesas (${n0(r.votos)}). Aquí se usa la suma de mesas; los concejales son los oficiales.`); }
  }
  const tr = r => r.na ? `<tr><td>${esc(r.label)}</td><td colspan="5" class="mut">Datos no disponibles</td></tr>`
    : `<tr><td>${esc(r.label)}</td><td class="r">${n0(r.censo)}</td><td class="r">${p1(r.part)}</td><td class="r">${r.nsel ? n0(r.votos) : '—'}</td><td class="r">${r.nsel ? p2(r.pct) + ' %' : '—'}</td><td class="r">${r.conc == null ? '<span class="mut">No aplica</span>' : r.nsel ? `${r.conc} de ${r.N}` : '—'}</td></tr>`;
  const table = `<table class="evo-t"><tr><th>Convocatoria</th><th class="r">Censo</th><th class="r">Particip.</th><th class="r">Votos selección</th><th class="r">% s/ válidos</th><th class="r">Concejales</th></tr>${rows.map(tr).join('')}
    <tr class="tot"><td>Variación</td><td></td><td class="r">${mixed ? '<span class="mut" title="Municipales y generales: la participación no es directamente comparable">No equiparable</span>' : dl ? sgn(dl.part, x => p2(x)) + ' p.' : '—'}</td><td class="r">${dl ? sgn(dl.votos, n0) : '—'}</td><td class="r">${dl ? sgn(dl.pct, p2) + (dl.pct == null ? '' : ' p.') : '—'}</td><td class="r">${dl ? sgn(dl.conc, x => String(x)) : '—'}</td></tr></table>`;
  const ids = Object.keys(S.muni.s || {}), lc = levelCounts(ids, E.idx);
  const on = m => S.mode === m ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"';
  const comp = !E.table ? `<p class="warn">⚠ No hay tabla de comparabilidad territorial entre ${esc(rows[0].label)} y ${esc(rows[1].label)}: no se muestran variaciones por sección.</p>`
    : `<p>Secciones de ${esc(cur.label)} con resultados: <b>${ids.length}</b> · <span class="lv lv-C">${lc.C} comparables</span> · <span class="lv lv-P">${lc.P} con cautela</span> · <span class="lv lv-N">${lc.N} no comparables</span></p>
      <p class="mut">Elige qué muestra el mapa:</p>
      <p class="seg"><button data-viewmode="comparab"${on('comparab')}>Comparabilidad</button><button data-viewmode="evo"${on('evo')}>Variación de la selección</button>${mixed ? '' : `<button data-viewmode="evopart"${on('evopart')}>Variación de la participación</button>`}</p>`;
  return `${top}<div class="hx-steps">
    <div class="hx-step"><h3>1 · Convocatorias</h3>${sel}</div>
    <div class="hx-step"><h3>2 · Candidaturas</h3>
    <p class="mut">Marca en cada convocatoria las candidaturas que quieras comparar. No hay equivalencias automáticas: aunque compartan siglas, cada año es una candidatura distinta. La cabecera nacional es solo información auxiliar.</p>
    <div class="evo-cols"><div><h4>${esc(cur.label)}</h4>${candList('cur', { muni: S.muni, cands: S.cands, names: S.names, nac: S.nac }, E.selCur)}</div>
    <div><h4>${esc(ref.label)}</h4>${candList('ref', { muni: E.refMuni, cands: E.refCands, names: E.refNames, nac: E.refNac }, E.selRef)}</div></div></div>
    <div class="hx-step"><h3>3 · Evolución municipal</h3>${mixed ? `<p class="warn">⚠ <b>Aviso metodológico.</b> ${esc(MIXED_WARN)} Por eso no se calcula la variación de la participación entre ambas.</p>` : ''}<div class="scroll-x">${table}</div>
    <p class="mut">Votos y porcentajes: suma de las mesas (fuente de referencia del histórico). Concejales: reparto oficial (fichero 06).</p>
    ${notes.map(n => `<p class="warn">⚠ ${esc(n)}</p>`).join('')}</div>
    <div class="hx-step"><h3>4 · Mapa por sección · Comparabilidad territorial</h3>${comp}</div></div>`;
}
