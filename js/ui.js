// Interfaz: construcción de paneles HTML. No calcula; recibe valores ya calculados.
import { totals, pct, compare, resultRows, votesOf } from './calc.js?v=21';
import { CATS } from './strength.js?v=21';
import { hasConcejales, AVISOS, AVISO_CORTO, avisosOf, votantesCalc } from './convocatorias.js?v=21';
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const n0 = v => v == null ? '—' : Math.round(v).toLocaleString('es-ES');
export const p1 = v => v == null ? '—' : v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
export const p2 = v => v == null ? '—' : v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Identificación legible de una sección (el código CUSEC original se conserva solo para uniones internas)
export const secLabel = id => `Distrito ${id.slice(5, 7)} - Sección ${id.slice(7, 10)}`;
const GCOL = { izq: '#a50f15', der: '#08519c', na: '#737373' };
const kv = rows => `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
export const TABS = [['resultados', 'Resultados'], ['resumen', 'Resumen']];   // menú lateral
export const tabsHtml = cur => TABS.map(([k, l]) => `<button data-tab="${k}" class="${k === cur ? 'on' : ''}">${l}</button>`).join('');

// Alerta de alineación territorial (2007): resultados consultables; fuera de las comparaciones históricas (criterio del usuario)
export const alerta = S => S.muni && S.muni.al ? '<p class="warn">⚠ <b>Advertencia de alineación territorial.</b> La cartografía de esta convocatoria no coincide con la de 2011 en este municipio (IoU municipal &lt; 0,95). Los resultados se pueden consultar, pero el municipio queda fuera de las comparaciones del Histórico.</p>' : '';
export const sinMapa = S => S.muni && !S.muni.small && !(S.geo || []).length && Object.keys(S.muni.s || {}).length ? '<p class="warn">⚠ Este municipio no tiene cartografía en esta convocatoria (por ejemplo, por haberse segregado después de la fecha de la cartografía). Se muestran sus resultados, pero no hay mapa.</p>' : '';
// v19: dos censos (generales 2011, avisos G11-CENSO y G11-PART). Tipo descriptivo de la discrepancia: no dice cuál de las dos cifras es la correcta.
const DC_TXT = { A: 'El censo oficial no recoge ajustes de escrutinio que sí figuran en las mesas.', B: 'El ajuste de censo de escrutinio difiere entre el total municipal y las mesas.', C: 'El censo oficial incluye ajustes de escrutinio que no constan en las mesas.' };
export function dobleCenso(m) {
  const dc = m.dc; if (!dc) return '';
  const vot = m.t[1] + m.t[2] + m.t[3], po = dc.censo_oficial > 0 ? vot / dc.censo_oficial * 100 : null, pa = dc.censo_mesas > 0 ? vot / dc.censo_mesas * 100 : null;
  return `<p class="warn">⚠ El censo oficial municipal (${n0(dc.censo_oficial)}) difiere de la suma de las mesas (${n0(dc.censo_mesas)}). ${esc(DC_TXT[dc.tipo] || '')} Los análisis por sección usan la suma de mesas.<br>Participación oficial (censo del fichero municipal): <b>${p2(po)} %</b>. Participación usada en los análisis (censo de las mesas): <b>${p2(pa)} %</b>.</p>`;
}
// v19: avisos por sección (muni.av = {sección: {código: [detalles]}}). Lista legible para el Resumen y para la ficha de la sección.
export function secAvisos(av) {
  if (!av) return '';
  return Object.entries(av).map(([c, det]) => `<p class="warn av">⚠ ${esc(AVISOS[c] || c)}${det && det.length ? `<br><span class="mut">${esc(det.join(' · '))}</span>` : ''}</p>`).join('');
}
export function avisosMunicipio(m) {
  const by = {};
  for (const [k, a] of Object.entries(m.av || {})) for (const c of Object.keys(a)) (by[c] = by[c] || []).push(k);
  return Object.entries(by).map(([c, ks]) => `<p class="warn av">⚠ <b>${ks.length} sección(es) con aviso: ${esc(AVISO_CORTO[c] || c)}</b> (${esc(ks.map(secLabel).join('; '))}). ${esc(AVISOS[c] || '')}</p>`).join('');
}
export const avisosConvocatoria = S => avisosOf(S.election).map(c => `<p class="mut av-conv">ⓘ ${esc(AVISOS[c] || c)}</p>`).join('');
export function warnings(S) {
  const m = S.muni, v = S.val, w = [];
  if (m.diff && !m.dc) w.push('Los totales oficiales del municipio no coinciden con la suma de sus mesas (datos de origen). La tabla usa los oficiales; el mapa, las agregaciones y el diagnóstico usan la suma de secciones.');
  const nr = v.resultados_sin_poligono.filter(x => x.seccion.startsWith(S.cumun)), np = v.poligonos_sin_resultados_en_municipios_con_mesas.filter(x => x.seccion.startsWith(S.cumun));
  const sinMapa = nr.length && !(S.geo || []).length;   // municipio sin ningún polígono en la cartografía de esta convocatoria
  if (sinMapa) w.push('Este municipio no tiene cartografía en esta convocatoria (por ejemplo, por haberse segregado después de la fecha de la cartografía). Se muestran sus resultados, pero no hay mapa.');
  else if (nr.length) w.push(`${nr.length} sección(es) con resultados no tienen polígono en la cartografía (${nr.map(x => secLabel(x.seccion)).join('; ')}); cuentan en los totales pero no se ven en el mapa.`);
  if (np.length) w.push(`${np.length} polígono(s) sin resultados (${np.map(x => secLabel(x.seccion)).join('; ')}) se muestran en gris.`);
  return w.map(x => `<p class="warn">⚠ ${esc(x)}</p>`).join('') + dobleCenso(m) + (m.nota ? `<p class="warn">⚠ ${esc(m.nota)}</p>` : '') + avisosMunicipio(m);
}
export function resumen(S) {
  const m = S.muni, t = totals([m.t[0], m.t[1], m.t[2], m.t[3]]), nsec = Object.keys(m.s || {}).length, calc = votantesCalc(S.election);   // v19: votantes calculados (2015)
  const note = alerta(S) + (m.small ? '<p class="warn">Municipio de menos de 250 habitantes: hay una única sección y el fichero no incluye resultados por sección. Se muestran solo los indicadores de participación; sin mapa ni tabla de candidaturas.</p>' : warnings(S));
  return `<h2>${esc(m.n)}</h2><p class="sub">${esc(S.provName)}</p>${note}
  <h3>Información general</h3>${kv([['Población (derecho)', n0(m.pob)], ['Secciones censales', m.small ? '1' : `${nsec} con resultados`], ['Censo electoral (escrutinio)', n0(t.censo)]])}
  <h3>Participación electoral</h3>${kv([[calc ? 'Votos a candidaturas (suma por candidatura)' : 'Votos a candidaturas', n0(t.cand)], ['Votos en blanco', n0(t.blancos)], ['<b>Votos válidos</b> (cand. + blancos)', '<b>' + n0(t.validos) + '</b>'], ['Votos nulos', n0(t.nulos)],
    [calc ? '<b>Votantes (calculados)</b>' : '<b>Total votos emitidos</b>', '<b>' + n0(t.emitidos) + '</b>'], ['<b>Participación</b>', '<b>' + p1(t.part) + '</b>']])}
  ${calc ? `<p class="mut">Votantes calculados = blancos + nulos + suma de los votos por candidatura: es una reconstrucción, no un dato oficial publicado.${m.c05 != null ? ` El campo «votos a candidaturas» del fichero municipal (05) da ${n0(m.c05)}; se conserva como referencia y no se usa en los cálculos.` : ''}</p>` : ''}
  ${m.small || !hasConcejales(S.election) ? '' : `<p class="mut">Concejales a elegir: ${n0(m.t[4])}</p>`}${avisosConvocatoria(S)}`;
}
export function resultados(S) {
  const rows = resultRows(S.muni, S.cands), abs = S.tabs === 'abs', seats = hasConcejales(S.election);   // generales: sin columna de concejales
  return `<h2>${esc(S.muni.n)}</h2><p class="sub">${esc(S.provName)}</p>${alerta(S)}${sinMapa(S)}<h3>Resultados por candidatura</h3><div class="seg"><button data-tm="abs" class="${abs ? 'on' : ''}">Votos</button><button data-tm="pct" class="${abs ? '' : 'on'}">% s/ válidos</button></div>
  <table><tr><th>Siglas</th><th class="r">${abs ? 'Votos' : '%'}</th>${seats ? '<th class="r">Conc.</th>' : ''}</tr>${rows.map(r => `<tr><td>${esc(r.siglas)}${truncMark(S.tr, r.cod)}</td><td class="r">${abs ? n0(r.votos) : p2(r.pct)}</td>${seats ? `<td class="r">${r.conc || '·'}</td>` : ''}</tr>`).join('')}
  <tr class="tot"><td>Blancos</td><td class="r">${abs ? n0(S.muni.t[1]) : p2(pct(S.muni.t[1], S.muni.t[3] + S.muni.t[1]))}</td>${seats ? '<td></td>' : ''}</tr></table>
  <p class="mut">Totales oficiales del municipio (ficheros 05/06). Porcentaje sobre votos válidos.</p>${S.tr && rows.some(r => S.tr[r.cod]) ? '<p class="mut">* Posible truncación: el texto alcanza el límite de caracteres del fichero oficial. Se muestra tal como figura, sin completarlo.</p>' : ''}`;
}
// v19: posible truncación de siglas (S) o denominación (N) en el fichero 03 (generales 2015): se marca, nunca se completa
export const truncMark = (tr, cod) => tr && tr[cod] ? ` <span class="mut trunc" title="Posible truncación: ${tr[cod].includes('S') ? 'las siglas' : 'la denominación'} alcanza${tr[cod].length > 1 ? 'n' : ''} el límite de caracteres del fichero oficial">*</span>` : '';
export function agregacion(S) {
  const rows = resultRows(S.muni, S.cands), sel = [...S.sel], c = compare(S.base, sel);
  return `<div class="tcols"><div class="tcol"><p class="mut">Marca las candidaturas a sumar; el mapa «Suma» se actualiza solo.</p>
  <div class="checks">${rows.map(r => `<label><input type="checkbox" data-cod="${r.cod}" ${S.sel.has(r.cod) ? 'checked' : ''}> ${esc(r.siglas)} <span class="mut">${n0(r.votos)}</span></label>`).join('')}</div>
  <button class="link" data-clear>Quitar todas</button> <button class="link" data-viewmode="agregado">Ver la suma en el mapa</button>
  </div><div class="tcol"><h3>Resultado conjunto</h3>${kv([['Votos agregados', '<b>' + n0(c.agg) + '</b>'], ['% sobre votos válidos', '<b>' + p2(c.pctAgg) + ' %</b>']])}
  <div class="bar"><span style="width:${c.pctAgg || 0}%" class="a"></span><span style="width:${c.pctResto || 0}%" class="r"></span><span style="width:${c.pctBlancos || 0}%" class="b"></span></div>
  <p class="leg"><i class="a"></i>Agregado ${p1(c.pctAgg)} <i class="r"></i>Resto ${p1(c.pctResto)} <i class="b"></i>Blancos ${p1(c.pctBlancos)}</p>
  <p class="mut">Suma de los votos originales de las candidaturas marcadas, dividida entre los votos válidos (suma de secciones: ${n0(c.validos)}).</p></div></div>`;
}
export function popup(S, id, s, extra) {
  const t = totals(s), rows = Object.entries(s[4]).sort((a, b) => b[1] - a[1]);
  const calc = votantesCalc(S.election);
  return `<div class="pop"><b>${secLabel(id)}</b>${secAvisos(S.muni && S.muni.av && S.muni.av[id])}
  ${kv([['Censo electoral', n0(t.censo)], [calc ? 'Votantes (calculados)' : 'Votos emitidos', n0(t.emitidos)], ['Participación', p1(t.part)], ['Votos en blanco', n0(t.blancos)], ['Votos nulos', n0(t.nulos)]])}${extra || ''}
  <table><tr><th>Candidatura</th><th class="r">Votos</th><th class="r">%</th></tr>${rows.map(([c, v]) => `<tr><td>${esc(S.cands[c] || c)}</td><td class="r">${n0(v)}</td><td class="r">${p2(pct(v, t.validos))}</td></tr>`).join('')}</table></div>`;
}
export const CAT_TXT = CATS;

export function grupos(S, store) {
  const rows = resultRows(S.muni, S.cands), t = totals(S.base), G = store.groups();
  const inG = g => rows.filter(r => store.groupOf(r.siglas) === g).map(r => r.cod);
  const res = G.map(g => { const v = votesOf(S.base, inG(g.id)); return { g, n: inG(g.id).length, v, p: pct(v, t.validos) }; });
  const rest = t.cand - res.reduce((a, r) => a + r.v, 0), col = id => GCOL[id] || '#737373';
  return `<div class="tcols"><div class="tcol"><p class="mut">Asigna cada candidatura al grupo que prefieras; se guarda en este navegador y se recuerda en otros municipios de esta convocatoria por sus siglas (no se traslada a otros años). Los votos se suman y el % es sobre votos válidos (blancos incluidos).</p>
  <div class="checks"><table class="grp"><tr><th>Candidatura</th>${G.map(g => `<th class="c">${esc(g.name)}</th>`).join('')}</tr>${rows.map(r => `<tr><td>${esc(r.siglas)} <span class="mut">${n0(r.votos)}</span></td>${G.map(g => `<td class="c"><input type="checkbox" data-sig="${esc(r.siglas)}" data-g="${g.id}" ${store.groupOf(r.siglas) === g.id ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</table></div>
  </div><div class="tcol"><h3>Resultado por grupo</h3>${kv(res.map(r => [`<i class="sw" style="background:${col(r.g.id)}"></i>${esc(r.g.name)} <span class="mut">(${r.n} cand.)</span>`, `<b>${n0(r.v)}</b> · ${p2(r.p)} %`]).concat([['Sin asignar (cand.) + blancos', `${n0(rest + t.blancos)} · ${p2(pct(rest + t.blancos, t.validos))} %`]]))}
  <div class="bar">${res.map(r => `<span style="width:${r.p || 0}%;background:${col(r.g.id)}"></span>`).join('')}</div>
  <p class="seg">${res.map(r => `<button data-viewg="${r.g.id}">Ver ${esc(r.g.name)} en el mapa</button>`).join('')}</p>
  <p class="mut">Suma de secciones (misma base que el mapa). Ninguna candidatura viene clasificada de antemano.</p></div></div>`;
}

// ---- Resultados: consulta + análisis territorial (Ideología, Suma) en la zona inferior, con explicación didáctica
export const INFO = {
  ideologia: `<p>Esta herramienta te permite <b>clasificar libremente las candidaturas</b> del municipio en tres grupos: <b>izquierdas</b>, <b>derechas</b> y <b>no alineadas</b>. Marca una casilla por candidatura y se suman los votos de cada grupo, que además puedes ver en el mapa.</p>
    <p>Tú decides dónde va cada candidatura: las clasificaciones son <b>configurables por cada usuario</b> y <b>no representan una clasificación ideológica oficial</b> de la aplicación. Se guardan solo en tu navegador, así que no afectan a nadie más.</p>`,
  suma: `<p>Te permite <b>seleccionar varias candidaturas y sumar sus votos</b> para estudiar su resultado conjunto, por ejemplo un bloque de partidos que suelen presentarse juntos.</p>
    <p>El porcentaje se calcula dividiendo esos votos entre los <b>votos válidos del municipio</b> (candidaturas más votos en blanco). Así se evita sumar porcentajes calculados sobre bases distintas, que daría un resultado incorrecto.</p>`,
  historico: `<p>Compara el municipio entre <b>dos convocatorias</b>: participación, votos, porcentaje y concejales de las candidaturas que elijas, y en el mapa la variación por sección.</p>
    <p><b>Candidaturas:</b> cada convocatoria tiene sus propias candidaturas. La aplicación <b>no supone equivalencias</b> entre años aunque compartan siglas: tú marcas qué candidaturas de cada año quieres comparar. Las siglas, la denominación y la cabecera nacional se muestran solo como ayuda.</p>
    <p><b>Secciones:</b> el seccionado cambia con el tiempo. Una sección solo se compara si su territorio es prácticamente el mismo en las dos convocatorias, medido con el <b>IoU</b> (superficie común ÷ superficie total de las dos versiones): <b>≥ 0,98</b> comparable; <b>entre 0,95 y 0,98</b> comparable con cautela (borde discontinuo ámbar); <b>< 0,95</b> no comparable: se muestran sus resultados de cada año, pero <b>no se calcula variación</b> y aparece como «Datos no disponibles» (gris con borde rojo discontinuo: ruptura de la serie). Nunca se reparten votos entre secciones divididas o fusionadas.</p>
    <p><b>Fuentes:</b> votos y porcentajes salen de la suma de las mesas; los concejales, del reparto oficial. Los municipios de menos de 250 habitantes quedan fuera del histórico (no tienen resultados por sección).</p>`,
};
const TOOL_OF = m => m.startsWith('g:') ? 'ideologia' : m === 'agregado' ? 'suma' : null;
export function tool(S, id, title, body) {
  const open = !!S.info[id];
  return `<section class="tool" id="tool-${id}"><div class="tool-h"><button class="tool-t" data-info="${id}" aria-expanded="${open}" title="Qué es ${title}">${title}</button><button class="ibtn" data-info="${id}" aria-expanded="${open}" aria-label="Información sobre ${title}">ⓘ</button>${TOOL_OF(S.mode) === id ? '<span class="badge">en el mapa</span>' : ''}<button class="x" data-closetool aria-label="Cerrar herramienta">✕</button></div><div class="info"${open ? '' : ' hidden'}>${INFO[id]}</div>${body}</section>`;
}

// ---- Menú inferior (independiente del menú lateral): Ideología y Suma. Reutiliza grupos()/agregacion().
// ---- Histórico: sección principal (menú superior). Mismo contenido que generaba la antigua herramienta «Evolución» (js/evolucion_view.js)
export function historico(S, body) {
  const open = !!S.info.historico;
  return `<section class="tool hx-sec"><div class="tool-h"><button class="tool-t" data-info="historico" aria-expanded="${open}" title="Qué es Histórico">Histórico</button><button class="ibtn" data-info="historico" aria-expanded="${open}" aria-label="Información sobre Histórico">ⓘ</button></div><div class="info"${open ? '' : ' hidden'}>${INFO.historico}</div>${body}</section>`;
}
export const TOOLS = [['ideologia', 'Ideología'], ['suma', 'Suma']];   // «Fortaleza» se retiró en v14: su función vive en Diagnóstico › Fortalezas y debilidades
export const toolNav = S => TOOLS.map(([id, l]) => `<button data-tool="${id}" class="${S.tool === id ? 'on' : ''}" aria-pressed="${S.tool === id}">${l}</button>`).join('');
export function toolPanel(S, store) {
  const title = TOOLS.find(t => t[0] === S.tool)[1];
  const body = !S.muni || S.muni.small ? '<p class="mut">Elige un municipio con mapa para usar esta herramienta.</p>' : { ideologia: () => grupos(S, store), suma: () => agregacion(S) }[S.tool]();
  return tool(S, S.tool, title, body);
}
