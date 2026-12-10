// Apartado Diagnóstico: interfaz (HTML). No calcula: presenta lo que devuelve js/diagnostico.js.
// Subapartados registrados en SUBS: para añadir uno nuevo basta una entrada aquí y su función de presentación.
import { esc, n0, p2, secLabel } from './ui.js?v=21';
import { CATS, CRIT, strength } from './diagnostico.js?v=21';
import { ECRIT, LV } from './diag_evolucion.js?v=21';
import { mixedTypes, MIXED_WARN, AVISOS, AVISO_CORTO } from './convocatorias.js?v=21';
import { scatter } from './cruce_view.js?v=21';
import { regression } from './cruce.js?v=21';
import { VCRIT } from './votorenta.js?v=21';
import { AVISO_ECOLOGICA, AVISO_EUROS } from './renta.js?v=21';
import { IND_TXT, AVISO_ECOLOGICA_EDU, AVISO_POBLACION } from './votoeducacion.js?v=21';
import * as EDU from './educacion.js?v=21';

export const SUBS = [['situacion', 'Situación electoral'], ['fortalezas', 'Fortalezas y debilidades'], ['competitividad', 'Competitividad electoral'], ['cruces', 'Cruces'], ['votorenta', 'Voto y renta'], ['votoeducacion', 'Voto y educación'], ['evolucion', 'Evolución'], ['sintesis', 'Síntesis']];
export const DXCOL = { fd: '#542788', enc: '#998ec3', med: '#f7f7f7', deb: '#f1a340', dd: '#b35806' };
export const CAT_ORDER = ['fd', 'enc', 'med', 'deb', 'dd'];
const f = (v, d = 2) => v == null || !isFinite(v) ? '—' : v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const pc = (v, d = 2) => v == null ? '—' : f(v, d) + ' %';
const sg = (v, d = 2) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v), d);
const sgn0 = v => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + n0(Math.abs(v));
const ord = n => n + '.ª';
const stat = (l, v, t = '') => `<div class="stat"${t ? ` title="${esc(t)}"` : ''}><b>${v}</b><span>${l}</span></div>`;
const sw = k => `<i class="sw" style="background:${DXCOL[k]};${k === 'med' ? 'border:1px solid #bbb' : ''}"></i>`;

// Ayuda contextual: «ⓘ Cómo se calcula», abierta o cerrada según S.info (se conserva al repintar)
export const help = (S, id, body, label = 'Cómo se calcula') => { const k = 'dx-' + id, open = !!S.info[k];
  return `<div class="dx-help"><button class="ibtn-t" data-dxinfo="${k}" aria-expanded="${open}">ⓘ ${label}</button><div class="info"${open ? '' : ' hidden'}>${body}</div></div>`; };
// Lectura automática: separa siempre dato observado, indicador calculado e interpretación
const READ = { obs: 'Dato observado', ind: 'Indicador', it: 'Interpretación' };
export const reading = it => `<ul class="dx-read">${['obs', 'ind', 'it'].flatMap(k => (it[k] || []).map(t => `<li><span class="tag tag-${k}">${READ[k]}</span> ${esc(t)}</li>`)).join('')}</ul>`;
const secRow = (r, cells) => `<tr data-dxsec="${r.id}" tabindex="0" title="Localizar en el mapa">${cells}</tr>`;
const head = (S, R, sub) => `<div class="dx-head"><h2>${esc(S.muni.n)}</h2><p class="sub">${esc(sub)} · <b>${esc(R.name)}</b> · ${esc(S.elLabel)} · ${esc(S.provName)}</p></div>`;
const sources = R => `<p class="mut">Situación municipal: totales oficiales del municipio (ficheros 05/06), igual que la tabla de Resultados. Análisis por sección: suma de las mesas, igual que el mapa. Porcentajes sobre votos válidos (candidaturas + blancos).${R.SX.P && R.SIT.sel.votos !== R.SX.P.V ? ` <b>En este municipio difieren:</b> ${n0(R.SIT.sel.votos)} votos oficiales frente a ${n0(R.SX.P.V)} en la suma de secciones.` : ''}</p>`;

// ------------------------------------------------------------------ Situación electoral
function situacion(S, R) {
  const T = R.SIT, s = T.sel, X = R.SX, max = Math.max(...T.rows.map(r => r.pct || 0)) || 1, syn = R.SYN.items.find(i => i.id === 'posicion');
  const bars = `<div class="dx-bars">${T.rows.map((r, i) => `<div class="dx-bar${r.cod === s.cod ? ' me' : ''}"><span class="l">${i + 1}. ${esc(r.siglas)}</span><span class="b"><i style="width:${(r.pct || 0) / max * 100}%"></i></span><span class="v">${pc(r.pct)}</span></div>`).join('')}</div>`;
  const diffs = `<table class="dx-t"><tr><th>Candidatura</th><th class="r">Votos</th><th class="r">% s/ válidos</th><th class="r">Diferencia en votos</th><th class="r">Diferencia en puntos</th></tr>
    ${T.rows.map(r => r.cod === s.cod ? `<tr class="me"><td><b>${esc(r.siglas)}</b></td><td class="r"><b>${n0(r.votos)}</b></td><td class="r"><b>${pc(r.pct)}</b></td><td class="r" colspan="2">candidatura analizada</td></tr>`
      : (o => `<tr><td>${esc(r.siglas)}</td><td class="r">${n0(r.votos)}</td><td class="r">${pc(r.pct)}</td><td class="r ${o.dv >= 0 ? 'pos' : 'neg'}">${sgn0(o.dv)}</td><td class="r ${o.dp >= 0 ? 'pos' : 'neg'}">${sg(o.dp)}</td></tr>`)(T.others.find(o => o.cod === r.cod))).join('')}</table>
    <p class="mut">Diferencia = ${esc(s.siglas)} menos la otra candidatura: positiva si ${esc(s.siglas)} tiene más votos (verde) y negativa si tiene menos (rojo).</p>`;
  const B = T.bloque, blocks = !T.assigned ? `<p class="mut">No has asignado candidaturas a bloques ideológicos en esta convocatoria. Puedes hacerlo en <b>Mapa → Ideología</b> (las clasificaciones son tuyas y no oficiales). Mientras tanto, este indicador no se calcula.</p>`
    : `<table class="dx-t"><tr><th>Bloque (tu clasificación)</th><th class="r">Candidaturas</th><th class="r">Votos</th><th class="r">% s/ válidos</th></tr>${T.blocks.map(b => `<tr${B && b.id === B.id ? ' class="me"' : ''}><td>${esc(b.name)}</td><td class="r">${b.n}</td><td class="r">${n0(b.votos)}</td><td class="r">${pc(b.pct)}</td></tr>`).join('')}</table>
      ${B ? `<p>${esc(s.siglas)} aporta el <b>${pc(B.share, 1)}</b> de los votos del bloque <b>${esc(B.name)}</b> y es la <b>${ord(B.rank)}</b> de sus ${B.n} candidaturas.</p>
        <div class="dx-stack">${B.members.map(r => `<span class="${r.cod === s.cod ? 'me' : ''}" style="width:${B.votos ? r.votos / B.votos * 100 : 0}%" title="${esc(r.siglas)}: ${n0(r.votos)} votos"></span>`).join('')}</div>
        <p class="mut">Barra: reparto de los votos del bloque; en rojo, ${esc(s.siglas)}.</p>`
      : `<p class="warn">${esc(s.siglas)} no está asignada a ningún bloque: su peso dentro de un bloque no se calcula. Asígnala en Mapa → Ideología.</p>`}`;
  const terr = X.na ? `<p class="warn">${esc(X.na)}</p>` : `<div class="stats">${stat('media municipal (suma de secciones)', pc(X.pm))}${stat('rango por sección', `${f(Math.min(...X.rows.map(r => r.pct)), 1)} – ${f(Math.max(...X.rows.map(r => r.pct)), 1)} %`)}${stat('secciones en las que es la más votada', `${R.COMP.ranks.dist[1] || 0} de ${X.n}`)}${stat('secciones por encima de su media', `${X.encima} de ${X.n}`)}</div>
    ${catBar(X)}<p class="seg"><button data-dxgo="fortalezas">Ver fortalezas y debilidades</button><button data-dxmap="pct">Ver el % de voto en el mapa</button><button data-dxmap="dx:cat">Ver la clasificación en el mapa</button></p>`;
  return `${head(S, R, 'Situación electoral')}
    <div class="stats">${stat('votos', n0(s.votos))}${stat('de los votos válidos', pc(s.pct))}${stat('posición en votos', `${ord(T.rank)} de ${T.n}`)}${T.above ? stat('distancia a ' + esc(T.above.siglas), sg(T.above.dp) + ' p.', `${sgn0(T.above.dv)} votos`) : ''}${T.below ? stat('ventaja sobre ' + esc(T.below.siglas), sg(T.below.dp) + ' p.', `${sgn0(T.below.dv)} votos`) : ''}</div>
    <section class="card"><h3>Lectura automática</h3>${reading(syn)}${help(S, 'sit-read', `<p>Las frases se generan con reglas fijas a partir de los datos: posición = número de candidaturas con más votos + 1; distancia = diferencia de porcentajes sobre votos válidos (y de votos). No se valoran como «buenos» o «malos» resultados ni se hacen afirmaciones sobre causas. Aquí no aparecen concejales: están en el apartado Concejales.</p>`)}</section>
    <section class="card"><h3>Porcentaje de voto de cada candidatura</h3>${bars}</section>
    <section class="card"><h3>Diferencias con las demás candidaturas</h3><div class="scroll-x">${diffs}</div></section>
    <section class="card"><h3>Peso en los bloques ideológicos</h3>${blocks}${help(S, 'sit-blq', '<p>Los bloques son los grupos que defines en la herramienta Ideología (Mapa, menú inferior), por separado para cada convocatoria. Peso en el bloque = votos de la candidatura ÷ votos de todas las candidaturas del bloque. No hay clasificación previa ni oficial.</p>')}</section>
    <section class="card"><h3>Distribución territorial de sus resultados</h3>${terr}</section>${sources(R)}`;
}
function catBar(X) {
  return `<div class="dx-stack cats">${CAT_ORDER.map(k => X.counts[k] ? `<span style="width:${X.counts[k] / X.n * 100}%;background:${DXCOL[k]}" title="${CATS[k]}: ${X.counts[k]}"></span>` : '').join('')}</div>
    <p class="leg">${CAT_ORDER.map(k => `${sw(k)}${CATS[k]} <b>${X.counts[k] || 0}</b>`).join(' &nbsp; ')}</p>`;
}

