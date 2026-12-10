// Pruebas del rediseño visual: paleta centralizada, contraste WCAG, triángulo invertido y estructura intacta.
import fs from 'node:fs'; import assert from 'node:assert/strict';
const css = fs.readFileSync('css/app.css', 'utf8'), idx = fs.readFileSync('index.html', 'utf8');
const root = css.match(/:root\{([\s\S]*?)\n\}/)[1], v = {}; for (const m of root.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) v[m[1]] = m[2];
for (const k of ['red', 'red-dark', 'red-tint', 'page', 'card', 'bg', 'ink', 'ink-2', 'mut', 'line', 'warn', 'warnbg']) assert.ok(v[k], 'variable --' + k);
assert.ok(/--radius:/.test(root) && /--shadow:/.test(root) && /--font:/.test(root), 'radios, sombras y tipografía centralizados');
assert.equal(v.page.toLowerCase(), '#ffffff', 'el blanco es el fondo principal'); assert.ok(/color-scheme:\s*light/.test(root) && !/prefers-color-scheme:\s*dark/.test(css), 'tema claro único (identidad blanca)');
// contraste WCAG 2.1 (AA = 4,5 para texto normal)
const lin = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }, lum = h => { const n = parseInt(h.slice(1), 16); return .2126 * lin(n >> 16) + .7152 * lin((n >> 8) & 255) + .0722 * lin(n & 255); };
const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const pairs = [['ink', 'page'], ['ink-2', 'page'], ['mut', 'page'], ['mut', 'bg'], ['ink', 'bg'], ['red', 'page'], ['page', 'red'], ['page', 'red-dark'], ['red', 'red-tint'], ['red', 'bg'], ['ink', 'red-tint'], ['warn', 'warnbg']];
for (const [f, b] of pairs) { const r = cr(v[f], v[b]); assert.ok(r >= 4.5, `contraste ${f} sobre ${b}: ${r.toFixed(2)} < 4,5`); }
console.log('OK contraste AA:', pairs.map(([f, b]) => `${f}/${b} ${cr(v[f], v[b]).toFixed(1)}`).join(' · '));
// el rojo es un acento: aparece como variable, no como fondo extenso (no se usa para body/header/aside/main/#cx/#dh)
assert.ok(!/(^|\n)\s*(body|header|aside|main|#cx|#dh|\.card)\s*\{[^}]*background(-color)?:\s*(var\(--red\)|#d6001c)/.test(css), 'sin fondos rojos extensos');
assert.ok(!/(linear|radial|conic)-gradient/.test(css), 'sin degradados');
// triángulo: base arriba, vértice abajo; geométrico y sin deformar un logotipo oficial
const pts = idx.match(/<svg class="tri"[^>]*>\s*<polygon points="([^"]+)"/)[1].split(' ').map(p => p.split(',').map(Number)); assert.equal(pts.length, 3);
assert.ok(pts[0][1] === pts[1][1] && pts[2][1] > pts[0][1] && pts[0][0] < pts[2][0] && pts[2][0] < pts[1][0], 'triángulo invertido (▽): base superior y vértice hacia abajo'); assert.ok(/\.brand \.tri polygon\{fill:var\(--red\)\}/.test(css));
assert.ok(/icon" href="data:image\/svg\+xml;utf8,<svg[^>]*><polygon points='1,1 25,1 13,23'/.test(idx), 'favicon con el mismo triángulo invertido');
assert.ok(idx.includes('<span>Análisis electoral municipal</span>') && idx.includes('<strong>Atlas electoral</strong>'), 'nombre y subtítulo en la cabecera');
// estructura de navegación intacta
const labels = h => [...h.matchAll(/>([^<]+)<\/button>/g)].map(m => m[1]);
assert.deepEqual(labels(idx.match(/<nav class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)[1]), ['Mapa', 'Concejales', 'Diagnóstico', 'Histórico', 'Socioeconómica']); assert.ok(idx.indexOf('id="toolbar"') > idx.indexOf('</main>'), 'menú inferior fuera del <main>');
assert.ok(/<section id="dh" hidden>/.test(idx) && /<section id="cx" hidden>/.test(idx) && /id="tabs"/.test(idx) && /id="toolnav"/.test(idx));
console.log('OK diseño: paleta centralizada, tema blanco, triángulo invertido, sin degradados ni fondos rojos extensos, navegación intacta');
