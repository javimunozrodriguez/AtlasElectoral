/* Sustituto mínimo de Leaflet SOLO para capturas offline (dibuja el GeoJSON en SVG y reproduce la estructura DOM/clases de Leaflet). */
(function () {
  const NS = 'http://www.w3.org/2000/svg', el = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) p.appendChild(e); return e; };
  const L = window.L = { DomUtil: { create: (t, c, p) => el(t, c, p) } };
  L.tileLayer = () => ({ addTo() { return this; } });
  L.control = o => ({ options: o, addTo(map) { const d = this.onAdd(map); map._corner(o.position).appendChild(d); d.classList.add('leaflet-control'); return this; } });
  L.map = function (id) {
    const c = document.getElementById(id); c.classList.add('leaflet-container'); c.innerHTML = '';
    const pane = el('div', 'leaflet-pane', c), svg = document.createElementNS(NS, 'svg'); svg.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%'); pane.appendChild(svg);
    const cc = el('div', 'leaflet-control-container', c), corners = {}; for (const k of ['topleft', 'topright', 'bottomleft', 'bottomright']) corners[k] = el('div', 'leaflet-' + k.slice(0, k.length - (k.endsWith('left') ? 4 : 5)) + ' leaflet-' + (k.endsWith('left') ? 'left' : 'right'), cc);
    const zoom = el('div', 'leaflet-control-zoom leaflet-bar leaflet-control', corners.topleft); el('a', '', zoom).textContent = '+'; el('a', '', zoom).textContent = '−';
    const at = el('div', 'leaflet-control-attribution leaflet-control', corners.bottomright); at.innerHTML = '<a href="#">Leaflet</a> | © <a href="#">OpenStreetMap</a>';
    const map = { _c: c, _svg: svg, _layers: [], _vb: null, _corner: k => corners[k], setView() { return map; }, removeLayer(l) { l._paths.forEach(p => p.remove()); map._layers = map._layers.filter(x => x !== l); },
      fitBounds(b) { const r = c.getBoundingClientRect(), w = b.w, h = b.h, pad = .06 * Math.max(w, h), asp = (r.width || 800) / (r.height || 600); let W = w + 2 * pad, H = h + 2 * pad; if (W / H < asp) W = H * asp; else H = W / asp; map._vb = [b.x + w / 2 - W / 2, b.y + h / 2 - H / 2, W, H]; svg.setAttribute('viewBox', map._vb.join(' ')); },
      invalidateSize() { if (map._b) map.fitBounds(map._b); } };
    return map;
  };
  L.geoJSON = function (fc, opts) {
    const feats = fc.features, all = []; let b = { mnx: 1e9, mxx: -1e9, mny: 1e9, mxy: -1e9 };
    for (const f of feats) for (const poly of f.geometry.coordinates) for (const [x, y] of poly[0]) { b.mnx = Math.min(b.mnx, x); b.mxx = Math.max(b.mxx, x); b.mny = Math.min(b.mny, y); b.mxy = Math.max(b.mxy, y); }
    const lat0 = (b.mny + b.mxy) / 2, k = Math.cos(lat0 * Math.PI / 180) * 100000, P = (x, y) => [(x - b.mnx) * k, (b.mxy - y) * 100000];
    const bounds = { x: 0, y: 0, w: (b.mxx - b.mnx) * k, h: (b.mxy - b.mny) * 100000 };
    const layer = { _paths: [], addTo(map) { this._map = map; map._layers.push(this); if (feats.length) map._b = bounds;
      const svg = map._svg; svg.innerHTML = ''; const c = map._c;
      feats.forEach(f => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', f.geometry.coordinates.map(poly => poly.map(r => 'M' + r.map(([x, y]) => P(x, y).map(v => v.toFixed(1)).join(',')).join('L') + 'Z').join('')).join('')); p.setAttribute('fill-rule', 'evenodd'); svg.appendChild(p); this._paths.push(p);
        const l = { f, feature: f, _tip: null, _pop: null, setStyle(s) { setSt(p, s); }, bindTooltip(fn) { l._tip = fn; }, bindPopup(fn) { l._pop = fn; }, on() {}, getBounds() { const q = p.getBBox(); return { x: q.x, y: q.y, w: q.width, h: q.height }; }, openPopup() { const r = p.getBoundingClientRect(); p.dispatchEvent(new MouseEvent('click', { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true })); } }; all.push(l); opts.onEachFeature(f, l); setSt(p, opts.style(f));
        const tip = () => c.querySelector('.leaflet-tooltip'); p.addEventListener('mouseover', e => { let t = tip() || el('div', 'leaflet-tooltip', c); t.textContent = l._tip ? l._tip() : ''; });
        p.addEventListener('mousemove', e => { const t = tip(), r = c.getBoundingClientRect(); if (t) { t.style.left = (e.clientX - r.left + 12) + 'px'; t.style.top = (e.clientY - r.top + 12) + 'px'; } });
        p.addEventListener('mouseout', () => { const t = tip(); if (t) t.remove(); });
        p.addEventListener('click', e => { c.querySelectorAll('.leaflet-popup').forEach(x => x.remove()); const r = c.getBoundingClientRect(), pp = el('div', 'leaflet-popup', c); pp.style.left = Math.min(e.clientX - r.left - 150, r.width - 340) + 'px'; pp.style.top = Math.max(10, e.clientY - r.top - 250) + 'px';
          const w = el('div', 'leaflet-popup-content-wrapper', pp), ct = el('div', 'leaflet-popup-content', w); ct.innerHTML = l._pop ? l._pop() : ''; const x = el('a', 'leaflet-popup-close-button', pp); x.textContent = '×'; x.onclick = () => pp.remove(); el('div', 'leaflet-popup-tip-container', pp).appendChild(el('div', 'leaflet-popup-tip')); }); });
      if (feats.length) map.fitBounds(bounds); return this; },  // sin polígonos (municipio sin cartografía) no se encuadra, como hace map.js
      getBounds() { return bounds; }, eachLayer(fn) { all.forEach(fn); }, resetStyle(l) { l.setStyle(opts.style(l.f)); }, setStyle(fn) { all.forEach(l => l.setStyle(fn(l.f))); } };
    function setSt(p, s) { p.setAttribute('fill', s.fillColor || '#ccc'); p.setAttribute('fill-opacity', s.fillOpacity ?? .8); p.setAttribute('stroke', s.color || '#555'); p.setAttribute('stroke-width', (s.weight ?? 1) * 0.9 + ''); if (s.dashArray) p.setAttribute('stroke-dasharray', '3'); else p.removeAttribute('stroke-dasharray'); p.style.vectorEffect = 'non-scaling-stroke'; }
    return layer;
  };
})();