// ------------------------------------------------------------------ Fortalezas y debilidades
const CRIT_HELP = (X, crit) => `<p><b>Criterio.</b> Para cada sección se calcula su porcentaje de voto (votos ÷ votos válidos de la sección) y su diferencia con la <b>media municipal</b> (${pc(X.pm)}: votos de la candidatura ÷ votos válidos del municipio, sumando las secciones).</p>
  <p>Esa diferencia se mide en <b>desviaciones típicas</b> (z). La desviación típica (${f(X.sd)} puntos en este municipio) resume cuánto varían habitualmente los resultados de la candidatura entre secciones; se pondera por los votos válidos para que las secciones pequeñas no pesen más que las grandes.</p>
  <ul><li>${sw('fd')}<b>Fortaleza destacada</b>: z ≥ +${crit.z} (al menos ${f(crit.z * X.sd)} puntos por encima de la media).</li><li>${sw('enc')}<b>Por encima de la media</b>: entre la media y +${crit.z}.</li><li>${sw('deb')}<b>Por debajo de la media</b>: entre −${crit.z} y la media.</li><li>${sw('dd')}<b>Debilidad destacada</b>: z ≤ −${crit.z}.</li></ul>
  <p><b>Por qué este criterio.</b> Se adapta a cada candidatura y municipio: lo «destacado» depende de cuánto varían de verdad sus resultados, no de un porcentaje fijo. Así se evitan etiquetas arbitrarias.</p>
  <p><b>Límites.</b> No es una prueba de significación estadística (los resultados son recuentos completos, no muestras). Las secciones con pocos votos válidos pueden tener porcentajes extremos por puro tamaño: revisa la columna «Válidos». Con menos de ${crit.minSecs} secciones la clasificación es poco fiable. El índice de fortaleza de la herramienta Fortaleza (% sección ÷ % municipio, umbrales 0,5 y 1,5) se muestra como columna de referencia.</p>`;
