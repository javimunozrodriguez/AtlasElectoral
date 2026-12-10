// Socioeconómica (v20): panel lateral (a la derecha del mapa, como el Histórico). Solo presenta; los datos llegan calculados.
import { esc, n0 } from './ui.js?v=20';
import * as R from './renta.js?v=20';

const row = (k, l, n) => `<tr><td><span class="lv lv-${k}">${k}</span> ${esc(l)}</td><td class="r">${n0(n)}</td></tr>`;

// S: estado de la app; X: { year, idx (data/renta/index.json o null), meta (entrada del año en el índice o null), data (fichero de la provincia o null), sum }
export function html(S, X) {
  const ys = R.years(S.els), cur = X.year;
  const sel = `<label>Año de renta <select id="rxYear" aria-label="Año de renta">${ys.map(y => `<option value="${y.year}" ${y.year === cur ? 'selected' : ''}>${y.year} · ${esc(y.els.map(e => e.label).join(', '))}</option>`).join('')}${cur ? '' : '<option value="" selected>Sin renta para esta convocatoria</option>'}</select></label>`;
  const elLabel = (S.els.find(e => e.id === S.election) || {}).label || S.election;
  const head = `<div class="tool"><span class="tool-t">Socioeconómica</span></div>
    <p class="sub">Renta neta media por persona por sección censal · ${S.muni ? esc(S.muni.n) + ' · ' + esc(S.provName) : 'elige un municipio'}</p>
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
  return head + body + foot;
}
