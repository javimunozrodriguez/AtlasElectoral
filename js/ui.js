// Interfaz: construcción de paneles HTML. No calcula; recibe valores ya calculados.
import { totals, pct, compare, resultRows, votesOf } from './calc.js?v=12';
import { CATS } from './strength.js?v=12';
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
export function warnings(S) {
  const m = S.muni, v = S.val, w = [];
  if (m.diff) w.push('Los totales oficiales del municipio no coinciden con la suma de sus mesas (datos de origen). La tabla usa los oficiales; el mapa, las agregaciones y la fortaleza usan la suma de secciones.');
  const nr = v.resultados_sin_poligono.filter(x => x.seccion.startsWith(S.cumun)), np = v.poligonos_sin_resultados_en_municipios_con_mesas.filter(x => x.seccion.startsWith(S.cumun));
  if (nr.length) w.push(`${nr.length} sección(es) con resultados no tienen polígono en la cartografía (${nr.map(x => secLabel(x.seccion)).join('; ')}); cuentan en los totales pero no se ven en el mapa.`);
  if (np.length) w.push(`${np.length} polígono(s) sin resultados (${np.map(x => secLabel(x.seccion)).join('; ')}) se muestran en gris.`);
  return w.map(x => `<p class="warn">⚠ ${esc(x)}</p>`).join('');
}
export function resumen(S) {
  const m = S.muni, t = totals([m.t[0], m.t[1], m.t[2], m.t[3]]), nsec = Object.keys(m.s || {}).length;
  const note = alerta(S) + (m.small ? '<p class="warn">Municipio de menos de 250 habitantes: hay una única sección y el fichero no incluye resultados por sección. Se muestran solo los indicadores de participación; sin mapa ni tabla de candidaturas.</p>' : warnings(S));
  return `<h2>${esc(m.n)}</h2><p class="sub">${esc(S.provName)}</p>${note}
  <h3>Información general</h3>${kv([['Población (derecho)', n0(m.pob)], ['Secciones censales', m.small ? '1' : `${nsec} con resultados`], ['Censo electoral (escrutinio)', n0(t.censo)]])}
  <h3>Participación electoral</h3>${kv([['Votos a candidaturas', n0(t.cand)], ['Votos en blanco', n0(t.blancos)], ['<b>Votos válidos</b> (cand. + blancos)', '<b>' + n0(t.validos) + '</b>'], ['Votos nulos', n0(t.nulos)], ['<b>Total votos emitidos</b>', '<b>' + n0(t.emitidos) + '</b>'], ['<b>Participación</b>', '<b>' + p1(t.part) + '</b>']])}
  ${m.small ? '' : `<p class="mut">Concejales a elegir: ${n0(m.t[4])}</p>`}`;
}
export function resultados(S) {
  const rows = resultRows(S.muni, S.cands), abs = S.tabs === 'abs';
  return `<h2>${esc(S.muni.n)}</h2><p class="sub">${esc(S.provName)}</p>${alerta(S)}<h3>Resultados por candidatura</h3><div class="seg"><button data-tm="abs" class="${abs ? 'on' : ''}">Votos</button><button data-tm="pct" class="${abs ? '' : 'on'}">% s/ válidos</button></div>
  <table><tr><th>Siglas</th><th class="r">${abs ? 'Votos' : '%'}</th><th class="r">Conc.</th></tr>${rows.map(r => `<tr><td>${esc(r.siglas)}</td><td class="r">${abs ? n0(r.votos) : p2(r.pct)}</td><td class="r">${r.conc || '·'}</td></tr>`).join('')}
  <tr class="tot"><td>Blancos</td><td class="r">${abs ? n0(S.muni.t[1]) : p2(pct(S.muni.t[1], S.muni.t[3] + S.muni.t[1]))}</td><td></td></tr></table>
  <p class="mut">Totales oficiales del municipio (ficheros 05/06). Porcentaje sobre votos válidos.</p>`;
}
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
  return `<div class="pop"><b>${secLabel(id)}</b>
  ${kv([['Censo electoral', n0(t.censo)], ['Votos emitidos', n0(t.emitidos)], ['Participación', p1(t.part)], ['Votos en blanco', n0(t.blancos)], ['Votos nulos', n0(t.nulos)]])}${extra || ''}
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

// ---- Resultados: consulta + análisis territorial (Ideología, Suma, Fortaleza) en la zona inferior, con explicación didáctica
export const INFO = {
  ideologia: `<p>Esta herramienta te permite <b>clasificar libremente las candidaturas</b> del municipio en tres grupos: <b>izquierdas</b>, <b>derechas</b> y <b>no alineadas</b>. Marca una casilla por candidatura y se suman los votos de cada grupo, que además puedes ver en el mapa.</p>
    <p>Tú decides dónde va cada candidatura: las clasificaciones son <b>configurables por cada usuario</b> y <b>no representan una clasificación ideológica oficial</b> de la aplicación. Se guardan solo en tu navegador, así que no afectan a nadie más.</p>`,
  suma: `<p>Te permite <b>seleccionar varias candidaturas y sumar sus votos</b> para estudiar su resultado conjunto, por ejemplo un bloque de partidos que suelen presentarse juntos.</p>
    <p>El porcentaje se calcula dividiendo esos votos entre los <b>votos válidos del municipio</b> (candidaturas más votos en blanco). Así se evita sumar porcentajes calculados sobre bases distintas, que daría un resultado incorrecto.</p>`,
  fortaleza: `<p>Permite identificar en <b>qué secciones censales una candidatura obtiene mejores o peores resultados</b> que su resultado medio en el municipio, y ver <b>cómo se reparte su voto por el territorio</b>.</p>
    <p><b>Índice de fortaleza</b> = porcentaje de voto de la candidatura en la sección ÷ porcentaje de voto de la candidatura en el municipio.</p>
    <ul><li><b>Fuerte:</b> índice superior a 1,5, es decir, más del 150 % de la media municipal.</li><li><b>Medio:</b> entre 0,5 y 1,5, es decir, entre el 50 % y el 150 %.</li><li><b>Débil:</b> inferior a 0,5, es decir, menos del 50 %.</li></ul>
    <p>Ejemplo: con un 20 % en el municipio y un 35 % en una sección, el índice es 35 ÷ 20 = 1,75: sección fuerte.</p>
    <p>El resultado municipal se calcula como los <b>votos de la candidatura divididos entre los votos válidos del municipio</b>, no como una media aritmética de los porcentajes de las secciones.</p>
    <p><b>Concentración del voto.</b> Indica si los votos de una candidatura proceden de pocas secciones (voto concentrado) o están repartidos por todo el municipio. El <b>peso</b> de una sección es la parte del voto total de la candidatura que aporta esa sección. El <b>índice HHI</b> es la suma de los cuadrados de esos pesos (como proporciones): un valor mayor indica más concentración territorial y uno menor, una distribución más repartida. Como las secciones no son todas del mismo tamaño, se compara con una referencia: el HHI de todos los votos válidos. No mide la concentración del voto entre candidaturas.</p>
    <p><b>Mismo porcentaje, distinta implantación.</b> Imagina un municipio con dos secciones iguales. Una candidatura con un 20 % en ambas y otra con un 40 % en una y un 0 % en la otra suman el mismo 20 % municipal. Pero la primera tiene fortaleza media en las dos, mientras que la segunda es fuerte (índice 2,0) en una y débil (índice 0) en la otra, con todo su voto concentrado en una sola sección.</p>`,
  historico: `<p>Compara el municipio entre <b>dos convocatorias</b>: participación, votos, porcentaje y concejales de las candidaturas que elijas, y en el mapa la variación por sección.</p>
    <p><b>Candidaturas:</b> cada convocatoria tiene sus propias candidaturas. La aplicación <b>no supone equivalencias</b> entre años aunque compartan siglas: tú marcas qué candidaturas de cada año quieres comparar. Las siglas, la denominación y la cabecera nacional se muestran solo como ayuda.</p>
    <p><b>Secciones:</b> el seccionado cambia con el tiempo. Una sección solo se compara si su territorio es prácticamente el mismo en las dos convocatorias, medido con el <b>IoU</b> (superficie común ÷ superficie total de las dos versiones): <b>≥ 0,98</b> comparable; <b>entre 0,95 y 0,98</b> comparable con cautela (borde discontinuo ámbar); <b>< 0,95</b> no comparable: se muestran sus resultados de cada año, pero <b>no se calcula variación</b> y aparece como «Datos no disponibles» (gris con borde rojo discontinuo: ruptura de la serie). Nunca se reparten votos entre secciones divididas o fusionadas.</p>
    <p><b>Fuentes:</b> votos y porcentajes salen de la suma de las mesas; los concejales, del reparto oficial. Los municipios de menos de 250 habitantes quedan fuera del histórico (no tienen resultados por sección).</p>`,
};
const TOOL_OF = m => m.startsWith('g:') ? 'ideologia' : m === 'agregado' ? 'suma' : ['fortaleza', 'peso', 'comp'].includes(m) ? 'fortaleza' : null;
export function tool(S, id, title, body) {
  const open = !!S.info[id];
  return `<section class="tool" id="tool-${id}"><div class="tool-h"><button class="tool-t" data-info="${id}" aria-expanded="${open}" title="Qué es ${title}">${title}</button><button class="ibtn" data-info="${id}" aria-expanded="${open}" aria-label="Información sobre ${title}">ⓘ</button>${TOOL_OF(S.mode) === id ? '<span class="badge">en el mapa</span>' : ''}<button class="x" data-closetool aria-label="Cerrar herramienta">✕</button></div><div class="info"${open ? '' : ' hidden'}>${INFO[id]}</div>${body}</section>`;
}

// ---- Menú inferior (independiente del menú lateral): Ideología, Fortaleza, Suma. Reutiliza grupos()/fortaleza()/agregacion().
// ---- Histórico: sección principal (menú superior). Mismo contenido que generaba la antigua herramienta «Evolución» (js/evolucion_view.js)
export function historico(S, body) {
  const open = !!S.info.historico;
  return `<section class="tool hx-sec"><div class="tool-h"><button class="tool-t" data-info="historico" aria-expanded="${open}" title="Qué es Histórico">Histórico</button><button class="ibtn" data-info="historico" aria-expanded="${open}" aria-label="Información sobre Histórico">ⓘ</button></div><div class="info"${open ? '' : ' hidden'}>${INFO.historico}</div>${body}</section>`;
}
export const TOOLS = [['ideologia', 'Ideología'], ['fortaleza', 'Fortaleza'], ['suma', 'Suma']];
export const toolNav = S => TOOLS.map(([id, l]) => `<button data-tool="${id}" class="${S.tool === id ? 'on' : ''}" aria-pressed="${S.tool === id}">${l}</button>`).join('');
export function toolPanel(S, store, f) {
  const title = TOOLS.find(t => t[0] === S.tool)[1];
  const body = !S.muni || S.muni.small ? '<p class="mut">Elige un municipio con mapa para usar esta herramienta.</p>' : { ideologia: () => grupos(S, store), fortaleza: () => f, suma: () => agregacion(S) }[S.tool]();
  return tool(S, S.tool, title, body);
}