const COLS = [['id', 'Sección'], ['dist', 'Distrito'], ['v', 'Votos'], ['validos', 'Válidos'], ['pct', '% voto'], ['d', 'Dif. con la media (p.)'], ['z', 'z (desv. típicas)'], ['idx', 'Índice de fortaleza'], ['peso', 'Peso en su voto (%)'], ['cat', 'Clasificación']];
function fortalezas(S, R) {
  const X = R.SX, I = R.IMP, F = S.dx; if (X.na) return head(S, R, 'Fortalezas y debilidades') + `<p class="warn">${esc(X.na)}</p>`;
  const short = (rs, k) => rs.length ? `<table class="dx-t"><tr><th>Sección</th><th class="r">% voto</th><th class="r">Dif. (p.)</th><th class="r">z</th><th class="r">Votos</th></tr>${rs.slice(0, k).map(r => secRow(r, `<td>${secLabel(r.id)}</td><td class="r">${pc(r.pct)}</td><td class="r">${sg(r.d)}</td><td class="r">${sg(r.z)}</td><td class="r">${n0(r.v)}</td>`)).join('')}</table>${rs.length > k ? `<p class="mut">Se muestran ${k} de ${rs.length}. Todas en la tabla de secciones (filtro «Clasificación»).</p>` : ''}` : '<p class="mut">Ninguna sección cumple el criterio.</p>';
  const syn = id => R.SYN.items.find(i => i.id === id);
  // C · implantación territorial
  const dists = I.dists.length > 1 ? `<h4>Por distritos</h4><div class="scroll-x"><table class="dx-t"><tr><th>Distrito</th><th class="r">Secciones</th><th class="r">Votos</th><th class="r">% voto</th><th class="r">Dif. con la media (p.)</th><th class="r">Peso en su voto</th><th class="r">Peso en el electorado</th></tr>
    ${I.dists.map(d => `<tr><td>Distrito ${d.dist}</td><td class="r">${d.n}</td><td class="r">${n0(d.v)}</td><td class="r">${pc(d.pct)}</td><td class="r ${d.d >= 0 ? 'pos' : 'neg'}">${sg(d.d)}</td><td class="r">${pc(d.peso, 1)}</td><td class="r">${pc(d.elect, 1)}</td></tr>`).join('')}</table></div>
    <p class="mut">Un distrito con «peso en su voto» mayor que su «peso en el electorado» aporta a la candidatura más de lo que le correspondería por tamaño.</p>` : '<p class="mut">El municipio tiene un solo distrito: no hay desglose por distritos.</p>';
  const two = `<div class="tcols"><div><h4>Más votos (volumen)</h4><table class="dx-t">${I.topVol.map(r => secRow(r, `<td>${secLabel(r.id)}</td><td class="r">${n0(r.v)} votos</td><td class="r">${pc(r.pct, 1)}</td>`)).join('')}</table></div>
    <div><h4>Mayor porcentaje</h4><table class="dx-t">${I.topPct.map(r => secRow(r, `<td>${secLabel(r.id)}</td><td class="r">${pc(r.pct, 1)}</td><td class="r">${n0(r.v)} votos</td>`)).join('')}</table></div></div>
    <p>Coinciden <b>${I.overlap} de 5</b> secciones. ${I.overlap <= 2 ? 'Donde más votos obtiene no es donde mayor porcentaje alcanza: el volumen depende también del tamaño de la sección.' : 'Sus secciones con más votos son en buena parte las de mayor porcentaje.'}</p>`;
  const impl = I.na ? '' : `<div class="stats">${stat('coeficiente de variación del % por sección', f(I.cv), 'Desviación típica ÷ media municipal')}${stat('candidaturas con voto menos homogéneo', `${I.moreHomog} de ${I.nCands - 1}`)}${stat('secciones que reúnen la mitad de sus votos', `${I.half ?? '—'} de ${I.n}`)}${stat('ídem, todos los votos válidos (referencia)', I.halfRef ?? '—')}${stat('HHI relativo', f(I.hhiRel), 'HHI de la candidatura ÷ HHI de todos los votos válidos')}</div>
    ${reading(syn('distribucion'))}
    ${help(S, 'impl', `<p><b>Porcentaje (homogeneidad).</b> Coeficiente de variación = desviación típica de su % por sección ÷ su media municipal. Cuanto menor, más parecido es su porcentaje en todas las secciones. Se compara con el de las demás candidaturas del mismo municipio. Las candidaturas muy pequeñas suelen tener coeficientes altos simplemente por tener pocos votos.</p>
      <p><b>Volumen (concentración).</b> «Secciones que reúnen la mitad de sus votos»: ordenando las secciones de más a menos votos, cuántas hacen falta para sumar el 50 %. Se compara con el mismo cálculo para todos los votos válidos: si a la candidatura le bastan menos secciones, su voto está más concentrado que el electorado. El HHI relativo (herramienta Fortaleza) mide lo mismo: mayor que 1, más concentrado; menor que 1, más repartido.</p>
      <p><b>Volumen frente a porcentaje.</b> Una sección grande puede aportar muchos votos con un porcentaje discreto, y una pequeña un porcentaje alto con pocos votos. Por eso se muestran por separado.</p>`)}
    ${dists}<h4>Volumen y porcentaje no son lo mismo</h4>${two}`;
  // D · tabla
  const rows = X.rows.filter(r => (!F.cat || r.cat === F.cat) && (!F.dist || r.dist === F.dist)), k = F.sort.k, dir = F.sort.dir;
  const key = k === 'cat' ? (r => CAT_ORDER.indexOf(r.cat)) : k === 'id' || k === 'dist' ? (r => r.id) : (r => r[k] ?? -Infinity);
  rows.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * dir || (a.id < b.id ? -1 : 1); });
  const lim = F.all ? rows.length : 200, distList = [...new Set(X.rows.map(r => r.dist))].sort();
  const th = ([c, l]) => `<th class="${c === 'id' || c === 'dist' || c === 'cat' ? '' : 'r'}"><button class="sort${c === k ? ' on' : ''}" data-dxsort="${c}" aria-label="Ordenar por ${l}">${l}${c === k ? (dir < 0 ? ' ▼' : ' ▲') : ''}</button></th>`;
  const table = `<div class="dx-flt"><label>Clasificación <select data-dxf="cat"><option value="">Todas (${X.n})</option>${CAT_ORDER.map(c => `<option value="${c}" ${F.cat === c ? 'selected' : ''}>${CATS[c]} (${X.counts[c] || 0})</option>`).join('')}</select></label>
    ${distList.length > 1 ? `<label>Distrito <select data-dxf="dist"><option value="">Todos</option>${distList.map(d => `<option value="${d}" ${F.dist === d ? 'selected' : ''}>Distrito ${d}</option>`).join('')}</select></label>` : ''}<span class="mut">${rows.length} secciones · pulsa una fila para localizarla en el mapa · pulsa un encabezado para ordenar</span></div>
    <div class="scroll-x dx-big"><table class="dx-t dx-sec"><tr>${COLS.map(th).join('')}</tr>${rows.slice(0, lim).map(r => secRow(r, `<td>${secLabel(r.id)}</td><td>${r.dist}</td><td class="r">${n0(r.v)}</td><td class="r">${n0(r.validos)}</td><td class="r">${pc(r.pct)}</td><td class="r ${r.d >= 0 ? 'pos' : 'neg'}">${sg(r.d)}</td><td class="r">${sg(r.z)}</td><td class="r">${f(r.idx)}</td><td class="r">${f(r.peso)}</td><td>${sw(r.cat)}${CATS[r.cat]}</td>`)).join('')}</table></div>
    ${rows.length > 200 ? `<button class="link" data-dxall>${F.all ? 'Mostrar solo 200' : `Mostrar las ${rows.length}`}</button>` : ''}`;
  return `${head(S, R, 'Fortalezas y debilidades')}
    <div class="stats">${stat('media municipal', pc(X.pm))}${stat('desviación típica', f(X.sd) + ' p.')}${stat('fortaleza destacada', `${X.counts.fd} secc.`)}${stat('debilidad destacada', `${X.counts.dd} secc.`)}${stat('secciones analizadas', n0(X.n))}</div>
    ${catBar(X)}${X.caution ? `<p class="warn">⚠ Solo hay ${X.n} secciones con datos: la clasificación es poco fiable con menos de ${CRIT.minSecs}.</p>` : ''}${help(S, 'crit', CRIT_HELP(X, CRIT), 'Criterio estadístico: cómo se clasifican las secciones')}
    <p class="seg"><button data-dxmap="dx:cat">Ver la clasificación en el mapa</button><button data-dxmap="pct">Ver el % de voto</button></p>
    <section class="card"><h3>A · Secciones fuertes</h3><p class="mut">Fortaleza destacada: al menos ${CRIT.z} desviación típica por encima de su media municipal. Ordenadas de mayor a menor porcentaje.</p>${short(X.fuertes, 10)}</section>
    <section class="card"><h3>B · Secciones débiles</h3><p class="mut">Por debajo de su media municipal: <b>${X.debajo}</b> secciones; con debilidad destacada (al menos ${CRIT.z} desviación típica por debajo): <b>${X.counts.dd}</b>. Ordenadas de menor a mayor porcentaje.</p>${short(X.debiles, 10)}</section>
    <section class="card"><h3>C · Implantación territorial</h3>${impl}</section>
    <section class="card"><h3>D · Tabla de secciones</h3>${table}</section>${sources(R)}`;
}

