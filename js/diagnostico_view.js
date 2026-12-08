// Apartado Diagnóstico: interfaz (HTML). No calcula: presenta lo que devuelve js/diagnostico.js.
// Subapartados registrados en SUBS: para añadir uno nuevo basta una entrada aquí y su función de presentación.
import { esc, n0, p2, secLabel } from './ui.js?v=13';
import { CATS, CRIT, strength } from './diagnostico.js?v=13';

export const SUBS = [['situacion', 'Situación electoral'], ['fortalezas', 'Fortalezas y debilidades'], ['competitividad', 'Competitividad electoral'], ['cruces', 'Cruces'], ['sintesis', 'Síntesis']];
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
      <li>Aspectos señalados: discrepancias de origen, pocas secciones, fortalezas con poco volumen, debilidades en secciones con mucho electorado, distancia corta con la candidatura inmediatamente anterior o posterior y asociación con la participación.</li></ul></section>${sources(R)}`;
}

const VIEWS = { situacion, fortalezas, competitividad, sintesis };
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
