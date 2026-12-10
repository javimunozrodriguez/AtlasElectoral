// Socioeconómica (v20): panel lateral (a la derecha del mapa, como el Histórico). Solo presenta; los datos llegan calculados.
import { esc, n0 } from './ui.js?v=21';
import * as R from './renta.js?v=21';
import * as ED from './educacion.js?v=21';

const row = (k, l, n) => `<tr><td><span class="lv lv-${k}">${k}</span> ${esc(l)}</td><td class="r">${n0(n)}</td></tr>`;

// S: estado de la app; X: { year, idx (data/renta/index.json o null), meta (entrada del año en el índice o null), data (fichero de la provincia o null), sum }
// E (nivel educativo): { year, idx (data/educacion/index.json o null), meta, mun (fila municipal del INE: recuentos | null; undefined = sin fichero), sup, pri (resúmenes de secciones) }
export function html(S, X, E) {
  const ys = R.years(S.els), cur = X.year;
  const sel = `<label>Año de renta <select id="rxYear" aria-label="Año de renta">${ys.map(y => `<option value="${y.year}" ${y.year === cur ? 'selected' : ''}>${y.year} · ${esc(y.els.map(e => e.label).join(', '))}</option>`).join('')}${cur ? '' : '<option value="" selected>Sin renta para esta convocatoria</option>'}</select></label>`;
  const elLabel = (S.els.find(e => e.id === S.election) || {}).label || S.election;
  const ind = S.sx ? S.sx.ind : 'renta', opt = (v, l) => `<option value="${v}" ${ind === v ? 'selected' : ''}>${l}</option>`;
  const head = `<div class="tool"><span class="tool-t">Socioeconómica</span></div>
    <p class="sub">Renta y nivel educativo por sección censal · ${S.muni ? esc(S.muni.n) + ' · ' + esc(S.provName) : 'elige un municipio'}</p>
    <section class="hx-step"><h3>Indicador del mapa</h3><label>Indicador <select id="sxInd" aria-label="Indicador del mapa">${opt('renta', 'Renta neta media por persona')}${opt('sup', 'Estudios superiores (% de 15 y más años)')}${opt('pri', 'Estudios de primaria o inferiores (% de 15 y más años)')}</select></label></section>
    <section class="hx-step"><h3>Año de renta</h3>${sel}
      <p class="mut">Cada convocatoria usa la renta de su mismo año. Las convocatorias de un mismo año comparten los datos. Mapa: <b>${esc(elLabel)}</b>.</p></section>`;
  let body;
  if (!cur) body = `<p class="warn">La serie de renta empieza en 2015 y solo incluye años con elecciones municipales o generales: <b>${esc(elLabel)}</b> no tiene datos de renta. No se usa la renta de otro año.</p>`;
  else if (!X.meta) body = `<p class="warn">Los datos de renta de ${cur} todavía no se han generado: faltan los ficheros originales del INE (pipeline/build_renta.py). No se muestra ningún valor sustituto.</p>`;
  else if (!S.muni) body = '<p class="mut">Busca un municipio en el buscador superior para ver la renta de sus secciones.</p>';
  else if (S.muni.small) body = '<p class="mut">Municipio de menos de 250 habitantes: no tiene secciones en el mapa.</p>';
  else {
    const s = X.sum, nd = s.n.N + s.n.A + s.n.S + s.n.X;
    body = `<section class="hx-step"><h3>Secciones del municipio</h3>
      <table class="evo-t"><tr><th>Estado</th><th class="r">Secciones</th></tr>
      ${row('C', R.ESTADOS.C, s.n.C)}${row('P', R.ESTADOS.P, s.n.P)}${row('N', R.ESTADOS.N, s.n.N)}${row('A', R.ESTADOS.A, s.n.A)}${row('S', R.ESTADOS.S, s.n.S)}${s.n.X ? `<tr><td>Sin entrada en el fichero de renta</td><td class="r">${n0(s.n.X)}</td></tr>` : ''}</table>
      <p class="mut">Con valor (C y P): ${n0(s.conValor)} de ${n0(s.total)}. Sin dato: ${n0(nd)}.${s.conValor ? ` Rango entre secciones: ${R.euros(s.min)} – ${R.euros(s.max)} (mediana ${R.euros(s.mediana)}).` : ''}</p>
      <p class="mut">La mediana de las secciones no es la renta del municipio: cada sección pesa lo mismo, tenga la población que tenga.</p></section>`;
  }
  const av = X.idx ? X.idx.avisos || {} : {}, prov = S.cumun ? S.cumun.slice(0, 2) : null;
  const provAv = X.meta && prov ? ((X.meta.avisos_provincia || {})[prov] || []) : [];
  const fuente = X.idx ? `${esc(X.idx.fuente)} · indicador «${esc(X.idx.indicador)}»` : 'INE. Atlas de distribución de renta de los hogares (ADRH)';
  const foot = `<section class="hx-step"><h3>Fuente y avisos</h3>
    <p>${fuente}${cur ? `. Año de referencia: renta de ${cur}; secciones y población a 1 de enero de ${+cur + 1}.` : '.'}</p>
    ${provAv.map(c => `<p class="warn">⚠ ${esc(av[c] || c)}</p>`).join('')}
    <p class="warn">⚠ ${esc(R.AVISO_EUROS)}</p>
    <p class="mut">${esc(av['RENTA-DESFASE'] || '')} ${esc(av['RENTA-POBLACION'] || '')}</p>
    <p class="mut">${esc(R.AVISO_ECOLOGICA)}</p>
    <details><summary>Qué significa cada estado</summary><dl class="def">${Object.keys(R.ESTADOS).map(k => `<dt><span class="lv lv-${k}">${k}</span> ${esc(R.ESTADOS[k])}</dt><dd>${esc(R.ESTADO_TXT[k])}</dd>`).join('')}</dl></details></section>`;
  return head + body + foot + (E ? edu(S, E, elLabel) : '');
}