// ------------------------------------------------------------------ Competitividad electoral
function competitividad(S, R) {
  const C = R.COMP, T = R.SIT, s = T.sel, X = R.SX, F = S.dx, M = C.R; if (X.na) return head(S, R, 'Competitividad electoral') + `<p class="warn">${esc(X.na)}</p>`;
  const mx = Math.max(...C.dist.map(r => Math.abs(r.dp))) || 1, rvName = M ? (C.dist.find(r => r.cod === C.rival) || { siglas: C.rival }).siglas : '—';
  const dist = `<table class="dx-t"><tr><th>Candidatura</th><th class="r">% s/ válidos</th><th class="r">Dif. en votos</th><th class="r">Dif. en puntos</th><th class="dx-div-h">${esc(s.siglas)} por detrás · por delante</th></tr>
    ${C.dist.map(r => `<tr${r.cod === C.nearest.cod ? ' class="me2"' : ''}><td>${esc(r.siglas)}${r.cod === C.nearest.cod ? ' <span class="badge">más próxima</span>' : ''}${T.above && r.cod === T.above.cod ? ' <span class="badge g">inmediatamente por delante</span>' : ''}${T.below && r.cod === T.below.cod ? ' <span class="badge g">inmediatamente por detrás</span>' : ''}</td>
      <td class="r">${pc(r.pct)}</td><td class="r ${r.dv >= 0 ? 'pos' : 'neg'}">${sgn0(r.dv)}</td><td class="r ${r.dp >= 0 ? 'pos' : 'neg'}">${sg(r.dp)}</td><td class="dx-div"><span class="${r.dp >= 0 ? 'p' : 'n'}" style="width:${Math.abs(r.dp) / mx * 50}%"></span></td></tr>`).join('')}</table>
    <p class="mut">Ordenadas de menor a mayor distancia en puntos. Diferencia = ${esc(s.siglas)} menos la otra candidatura (totales oficiales).</p>`;
  const rk = C.ranks.dist, nR = Object.values(rk).reduce((a, b) => a + b, 0), rkKeys = Object.keys(rk).map(Number).sort((a, b) => a - b);
  const pos = `<div class="dx-bars">${rkKeys.map(k => `<div class="dx-bar"><span class="l">${ord(k)} posición</span><span class="b"><i style="width:${rk[k] / nR * 100}%"></i></span><span class="v">${rk[k]} secc.</span></div>`).join('')}</div>`;
  const terr = C.terr.length ? `<table class="dx-t"><tr><th>Candidatura</th><th class="r">Secciones en que va justo por delante</th><th class="r">Distancia media (p.)</th><th class="r">Secciones en que va justo por detrás</th><th class="r">Distancia media (p.)</th></tr>
    ${C.terr.slice(0, 8).map(a => `<tr><td>${esc(a.siglas)}</td><td class="r">${a.above}</td><td class="r">${f(a.gapA)}</td><td class="r">${a.below}</td><td class="r">${f(a.gapB)}</td></tr>`).join('')}</table>` : '<p class="mut">Sin datos.</p>';
  const opts = C.dist.map(r => `<option value="${r.cod}" ${r.cod === C.rival ? 'selected' : ''}>${esc(r.siglas)}</option>`).join('');
  const list = (rs, cols, k = 12, hd = '') => rs.length ? `<div class="scroll-x"><table class="dx-t">${hd}${rs.slice(0, k).map(r => secRow(r, cols(r))).join('')}</table></div>${rs.length > k ? `<p class="mut">${k} de ${rs.length}.</p>` : ''}` : '<p class="mut">Ninguna.</p>';
  const pairH = `<tr><th>Sección</th><th class="r">${esc(s.siglas)}</th><th class="r">${esc(rvName)}</th><th class="r">Diferencia</th></tr>`;
  const pair = [r => `<td>${secLabel(r.id)}</td><td class="r">${pc(r.pc, 1)}</td><td class="r">${pc(r.pr, 1)}</td><td class="r ${r.d >= 0 ? 'pos' : 'neg'}">${sg(r.d)} p.</td>`, 12, pairH];
  const rv = !M ? '<p class="mut">No hay otras candidaturas.</p>' : `<div class="dx-flt"><label>Comparar con <select data-dxf="rival">${opts}</select></label><label>Margen de proximidad <input type="number" min="0.5" max="50" step="0.5" value="${F.thr}" data-dxf="thr" aria-label="Margen de proximidad en puntos"> puntos</label><button data-dxmap="dx:riv">Ver la diferencia en el mapa</button></div>
    <div class="stats">${stat('diferencia municipal (suma de secciones)', sg(M.dm) + ' p.')}${stat(`secciones con más % que ${esc(rvName)}`, `${M.ahead} de ${M.n}`)}${stat(`secciones con menos % que ${esc(rvName)}`, `${M.behind} de ${M.n}`)}${stat(`secciones a ≤ ${f(F.thr, 1)} p.`, `${M.near.length} de ${M.n}`)}</div>
    <h4>Secciones con resultados próximos (diferencia ≤ ${f(F.thr, 1)} p.)</h4><p class="mut">Ordenadas de menor a mayor diferencia.</p>${list(M.near, ...pair)}
    <h4>Secciones donde ${esc(rvName)} tiene una ventaja especialmente superior</h4><p class="mut">Su ventaja supera la habitual en al menos ${CRIT.z} desviación típica (${f(M.sd)} p.). Ordenadas de mayor a menor ventaja.</p>${list(M.muchAhead, ...pair)}`;
  const lead = list(C.lead, r => `<td>${secLabel(r.id)}</td><td>${esc(r.siglas)}</td><td class="r">${pc(r.pl, 1)}</td><td class="r">${pc(r.pc, 1)}</td><td class="r neg">−${f(r.gap)} p.</td>`, 10, `<tr><th>Sección</th><th>Más votada</th><th class="r">% más votada</th><th class="r">% ${esc(s.siglas)}</th><th class="r">Distancia</th></tr>`);
  return `${head(S, R, 'Competitividad electoral')}
    <p class="warn">⚠ <b>Proximidad no es transferencia.</b> Que dos candidaturas tengan porcentajes parecidos no indica que compartan votantes ni que puedan intercambiarlos: los resultados agregados no permiten conocer el comportamiento individual de los electores. Este apartado no calcula concejales (están en «Concejales»).</p>
    <section class="card"><h3>A · Distancia respecto a las demás candidaturas</h3>${reading(R.SYN.items.find(i => i.id === 'proximidad') || {})}<div class="scroll-x">${dist}</div></section>
    <section class="card"><h3>Posición de ${esc(s.siglas)} en las secciones</h3>${pos}<p class="mut">Número de secciones en que ocupa cada puesto (1.ª = la más votada en la sección).</p></section>
    <section class="card"><h3>Competidoras directas por sección</h3>${terr}${help(S, 'adj', '<p>En cada sección se ordenan las candidaturas por votos y se anota cuál va justo por delante y cuál justo por detrás de la candidatura analizada. La tabla cuenta en cuántas secciones ocurre con cada candidatura y la distancia media en puntos. Identifica con quién compite más a menudo por la misma posición; no indica intercambio de votos.</p>')}</section>
    <section class="card"><h3>B · Competencia territorial con otra candidatura</h3>${rv}${help(S, 'rival', `<p>Diferencia por sección = % de ${esc(s.siglas)} − % de la otra candidatura (puntos, sobre votos válidos de la sección). «Próxima» = diferencia, en valor absoluto, igual o menor que el margen elegido (5 puntos por defecto; puedes cambiarlo). «Ventaja especialmente superior» = secciones en que la otra candidatura va por delante y la diferencia se aleja de la diferencia municipal al menos ${CRIT.z} desviación típica (ponderada por votos válidos), es decir, mucho más de lo habitual en el municipio.</p>`)}</section>
    <section class="card"><h3>Secciones donde queda más lejos de la candidatura más votada</h3>${lead}</section>${sources(R)}`;
}

