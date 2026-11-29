// Vuelca indicadores territoriales (js/territorio.js) para contrastarlos con NumPy (tests/verify_territorio.py)
import fs from 'node:fs'; import { profile } from '../js/territorio.js';
const out = {}; for (const mun of process.argv.slice(2)) { const r = JSON.parse(fs.readFileSync(`data/municipales-2023/res/${mun.slice(0, 2)}.json`)), m = r.muni[mun], top = Object.entries(m.off).sort((a, b) => b[1][0] - a[1][0]).slice(0, 3).map(e => e[0]); out[mun] = { cands: top };
  for (const c of top) { const P = profile(m.s, [c]); out[mun][c] = { n: P.n, V: P.V, BV: P.BV, hhi: P.hhi, hhiRef: P.hhiRef, top5: P.top5 && P.top5.share, counts: P.counts, withVotes: P.withVotes, above: P.aboveMean }; } }
console.log(JSON.stringify(out));