// ---- Nivel educativo (INE, Censo Anual de Población a 1/1/2023). Solo presenta: los porcentajes llegan calculados (js/educacion.js).
const EROW = (k, l, n) => `<tr><td><span class="lv lv-${k}">${k}</span> ${esc(l)}</td><td class="r">${n0(n)}</td></tr>`;
const rng = s => s.conValor ? `${ED.pct(s.min)} – ${ED.pct(s.max)} (mediana ${ED.pct(s.mediana)})` : '—';
function edu(S, E, elLabel) {
  const av = E.idx ? E.idx.avisos || {} : {}, ag = E.idx && E.idx.agrupacion;
  let body;
  if (!E.year) body = `<p class="warn">Solo hay datos educativos con fecha de referencia 1 de enero de 2023, vinculados a las elecciones municipales y generales de 2023: <b>${esc(elLabel)}</b> no tiene datos educativos. No se usa el dato de otro año.</p>`;
  else if (!E.meta) body = `<p class="warn">Los datos educativos de ${E.year} todavía no se han generado: faltan los ficheros originales del INE (pipeline/build_educacion.py). No se muestra ningún valor sustituto.</p>`;
  else if (!S.muni) body = '<p class="mut">Busca un municipio en el buscador superior para ver el nivel educativo de sus secciones.</p>';
  else {
    const m = E.mun, mv = Array.isArray(m) ? m : null;
    const mun = mv ? `<table class="evo-t"><tr><th>Municipio (dato del INE)</th><th class="r">%</th></tr>
        <tr><td>${esc(ED.IND.sup.nombre)}</td><td class="r"><b>${ED.pct(ED.pctCounts(mv, 'sup'))}</b></td></tr><tr><td>${esc(ED.IND.pri.nombre)}</td><td class="r"><b>${ED.pct(ED.pctCounts(mv, 'pri'))}</b></td></tr></table>
        <p class="mut">Población de 15 y más años del municipio: ${n0(mv[0])}. Es la cifra municipal que publica el INE, no una suma de secciones hecha por Atlas.${mv[0] < ED.BASE_MIN ? ' ⚠ Base pequeña: menos de 100 personas de 15 y más años.' : ''}</p>`
      : `<p class="mut">El INE no publica el nivel educativo de este municipio${m === null ? ' (municipio muy pequeño)' : ''}: dato no disponible.</p>`;
    let secs = '';
    if (S.muni.small) secs = '<p class="mut">Municipio de menos de 250 habitantes: no tiene secciones en el mapa.</p>';
    else { const s = E.sup, nd = s.n.N + s.n.S + s.n.X;
      secs = `<table class="evo-t"><tr><th>Estado</th><th class="r">Secciones</th></tr>${EROW('C', ED.ESTADOS.C, s.n.C)}${EROW('P', ED.ESTADOS.P, s.n.P)}${EROW('N', ED.ESTADOS.N, s.n.N)}${EROW('S', ED.ESTADOS.S, s.n.S)}${s.n.X ? `<tr><td>Sin entrada en el fichero educativo</td><td class="r">${n0(s.n.X)}</td></tr>` : ''}</table>
      <p class="mut">Con dato (C y P): ${n0(s.conValor)} de ${n0(s.total)}. Sin dato: ${n0(nd)}; no entran en ningún cálculo.${s.peq ? ` Con base pequeña (menos de ${ED.BASE_MIN} personas de 15 y más años): ${n0(s.peq)}; se muestran con aviso.` : ''}</p>
      ${s.conValor ? `<p class="mut">Rango entre secciones · estudios superiores: ${rng(E.sup)} · primaria o inferiores: ${rng(E.pri)}.</p><p class="mut">La mediana de las secciones no es el dato del municipio: cada sección pesa lo mismo, tenga la población que tenga.</p>` : ''}`; }
    body = `<h3>Municipio</h3>${mun}<h3>Secciones del municipio</h3>${secs}`;
  }
  const comp = ag ? `<dl class="def">${ED.NIVELES.map(n => `<dt>${esc(n)}</dt><dd>${esc((ag[n] || []).join(' · '))}</dd>`).join('')}</dl>` : '';
  return `<section class="hx-step" id="sxEdu"><h3>Nivel educativo de la población de 15 y más años</h3>${body}</section>
    <section class="hx-step"><h3>Nivel educativo: fuente y metodología</h3>
    <p>Fuente: ${esc(E.idx ? E.idx.fuente : 'INE. Censo Anual de Población')}${E.idx ? ` · tabla «${esc(E.idx.tabla)}»` : ''}. Fecha de referencia: 1 de enero de ${E.year || 2023}. Universo: población residente de 15 y más años.</p>
    <p class="mut">Indicadores: <b>${esc(ED.IND.sup.nombre)}</b> = categoría «${esc(ED.IND.sup.categoria)}» ÷ total de 15 y más años; <b>${esc(ED.IND.pri.nombre)}</b> = categoría «${esc(ED.IND.pri.categoria)}» ÷ total. Cada indicador es una sola categoría del INE; no se suman ni se reclasifican categorías.</p>
    <p class="warn">⚠ ${esc(ED.AVISO_EDAD)}</p>
    <p class="mut">${esc(av['EDU-SUPERIOR'] || '')} ${esc(av['EDU-UNIVERSO'] || '')}</p>
    <p class="mut">${esc(av['EDU-COBERTURA'] || '')} ${esc(av['EDU-FECHA'] || '')}</p>
    <p class="mut">${esc(ED.AVISO_ECOLOGICA)}</p>
    <details><summary>Clasificación educativa (CNED-A adaptada por el INE) y agrupaciones</summary><p class="mut">${esc(av['EDU-AGRUPACION'] || '')}</p>${comp}<p class="mut">${esc(av['EDU-FUENTE'] || '')}</p></details>
    <details><summary>Qué significa cada estado</summary><dl class="def">${Object.keys(ED.ESTADOS).map(k => `<dt><span class="lv lv-${k}">${k}</span> ${esc(ED.ESTADOS[k])}</dt><dd>${esc(ED.ESTADO_TXT[k])}</dd>`).join('')}<dt>Base pequeña</dt><dd>${esc(av['EDU-BASE'] || '')}</dd></dl></details></section>`;
}