// ------------------------------------------------------------------ Síntesis
function sintesis(S, R) {
  const Y = R.SYN, PA = R.PA;
  return `${head(S, R, 'Síntesis del diagnóstico')}
    <p class="mut">Informe generado automáticamente con reglas fijas. Cada respuesta separa los <span class="tag tag-obs">datos observados</span>, los <span class="tag tag-ind">indicadores</span> calculados con ellos y la <span class="tag tag-it">interpretación</span> que se deriva de esos indicadores. No se hacen afirmaciones causales.</p>
    ${Y.items.map(it => `<section class="card"><h3>${esc(it.q)}</h3>${reading(it)}</section>`).join('')}
    <section class="card"><h3>¿Qué aspectos merecen un análisis más detallado?</h3>${Y.att.length ? `<ul class="dx-att">${Y.att.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p class="mut">Las reglas no señalan ningún aspecto especial.</p>'}
      ${PA && PA.ok && PA.r != null ? `<p class="mut">Asociación entre participación y % de voto por sección: r = ${f(PA.r)} (${strength(PA.r)}; n = ${PA.n}).</p>` : ''}</section>
    <section class="card"><h3>Reglas utilizadas</h3><ul class="dx-att">
      <li>Fortaleza o debilidad destacada: la sección se separa de la media municipal al menos ${CRIT.z} desviación típica (ponderada por votos válidos).</li>
      <li>Homogeneidad: coeficiente de variación del % por sección, comparado con el de las demás candidaturas del municipio.</li>
      <li>Concentración del volumen: secciones que reúnen la mitad de sus votos, comparadas con las que reúnen la mitad de los votos válidos.</li>
      <li>Proximidad: diferencia de porcentajes a escala municipal y candidaturas que van justo por delante o por detrás en cada sección. Margen de proximidad: ${f(S.dx.thr, 1)} puntos (ajustable en Competitividad).</li>
      <li>Asociación con la participación: r de Pearson entre secciones; |r| ≥ ${CRIT.rMod} moderada y ≥ ${CRIT.rFuerte} fuerte (convención de Cohen). Una correlación entre secciones no permite conclusiones sobre electores individuales (falacia ecológica).</li>
      <li>Renta y voto: misma conclusión que en Voto y renta (r de Pearson entre secciones con renta C o P; tercios de renta; al menos ${VCRIT.minSecs} secciones). Es una asociación entre secciones, no una relación causal ni individual.</li>
      <li>Aspectos señalados: discrepancias de origen, pocas secciones, fortalezas con poco volumen, debilidades en secciones con mucho electorado, distancia corta con la candidatura inmediatamente anterior o posterior y asociación con la participación.</li></ul></section>${sources(R)}`;
}

// ------------------------------------------------------------------ Evolución (series con la candidatura que el usuario elige en cada convocatoria)
// v15: varias series (la principal + hasta MAX_CMP de comparación). Con una sola serie el gráfico es idéntico al de v14.
const YEARS_W = 640, YEARS_H = 250;
// series: [{ pts, col, main, name }] — o, por compatibilidad, directamente la lista de puntos de una sola serie
export function lineChart(series, metric, title) {
  if (Array.isArray(series) && (!series.length || !series[0].pts)) series = [{ pts: series, main: true }];
  const multi = series.length > 1, points = series[0].pts;
  const W = YEARS_W, H = YEARS_H, m = { l: 58, r: 46, t: 24, b: 52 }, pw = W - m.l - m.r, ph = H - m.t - m.b, val = p => metric === 'pct' ? p.pct : p.votos;
  if (!points.length) return '<div class="cx-empty">Marca al menos una convocatoria.</div>';
  const tOf = p => p.t ?? p.year, ys = points.map(tOf), y0 = Math.min(...ys), y1 = Math.max(...ys), ok = series.flatMap(s => s.pts.filter(p => p.ok));
  const sx = y => y1 === y0 ? m.l + pw / 2 : m.l + (y - y0) / (y1 - y0) * pw, top = Math.max(1, ...ok.map(val)) * 1.15, sy = v => m.t + ph - v / top * ph;
  const step = (() => { const raw = top / 4, p10 = Math.pow(10, Math.floor(Math.log10(raw))), k = raw / p10; return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * p10; })();
  const grid = []; for (let v = 0; v <= top + 1e-9; v += step) grid.push(v);
  const fmt = v => metric === 'pct' ? f(v, 2) + ' %' : n0(v), lab = v => metric === 'pct' ? v.toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' %' : n0(v);
  const tipOf = p => `${p.label} · ${p.siglas}${p.name ? ` (${p.name})` : ''}\n${fmt(val(p))}${metric === 'pct' ? ` · ${n0(p.votos)} votos de ${n0(p.validos)} válidos` : ` · ${f(p.pct, 2)} %`}${p.lvl === 'P' ? '\nCon cautela: IoU ' + f(p.iou) : p.lvl === 'C' ? '\nComparable: IoU ' + f(p.iou) : ''}`;
  const sty = s => multi ? ` style="stroke:${s.col}${s.main ? '' : ';stroke-width:2'}"` : '', dsty = (s, caut) => multi ? ` style="${caut ? `fill:#fff;stroke:${s.col};stroke-width:2.5` : `fill:${s.col}`}"` : '';
  let seg = '', dots = '', nd = '';
  // Se pinta de la última a la primera serie para que la principal quede siempre por encima
  for (const s of [...series].reverse()) { const P = s.pts;
    // Tramos: solo entre convocatorias CONSECUTIVAS de la serie con dato en ambas (sin interpolar huecos); discontinuo si alguna es «con cautela»
    for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (a.ok && b.ok) seg += `<line x1="${sx(tOf(a)).toFixed(1)}" y1="${sy(val(a)).toFixed(1)}" x2="${sx(tOf(b)).toFixed(1)}" y2="${sy(val(b)).toFixed(1)}" class="ev-line${a.lvl === 'P' || b.lvl === 'P' ? ' caut' : ''}${multi ? (s.main ? ' main' : ' cmp') : ''}"${sty(s)}/>`; }
    dots += P.map(p => { const x = sx(tOf(p)).toFixed(1);
      if (!p.ok) { if (!multi) return `<g class="ev-na"><title>${esc(`${p.label}: datos no disponibles. ${p.why}`)}</title><text x="${x}" y="${m.t + ph - 6}" text-anchor="middle">n/d</text></g>`; return ''; }
      const y = sy(val(p)).toFixed(1), tip = (multi ? (s.main ? 'Principal · ' : 'Comparación · ') : '') + tipOf(p), lbl = !multi || s.main;
      return `<g class="ev-pt${p.lvl === 'P' ? ' caut' : ''}${multi ? (s.main ? ' main' : ' cmp') : ''}" data-tip="${esc(tip)}" data-ser="${s.main ? 'main' : esc(s.uid || '')}"><title>${esc(tip)}</title><circle cx="${x}" cy="${y}" r="${multi && !s.main ? 4.5 : 6}"${dsty(s, p.lvl === 'P')}/>${lbl ? `<text x="${x}" y="${(+y - 11).toFixed(1)}" text-anchor="middle" class="v">${metric === 'pct' ? f(val(p), 1) + ' %' : n0(val(p))}</text>` : ''}</g>`; }).join('');
  }
  if (multi) points.forEach((p0, i) => {   // Sin dato (varias series): marcas huecas tachadas bajo el eje, nunca un punto en 0
    const na = series.filter(s => !s.pts[i].ok); if (!na.length) return; const x = sx(tOf(p0));
    nd += na.map((s, k) => { const cx = (x + (k - (na.length - 1) / 2) * 12).toFixed(1), cy = H - 14, p = s.pts[i];
      return `<g class="ev-nd" data-ser="${s.main ? 'main' : esc(s.uid || '')}"><title>${esc(`${p.label} · ${s.name}: datos no disponibles. ${p.why}`)}</title><circle cx="${cx}" cy="${cy}" r="4.5" style="stroke:${s.col}"/><line x1="${(+cx - 3.5).toFixed(1)}" y1="${cy + 3.5}" x2="${(+cx + 3.5).toFixed(1)}" y2="${cy - 3.5}" style="stroke:${s.col}"/></g>`; }).join(''); });
  // Banda por convocatoria (varias series): un solo tooltip con todas las candidaturas de ese año
  const bands = !multi ? '' : points.map((p0, i) => { const x = sx(tOf(p0)), w = points.length > 1 ? Math.min(60, pw / (points.length - 1)) : 60;
    const tip = `${p0.label}\n` + series.map(s => { const p = s.pts[i]; return `${s.main ? '★ ' : '· '}${p.ok ? `${p.siglas}: ${fmt(val(p))}${metric === 'pct' ? ` (${n0(p.votos)} votos)` : ` (${f(p.pct, 2)} %)`}` : `${p.siglas || s.name}: datos no disponibles`}`; }).join('\n');
    return `<rect class="ev-band" x="${(x - w / 2).toFixed(1)}" y="${m.t}" width="${w.toFixed(1)}" height="${ph}" data-tip="${esc(tip)}"><title>${esc(tip)}</title></rect>`; }).join('');
  const xl = points.map(p => `<text x="${sx(tOf(p)).toFixed(1)}" y="${H - 30}" text-anchor="middle" class="yr">${esc(p.xl ?? p.year)}</text>${multi ? '' : `<text x="${sx(tOf(p)).toFixed(1)}" y="${H - 14}" text-anchor="middle" class="sg">${esc(p.ok || p.siglas ? (p.siglas || '').slice(0, 15) : '')}</text>`}`).join('');
  return `<svg class="ev-svg${multi ? ' multi' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${grid.map(v => `<line x1="${m.l}" x2="${m.l + pw}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}" class="grid"/><text x="${m.l - 8}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end">${lab(v)}</text>`).join('')}
    <line x1="${m.l}" x2="${m.l + pw}" y1="${m.t + ph}" y2="${m.t + ph}" class="axis"/>${bands}${seg}${dots}${xl}${nd}</svg>`;
}
const ptTable = (pts, sec) => `<div class="scroll-x"><table class="dx-t ev-t"><tr><th>Convocatoria</th><th>Candidatura</th><th class="r">Votos</th><th class="r">Válidos</th><th class="r">% voto</th>${sec ? '<th>Correspondencia</th>' : ''}</tr>
  ${pts.map(p => p.ok ? `<tr><td>${esc(p.label)}</td><td title="${esc(p.name)}">${esc(p.siglas)}</td><td class="r">${n0(p.votos)}</td><td class="r">${n0(p.validos)}</td><td class="r"><b>${pc(p.pct)}</b></td>${sec ? `<td>${p.lvl === 'self' ? 'Sección elegida' : `${p.other !== sec ? secLabel(p.other) + ' · ' : ''}<span class="lv lv-${p.lvl}">${p.lvl === 'C' ? 'Comparable' : 'Con cautela'}</span> IoU ${f(p.iou)}`}${(p.av || []).map(c => ` · <span class="warn-i" title="${esc(AVISOS[c] || c)}">⚠ ${esc(AVISO_CORTO[c] || c)}</span>`).join('')}</td>` : ''}</tr>`
    : `<tr class="na"><td>${esc(p.label)}</td><td>${p.siglas ? esc(p.siglas) : '—'}</td><td colspan="3"><b>Datos no disponibles</b>${sec ? '' : ` · <span class="mut">${esc(p.why)}</span>`}</td>${sec ? `<td>${p.lvl === 'N' ? '<span class="lv lv-N">No comparable</span> ' : ''}<span class="mut">${esc(p.why)}</span></td>` : ''}</tr>`).join('')}</table></div>`;
// Tabla comparativa (varias series): una columna por candidatura; % de voto y, debajo, votos. «n/d» nunca es 0.
const swatch = s => `<i class="ev-sw${s.main ? ' main' : ''}" style="background:${s.col}"></i>`;
function cmpTable(series, key, sec) {
  const P = series[0][key];
  const corr = i => { const p = series.map(s => s[key][i]).find(p => p.lvl) || P[i]; return p.lvl === 'self' ? 'Sección elegida' : p.lvl === 'C' || p.lvl === 'P' ? `<span class="lv lv-${p.lvl}">${p.lvl === 'C' ? 'Comparable' : 'Con cautela'}</span> IoU ${f(p.iou)}` : p.lvl === 'N' ? '<span class="lv lv-N">No comparable</span>' : '<span class="mut">—</span>'; };
  return `<div class="scroll-x"><table class="dx-t ev-t ev-cmp"><tr><th>Convocatoria</th>${series.map(s => `<th class="r">${swatch(s)}${esc(s.name)}${s.main ? ' <span class="badge">principal</span>' : ''}</th>`).join('')}${sec ? '<th>Correspondencia</th>' : ''}</tr>
    ${P.map((p0, i) => `<tr><td>${esc(p0.label)}</td>${series.map(s => { const p = s[key][i];
      return p.ok ? `<td class="r" title="${esc(`${p.siglas}${p.name ? ' · ' + p.name : ''}`)}"><b>${pc(p.pct)}</b><br><span class="mut">${esc(p.siglas)} · ${n0(p.votos)} votos</span></td>`
        : `<td class="r na" title="${esc(p.why)}"><b>n/d</b><br><span class="mut">${p.siglas ? esc(p.siglas) + ' · ' : ''}datos no disponibles</span></td>`; }).join('')}${sec ? `<td>${corr(i)}</td>` : ''}</tr>`).join('')}</table></div>
    <p class="mut">Pasa el puntero por una celda «n/d» para ver el motivo. Votos y porcentajes: suma de las mesas.</p>`;
}
function evolucion(S, R) {
  const V = S.ev, Dd = S.evd; if (!Dd) return head(S, R, 'Evolución') + '<p class="mut">Cargando las convocatorias…</p>';
  const met = V.metric, on = k => met === k ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"', son = k => V.scope === k ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"';
  const SER = Dd.series, multi = SER.length > 1, cmp = SER.slice(1);
  // Candidaturas ya usadas en otra serie de la misma convocatoria: no se pueden repetir (se muestran deshabilitadas)
  const used = (eid, own) => new Set(SER.filter(s => s.uid !== own).map(s => s.sel[eid]).filter(Boolean));
  const opts = (e, cur, own) => { const u = used(e.id, own); return e.list.map(c => `<option value="${c.cod}" ${c.cod === cur ? 'selected' : ''}${u.has(c.cod) && c.cod !== cur ? ' disabled' : ''} title="${esc(c.name)}">${esc(c.siglas)} (${n0(c.votos)})</option>`).join(''); };
  const cell = (e, s) => !e.list.length ? `<span class="mut">${esc(e.noList)}</span>`
    : s.main ? `<select data-evsel="${e.id}" aria-label="Candidatura principal en ${esc(e.label)}" ${e.inc ? '' : 'disabled'}><option value="">— Sin seleccionar —</option>${opts(e, e.cod, s.uid)}</select>`
    : `<select data-evcsel="${e.id}" data-evs="${s.uid}" aria-label="${esc(s.name)} en ${esc(e.label)}" ${e.inc ? '' : 'disabled'}><option value="">— Sin seleccionar —</option>${opts(e, s.sel[e.id] || '', s.uid)}</select>`;
  const hdr = `<tr><th>Convocatoria</th><th>${multi ? swatch(SER[0]) : ''}Candidatura ${multi ? 'principal' : 'seleccionada'}</th>${cmp.map(s => `<th class="ev-colh">${swatch(s)}${esc(s.name)} <button class="ev-del" data-evdel="${s.uid}" title="Quitar de la comparación" aria-label="Quitar ${esc(s.name)} de la comparación">×</button></th>`).join('')}${multi ? '' : '<th>Denominación completa</th>'}</tr>`;
  const rows = Dd.entries.map(e => `<tr${e.inc ? '' : ' class="off"'}><td><label class="ev-chk"><input type="checkbox" data-evinc="${e.id}" ${e.inc ? 'checked' : ''}> ${esc(e.label)}${e.id === S.election ? ' <span class="badge g">vista</span>' : ''}</label></td>
      <td>${cell(e, SER[0])}</td>${cmp.map(s => `<td>${cell(e, s)}</td>`).join('')}${multi ? '' : `<td class="mut">${e.cod && e.names[e.cod] ? esc(e.names[e.cod]) : ''}</td>`}</tr>`).join('');
  const view = Dd.entries.find(e => e.id === S.election), full = cmp.length >= Dd.maxCmp;
  const add = `<div class="dx-flt ev-add"><label>Añadir candidatura a la comparación <select data-evadd ${full ? 'disabled' : ''}><option value="">${full ? `Máximo ${Dd.maxCmp} candidaturas de comparación` : `— Elige una candidatura de ${esc(Dd.viewLabel)} —`}</option>${full || !view ? '' : view.list.map(c => `<option value="${c.cod}" ${used(view.id, null).has(c.cod) ? 'disabled' : ''}>${esc(c.siglas)} (${n0(c.votos)})</option>`).join('') + `<option value="*">Otra: sin candidatura en ${esc(Dd.viewLabel)} (elegir año por año)</option>`}</select></label>
    <span class="mut">Se añade una columna con esa candidatura en ${esc(Dd.viewLabel)}. En las demás convocatorias elige tú la candidatura de cada año: no se asignan por siglas.</span></div>`;
  const sec = V.scope === 'sec', key = sec ? 'secPts' : 'muniPts', secOpts = Dd.secList.map(id => `<option value="${id}" ${id === V.sec ? 'selected' : ''}>${secLabel(id)} · ${Dd.secN[id]} de ${Dd.others} convocatorias con correspondencia</option>`).join('');
  const chartSeries = SER.map(s => ({ pts: s[key], col: s.col, main: s.main, name: s.name, uid: s.uid }));
  const legend = multi ? `<p class="leg ev-leg">${SER.map(s => `<span class="ev-li${s.main ? ' main' : ''}"><i class="ev-ln" style="background:${s.col}"></i>${s.main ? '<b>' : ''}${esc(s.name)}${s.main ? '</b>&nbsp;(principal)' : ''}</span>`).join('')}</p>
      <p class="leg"><i class="ev-k nd"></i>Sin dato (marca bajo el eje: no es cero, no se une con línea)${sec ? ' · <i class="ev-k cautm"></i>Con cautela (IoU 0,95 – 0,98; punto hueco, línea discontinua)' : ''}</p>`
    : sec ? `<p class="leg"><i class="ev-k ok"></i>Comparable (IoU ≥ 0,98) <i class="ev-k caut"></i>Con cautela (IoU 0,95 – 0,98; línea discontinua) · <b>n/d</b> no comparable o sin dato</p>`
    : `<p class="leg"><i class="ev-k ok"></i>Dato de la convocatoria · <b>n/d</b> datos no disponibles (sin línea: no se interpola)</p>`;
  const mixed = mixedTypes(Dd.entries.filter(e => e.inc).map(e => e.id)), mixWarn = mixed ? `<p class="warn ev-mix">⚠ <b>Aviso metodológico.</b> ${esc(MIXED_WARN)}${met === 'votos' ? ' Con votos absolutos la diferencia de censo pesa todavía más: el porcentaje es más comparable.' : ''}</p>` : '';
  const scopeName = sec ? (V.sec ? secLabel(V.sec) : 'Sección') : 'Municipio', mainRead = sec ? Dd.secRead : Dd.muniRead;
  // v19: avisos de la sección en alguna convocatoria de la serie (p. ej. delimitación incierta en generales 2015): se explican bajo el gráfico
  const avPts = sec ? (SER[0].secPts || []).filter(p => p.ok && p.av) : [], avCodes = [...new Set(avPts.flatMap(p => p.av))];
  const avWarn = avCodes.map(c => `<p class="warn">⚠ <b>${esc(avPts.filter(p => p.av.includes(c)).map(p => p.label).join(', '))}: ${esc(AVISO_CORTO[c] || c)}.</b> ${esc(AVISOS[c] || '')}</p>`).join('');
  const cmpReads = multi && mainRead ? cmp.map(s => `<h4>${swatch(SER[0])}${esc(SER[0].name)} frente a ${swatch(s)}${esc(s.name)}</h4>${reading(Dd.cmpRead[key][s.uid])}`).join('') : '';
  const body = sec && !V.sec ? '<p class="mut">Elige una sección en el selector o pulsa una sección del mapa. El mapa colorea cada sección según en cuántas convocatorias tiene una sección equivalente fiable.</p>'
    : `${mixWarn}${avWarn}<div class="ev-chart">${lineChart(multi ? chartSeries : SER[0][key], met, sec ? 'Evolución de la sección' : 'Evolución municipal')}</div>${legend}
      ${multi ? `<h4>${swatch(SER[0])}Candidatura principal · ${esc(scopeName)}</h4>` : ''}${reading(mainRead)}${cmpReads}${multi ? cmpTable(SER, key, sec ? V.sec : null) : ''}
      ${multi ? `<details class="ev-det"><summary>Detalle de la candidatura principal</summary>${ptTable(SER[0][key], sec ? V.sec : null)}</details>` : ptTable(SER[0][key], sec ? V.sec : null)}`;
  return `${head(S, R, 'Evolución')}
    <section class="card"><h3>1 · Convocatorias y candidaturas</h3><p class="mut">Marca las convocatorias de la serie y elige en cada una la candidatura que quieres seguir. No hay equivalencias automáticas: aunque coincidan las siglas, la correspondencia la decides tú. Estas selecciones son propias de Evolución y no cambian las del Histórico.</p>
      <div class="scroll-x"><table class="dx-t ev-sel">${hdr}${rows}</table></div>${add}
      <p class="seg"><button data-evall>Incluir todas</button><button data-evclear>Quitar todas las selecciones</button></p></section>
    <section class="card"><h3>2 · Evolución ${sec ? 'de una sección' : 'municipal'}</h3>
      <div class="dx-flt ev-ctl"><span>Ámbito</span><p class="seg"><button data-evscope="muni"${son('muni')}>Municipio</button><button data-evscope="sec"${son('sec')}>Sección electoral</button></p>
        <span>Indicador</span><p class="seg"><button data-evmet="pct"${on('pct')}>% de voto</button><button data-evmet="votos"${on('votos')}>Votos</button></p></div>
      ${sec ? `<div class="dx-flt"><label>Sección (${esc(Dd.viewLabel)}) <select data-evsec><option value="">— Elige una sección —</option>${secOpts}</select></label>${V.sec ? `<button data-dxsec="${V.sec}" class="link">Localizar en el mapa</button>` : ''}</div>` : ''}
      ${body}</section>
    ${help(S, 'evo', `<p><b>Porcentaje:</b> votos de la candidatura ÷ votos válidos (candidaturas + blancos), con la suma de las mesas en todas las convocatorias. Es la misma fuente que usa el Histórico; los totales oficiales del municipio pueden diferir ligeramente.</p>
      <p><b>Varias candidaturas:</b> cada columna de la tabla 1 es una serie independiente: eliges a mano su candidatura en cada convocatoria. No se agrupan coaliciones ni denominaciones distintas; si eliges denominaciones distintas en años distintos, la leyenda las muestra todas. Todas las series usan los mismos cálculos y la misma correspondencia territorial que la principal. El gráfico tiene un único eje: o porcentaje, o votos, nunca los dos a la vez.</p>
      <p><b>Secciones:</b> el seccionado cambia con el tiempo. La sección elegida se compara con su equivalente en cada convocatoria mediante las tablas de comparabilidad del proyecto (superficie común ÷ superficie total, IoU): ≥ 0,98 comparable; 0,95 – 0,98 con cautela; &lt; 0,95 o sin equivalente: datos no disponibles. No se reparten votos entre secciones divididas o fusionadas ni se interpolan años.</p>
      <p><b>Lectura automática:</b> estabilidad si la variación entre la primera y la última convocatoria con datos es menor de ${f(ECRIT.stable, 0)} punto; «cambio importante» si entre dos convocatorias consecutivas de la serie varía ${f(ECRIT.big, 0)} puntos o más; «recuperación» si a una caída le sigue una subida de al menos ${f(ECRIT.stable, 0)} punto. La comparación describe la distancia en puntos entre la principal y cada candidatura en las convocatorias con dato en ambas. No se atribuyen causas.</p>
      <p><b>Municipios con alerta de alineación (2007)</b> y de menos de 250 habitantes quedan fuera de la serie en esa convocatoria.</p>`, 'Cómo se calcula')}${sources(R)}`;
}


// ------------------------------------------------------------------ Voto y renta (v20): % de voto de la candidatura frente a la renta de las secciones
function votorenta(S, R) {
  const V = R.VR, P = R.VRP;
  const h = head(S, R, 'Voto y renta');
  if (!V) return h + '<p class="mut">Sin datos de renta.</p>';
  const nd = V.fuera.N + V.fuera.A + V.fuera.S + V.fuera.X;
  const counts = V.year ? `<p class="mut">Renta neta media por persona de ${V.year} (INE, euros corrientes), la que corresponde a ${esc(S.elLabel)}. Secciones analizadas: <b data-vr="n">${n0(V.n)}</b> con renta directa (C: ${n0(V.nC)}) o con cautela (P: ${n0(V.nP)}). Fuera del análisis por no tener renta válida: ${n0(nd)} (sin correspondencia territorial ${n0(V.fuera.N)}, valor asignado por el INE ${n0(V.fuera.A)}, sin dato del INE ${n0(V.fuera.S + V.fuera.X)})${V.sinRes ? `; sin votos válidos: ${n0(V.sinRes)}` : ''}.</p>` : '';
  const concl = `<section class="card vr-concl"><h3>Conclusión</h3><p class="vr-main" data-vr="concl" data-cls="${V.na || V.cls}">${esc(V.long)}</p>${V.na ? '' : `<p>${esc(V.quant)}</p>`}
    ${V.na ? '' : `<p class="mut">Intensidad de la relación: ${esc(V.strength)} (r = ${f(V.r)}; Spearman ρ = ${V.sp.ok ? f(V.sp.rho) : '—'}).${V.sens === 'cambia' ? ' <b>Sin las secciones con cautela (P) la conclusión sería otra:</b> tómala con prudencia.' : V.sens === 'igual' ? ' Sin las secciones con cautela (P) la conclusión es la misma.' : ''}</p>`}
    ${counts}<p class="warn">⚠ ${esc(AVISO_ECOLOGICA)} La renta no explica por sí sola el voto: otras características de las secciones pueden influir.</p></section>`;
  let graph = '';
  if (!V.na) {
    const pts = V.points.map(p => ({ id: p.id, x: p.x, y: p.y, w: p.st, cau: p.st === 'P' }));
    const D = { points: pts, reg: regression(pts.map(p => p.x), pts.map(p => p.y)), ax: { label: `Renta neta media por persona ${V.year} (€)`, unit: 'eur' }, ay: { label: `% de voto · ${R.name}`, unit: '%' }, clip: 'vrclip' };
    graph = `<section class="card cx-chart" id="vrChart"><h3>Cada punto es una sección</h3>${scatter(D, () => '#2b6cb0')}<div id="vrTip" class="cxtip" hidden></div>
      <p class="mut">Línea discontinua: tendencia (regresión lineal). Puntos con borde naranja: renta con cautela (P). ${esc(AVISO_EUROS)}</p>
      <p class="seg"><button data-dxmap="renta">Ver la renta en el mapa</button><button data-dxmap="pct">Ver el % de voto en el mapa</button></p></section>`;
  }
  const part = P && !P.na ? `<section class="card"><h3>Renta y participación</h3><p>${esc(P.long)}</p><p>${esc(P.quant)}</p><p class="mut">r = ${f(P.r)} (${esc(P.strength)}); ${n0(P.n)} secciones. La participación es votantes ÷ censo.</p></section>` : '';
  const how = help(S, 'vr', `<p><b>Variables:</b> porcentaje de voto de la candidatura sobre los votos válidos de cada sección (suma de mesas) y renta neta media por persona del INE para el año de la convocatoria. Solo entran las secciones con renta directa (C) o con cautela (P); las secciones sin correspondencia territorial (N), con valor asignado por el INE (A) o sin dato (S) quedan fuera y nunca cuentan como cero. No se mezclan convocatorias ni años de renta.</p>
    <p><b>Conclusión automática:</b> se necesitan al menos ${VCRIT.minSecs} secciones. Se usa la r de Pearson entre secciones: por debajo de ${f(VCRIT.rNula, 1)} (en valor absoluto) no hay relación clara; por debajo de ${f(VCRIT.rMod, 1)} la relación es débil; desde ${f(VCRIT.rMod, 1)} es moderada y desde ${f(VCRIT.rFuerte, 1)}, fuerte («claramente»). Aunque la relación sea moderada o fuerte, si la diferencia entre el tercio de secciones de menor renta y el de mayor renta es menor de ${f(VCRIT.minDif, 0)} punto se indica que la diferencia es pequeña y no relevante. Si la tendencia y los tercios no van en el mismo sentido, no se afirma ninguna relación.</p>
    <p><b>Tercios:</b> las secciones se ordenan por renta y se comparan el tercio inferior y el superior. El porcentaje de cada tercio es la suma de sus votos ÷ la suma de sus votos válidos.</p>
    <p><b>Interpretación:</b> describe cómo se distribuye el voto entre secciones de distinta renta. No indica que las personas con más (o menos) renta voten más a la candidatura (falacia ecológica) ni que la renta sea la causa.</p>`);
  return h + concl + graph + part + how + sources(R);
}

// ------------------------------------------------------------------ Voto y educación: % de voto de la candidatura frente a un indicador educativo
// Misma organización y criterios que Voto y renta (núcleo común en js/votorenta.js). Un indicador cada vez; nunca un índice combinado.
function votoeducacion(S, R) {
  const V = R.VE, ind = (V && V.ind) || S.dx.edInd || 'sup';
  const h = head(S, R, 'Voto y educación');
  const sel = `<section class="card"><label class="dx-ind">Indicador educativo <select id="veInd" aria-label="Indicador educativo">${Object.keys(EDU.IND).map(k => `<option value="${k}" ${k === ind ? 'selected' : ''}>${esc(EDU.IND[k].nombre)} (%)</option>`).join('')}</select></label>
    <p class="mut">Se analiza un indicador cada vez; los dos no se combinan en un índice.</p></section>`;
  if (!V) return h + sel + '<p class="mut">Sin datos educativos.</p>';
  const nd = V.fuera.N + V.fuera.S + V.fuera.X;
  const counts = V.year ? `<p class="mut">${esc(V.indNombre)}: porcentaje de la población de 15 y más años (INE, Censo Anual de Población, 1/1/${V.year}), la referencia que corresponde a ${esc(S.elLabel)}. Secciones analizadas: <b data-ve="n">${n0(V.n)}</b> con dato directo (C: ${n0(V.nC)}) o con cautela (P: ${n0(V.nP)}). Fuera del análisis por no tener dato educativo: ${n0(nd)} (sin correspondencia territorial ${n0(V.fuera.N)}, sin dato del INE ${n0(V.fuera.S + V.fuera.X)})${V.sinRes ? `; sin votos válidos: ${n0(V.sinRes)}` : ''}.</p>` : '';
  const ageW = ind === 'pri' ? `<p class="warn">⚠ ${esc(EDU.AVISO_EDAD)}</p>` : `<p class="mut">${esc(EDU.AVISO_EDAD)}</p>`;
  const concl = `<section class="card vr-concl"><h3>Conclusión</h3><p class="vr-main" data-ve="concl" data-cls="${V.na || V.cls}">${esc(V.long)}</p>${V.na ? '' : `<p>${esc(V.quant)}</p>`}
    ${V.na ? '' : `<p class="mut">Medida de correlación: r de Pearson (relación lineal entre secciones; signo positivo = el voto sube con el indicador, negativo = baja). Intensidad: ${esc(V.strength)} (r = ${f(V.r)}; como comprobación, Spearman ρ = ${V.sp.ok ? f(V.sp.rho) : '—'}).${V.sens === 'cambia' ? ' <b>Sin las secciones con cautela (P) la conclusión sería otra:</b> tómala con prudencia.' : V.sens === 'igual' ? ' Sin las secciones con cautela (P) la conclusión es la misma.' : ''}</p>`}
    ${counts}<p class="warn">⚠ ${esc(AVISO_ECOLOGICA_EDU)}</p>${V.year ? `<p class="mut">${esc(AVISO_POBLACION)}</p>${ageW}` : ''}</section>`;
  let graph = '';
  if (!V.na) {
    const pts = V.points.map(p => ({ id: p.id, x: p.x, y: p.y, w: p.st, cau: p.st === 'P' }));
    const D = { points: pts, reg: regression(pts.map(p => p.x), pts.map(p => p.y)), ax: { label: `${IND_TXT[ind].eje} (1/1/${V.year})`, unit: '%' }, ay: { label: `% de voto · ${R.name}`, unit: '%' }, clip: 'veclip' };
    graph = `<section class="card cx-chart" id="veChart"><h3>Cada punto es una sección</h3>${scatter(D, () => '#2b6cb0')}<div id="veTip" class="cxtip" hidden></div>
      <p class="mut">Línea discontinua: tendencia (regresión lineal). Puntos con borde naranja: dato educativo con cautela (P).</p>
      <p class="seg"><button data-dxmap="edu:${ind}">Ver el indicador educativo en el mapa</button><button data-dxmap="pct">Ver el % de voto en el mapa</button></p></section>`;
  }
  const how = help(S, 've', `<p><b>Variables:</b> porcentaje de voto de la candidatura sobre los votos válidos de cada sección (suma de mesas), igual que en Voto y renta, y el indicador educativo elegido: porcentaje de la población de 15 y más años con estudios superiores (categoría «Educación superior» del INE) o con estudios de primaria o inferiores (categoría «Educación primaria e inferior»). Solo entran las secciones con dato educativo directo (C) o con cautela (P); las secciones sin correspondencia territorial (N) o sin dato del INE (S) quedan fuera y nunca cuentan como cero.</p>
    <p><b>Disponibilidad:</b> solo hay datos educativos a 1 de enero de 2023, que se usan con las elecciones municipales y generales de 2023. Las demás convocatorias no tienen análisis: no se usan datos de otro año ni se estiman.</p>
    <p><b>Conclusión automática:</b> mismos criterios que Voto y renta. Se necesitan al menos ${VCRIT.minSecs} secciones. Se usa la r de Pearson entre secciones: por debajo de ${f(VCRIT.rNula, 1)} (en valor absoluto) no hay relación clara; por debajo de ${f(VCRIT.rMod, 1)} la relación es débil; desde ${f(VCRIT.rMod, 1)} es moderada y desde ${f(VCRIT.rFuerte, 1)}, fuerte («claramente»). Si la diferencia entre el tercio de secciones con menor valor del indicador y el de mayor valor es menor de ${f(VCRIT.minDif, 0)} punto, se indica que la diferencia es pequeña. Si la tendencia y los tercios no van en el mismo sentido, no se afirma ninguna relación.</p>
    <p><b>Tercios:</b> las secciones se ordenan por el indicador educativo y se comparan el tercio inferior y el superior. El porcentaje de cada tercio es la suma de sus votos ÷ la suma de sus votos válidos.</p>
    <p><b>Interpretación:</b> describe cómo se distribuye el voto entre secciones con distinto nivel educativo. No indica que las personas con más (o menos) estudios voten más a la candidatura (falacia ecológica) ni que el nivel educativo sea la causa: la educación está ligada a la edad, la renta y otras características de las secciones.</p>`);
  return h + sel + concl + graph + how + sources(R);
}

const VIEWS = { situacion, fortalezas, competitividad, evolucion, sintesis, votorenta, votoeducacion };
export function html(S, R) {
  if (!S.muni) return '<p class="mut">Busca un municipio en el buscador superior para ver su diagnóstico.</p>';
  if (S.muni.small || !S.muni.off) return `<h2>${esc(S.muni.n)}</h2><p class="warn">Municipio de menos de 250 habitantes: los datos no incluyen resultados por candidatura ni por sección, así que no se puede hacer el diagnóstico.</p>`;
  if (!R || R.na) return '<p class="warn">La candidatura seleccionada no figura en este municipio.</p>';
  return (S.muni.al ? '<p class="warn">⚠ <b>Advertencia de alineación territorial (2007).</b> La cartografía de este municipio no coincide con la de 2011. Los resultados por sección se pueden consultar, pero interprétalos con cautela.</p>' : '') + VIEWS[S.dx.sub](S, R);
}
// Barra secundaria: pestañas del Diagnóstico + selector de candidatura
export function nav(S, cands) {
  return `<div class="dx-tabs" role="tablist">${SUBS.map(([k, l]) => `<button data-dxsub="${k}" role="tab" aria-selected="${S.dx.sub === k}" class="${S.dx.sub === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${cands.length ? `<label class="dx-cand">Candidatura <select id="dxCand">${cands.map(r => `<option value="${r.cod}" ${r.cod === S.dx.cod ? 'selected' : ''}>${esc(r.siglas)} (${n0(r.votos)})</option>`).join('')}</select></label>` : ''}`;
}
