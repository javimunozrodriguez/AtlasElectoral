// Panel de Fortaleza (menú inferior): indicadores, concentración territorial y comparación. Solo presenta datos de js/territorio.js.
import { esc, n0, p2, secLabel } from './ui.js?v=11';
const f = (v, d = 2) => v == null ? '—' : v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }), pc = v => v == null ? '—' : f(v, 2) + ' %';
const kv = rows => `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const SUBS = [['indicadores', 'Indicadores'], ['concentracion', 'Concentración'], ['comparacion', 'Comparación']];

function indicadores(F) {
  const P = F.P, c = P.counts, n = P.n;
  return `<div class="tcols"><div class="tcol"><p class="mut">Candidatura: <b>${esc(F.label)}</b>${F.useAgg ? ' (suma marcada)' : ''} · cámbiala en el selector superior.</p>
    <label class="chk"><input type="checkbox" id="useAgg" ${F.useAgg ? 'checked' : ''}> Aplicar a la suma marcada</label>
    <p class="seg"><button data-viewmode="fortaleza">Ver el índice en el mapa</button><button data-viewmode="pct">Ver el % de voto</button></p>
    ${P.V === 0 ? '<p class="warn">La candidatura no obtiene votos en el municipio: clasificación no aplicable.</p>' : ''}
    ${F.official != null && F.official !== P.V ? `<p class="warn">⚠ Discrepancia en los datos de origen: la suma de las secciones da ${n0(P.V)} votos y el total oficial del municipio ${n0(F.official)}. Estos indicadores usan los votos por sección.</p>` : ''}
    ${kv([['Votos totales', n0(P.V)], ['Porcentaje de voto municipal (media)', pc(P.pctMuni)], ['Secciones con datos válidos', `${n0(n)}${P.excluidas ? ` (${P.excluidas} sin votos válidos, excluidas)` : ''}`],
      ['Secciones en las que obtiene votos', n0(P.withVotes)], ['Secciones por encima de su media municipal', n0(P.aboveMean)], ['Secciones con fortaleza superior al 150 %', n0(c.fuerte)], ['Secciones con fortaleza inferior al 50 %', n0(c.debil)],
      ['Voto procedente de sus 5 secciones con más votos', P.top5 ? pc(P.top5.share) : `no calculable (hay ${n} sección(es); se necesitan al menos 5 y votos)`]])}</div>
    <div class="tcol"><table><tr><th>Categoría</th><th class="r">Umbral (índice)</th><th class="r">Secciones</th></tr>
    <tr><td><i class="sw" style="background:#0b4f9c"></i>Fuerte</td><td class="r">&gt; 1,5</td><td class="r">${c.fuerte}</td></tr>
    <tr><td><i class="sw" style="background:#7fb2de"></i>Medio</td><td class="r">0,5 – 1,5</td><td class="r">${c.medio}</td></tr>
    <tr><td><i class="sw" style="background:#dbe9f6;border:1px solid #bbb"></i>Débil</td><td class="r">&lt; 0,5</td><td class="r">${c.debil}</td></tr>
    <tr><td><i class="sw" style="background:#d9d9d9"></i>Sin clasificar / n.a.</td><td></td><td class="r">${P.excluidas + c.na}</td></tr></table>
    <p class="mut">Índice = % del partido en la sección ÷ % del partido en el municipio (ambos sobre votos válidos). La media municipal es votos totales ÷ votos válidos, no la media de porcentajes de las secciones. ${n} secciones con resultados.</p></div></div>`;
}
function concentracion(F) {
  const P = F.P; if (P.V === 0) return '<p class="warn">La candidatura no obtiene votos en el municipio: no hay distribución territorial que analizar.</p>';
  const rows = F.all ? P.sorted : P.sorted.slice(0, 15); let acc = 0; const cum = {}; for (const r of P.sorted) { acc += r.v; cum[r.id] = acc / P.V * 100; }
  return `<div class="tcols"><div class="tcol"><p class="mut">Candidatura: <b>${esc(F.label)}</b> · ¿Cómo se reparte su voto por el municipio?</p>
    ${kv([['Índice de concentración territorial (HHI)', `<b>${f(P.hhi, 4)}</b>`], ['Referencia: HHI de todos los votos válidos', f(P.hhiRef, 4)], ['HHI relativo (HHI ÷ referencia)', f(P.hhiRel, 2)], ['Mínimo teórico (reparto igual, 1/n)', f(P.hhiMin, 4)], ['Nº equivalente de secciones (1/HHI)', f(P.nEff, 1)],
      ['Voto de sus 5 secciones con más votos', P.top5 ? pc(P.top5.share) : 'no calculable (menos de 5 secciones)']])}
    <p class="seg"><button data-viewmode="peso">Ver el peso de cada sección en el mapa</button></p>
    <p class="mut">HHI = suma de los cuadrados de la proporción del voto de la candidatura que aporta cada sección. Más alto = más concentración territorial; más bajo = voto más repartido. Como las secciones no son iguales, compáralo con la referencia: un HHI relativo cercano a 1 indica que su voto se reparte como el conjunto del electorado. No mide la concentración del voto entre candidaturas.</p></div>
    <div class="tcol"><table><tr><th>Sección</th><th class="r">Votos</th><th class="r">Peso (%)</th><th class="r">Acum. (%)</th><th class="r">% voto</th></tr>
    ${rows.map(r => `<tr><td>${secLabel(r.id)}</td><td class="r">${n0(r.v)}</td><td class="r">${f(r.peso, 2)}</td><td class="r">${f(cum[r.id], 1)}</td><td class="r">${f(r.pct, 1)}</td></tr>`).join('')}</table>
    <p class="mut">Peso = votos de la sección ÷ votos de la candidatura en el municipio (suma 100 %). ${F.all ? '' : `Se muestran las 15 mayores. `}<button class="link" data-fall>${F.all ? 'Mostrar solo las 15 mayores' : `Mostrar las ${n0(P.n)} secciones`}</button></p></div></div>`;
}
function comparacion(F) {
  const C = F.cmp.data, nm = F.cmp.names, opt = v => F.cmp.options.map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const head = `<div class="cmpsel"><label>A <select data-cmp="a">${opt(F.cmp.a)}</select></label><label>B <select data-cmp="b">${opt(F.cmp.b)}</select></label>
    <label>Mapa <select data-cmp="map"><option value="fuerte" ${F.cmp.map === 'fuerte' ? 'selected' : ''}>Presencia elevada (índice &gt; 1,5)</option><option value="mayor" ${F.cmp.map === 'mayor' ? 'selected' : ''}>Quién tiene mayor índice</option></select></label>
    <button data-viewmode="comp">Ver la comparación en el mapa</button></div>`;
  if (C.na) return head + `<p class="warn">Comparación no aplicable: ${C.A.V === 0 ? esc(nm.A) : ''}${C.A.V === 0 && C.B.V === 0 ? ' y ' : ''}${C.B.V === 0 ? esc(nm.B) : ''} no obtiene(n) votos en el municipio.</p>`;
  const A = C.A, B = C.B, list = (title, rs, cols) => `<div class="tcol"><h3>${title} <span class="mut">(${rs.length})</span></h3>${rs.length ? `<table>${rs.slice(0, 5).map(r => `<tr><td>${secLabel(r.id)}</td><td class="r">${cols(r)}</td></tr>`).join('')}</table>` : '<p class="mut">Ninguna.</p>'}</div>`;
  const ix = r => `${esc(nm.A)} ${f(r.idxA, 2)} · ${esc(nm.B)} ${f(r.idxB, 2)}`;
  return head + `<div class="tcols"><div class="tcol"><table><tr><th>Indicador</th><th class="r">${esc(nm.A)}</th><th class="r">${esc(nm.B)}</th></tr>
    <tr><td>Votos</td><td class="r">${n0(A.V)}</td><td class="r">${n0(B.V)}</td></tr><tr><td>% de voto municipal</td><td class="r">${pc(A.pctMuni)}</td><td class="r">${pc(B.pctMuni)}</td></tr>
    <tr><td>Secciones con votos</td><td class="r">${n0(A.withVotes)}</td><td class="r">${n0(B.withVotes)}</td></tr><tr><td>Secciones con fortaleza &gt; 150 %</td><td class="r">${A.counts.fuerte}</td><td class="r">${B.counts.fuerte}</td></tr>
    <tr><td>Secciones por encima de su media</td><td class="r">${A.aboveMean}</td><td class="r">${B.aboveMean}</td></tr><tr><td>Voto de sus 5 mayores secciones</td><td class="r">${pc(A.top5 && A.top5.share)}</td><td class="r">${pc(B.top5 && B.top5.share)}</td></tr>
    <tr><td>Concentración (HHI)</td><td class="r">${f(A.hhi, 4)}</td><td class="r">${f(B.hhi, 4)}</td></tr></table>
    <p class="mut">Presencia elevada = fortaleza superior al 150 % de su media municipal. Secciones comparadas: ${n0(C.n)}.</p>
    ${kv([['Ambas con presencia elevada', n0(C.both.length)], ['Solo ' + esc(nm.A) + ' con presencia elevada', n0(C.onlyA.length)], ['Solo ' + esc(nm.B) + ' con presencia elevada', n0(C.onlyB.length)], ['Ninguna de las dos', n0(C.neither)], ['Ambas por encima de su media', n0(C.bothAbove)], ['Mayor índice de ' + esc(nm.A), n0(C.aHigher.length)], ['Mayor índice de ' + esc(nm.B), n0(C.bHigher.length)]])}</div>
    <div class="tcol">${list('Ambas con presencia elevada', C.both, ix)}${list('Destaca solo ' + esc(nm.A), C.onlyA, r => `índice ${f(r.idxA, 2)}`)}${list('Destaca solo ' + esc(nm.B), C.onlyB, r => `índice ${f(r.idxB, 2)}`)}</div>
    <div class="tcol">${list(esc(nm.A) + ' más fuerte que ' + esc(nm.B), C.aHigher, r => `+${f(r.diff, 2)} · ${ix(r)}`)}${list(esc(nm.B) + ' más fuerte que ' + esc(nm.A), C.bHigher, r => `+${f(-r.diff, 2)} · ${ix(r)}`)}</div></div>`;
}
export function html(S, F) {
  const sub = S.fsub || 'indicadores';
  return `<p class="seg fsub">${SUBS.map(([k, l]) => `<button data-fsub="${k}" class="${k === sub ? 'on' : ''}">${l}</button>`).join('')}</p>` + { indicadores, concentracion, comparacion }[sub](F);
}
