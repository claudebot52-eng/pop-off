// Data check: node tests/lint.js
require('../js/engine.js'); for (const f of require('fs').readdirSync(__dirname + '/../data').filter(f => f.endsWith('.js')).sort()) require('../data/' + f);
const PO = globalThis.PO; let total = 0, bad = 0; const per = {};
for (const pr of PO.DATA) {
  const list = PO.compile(pr); total += list.length; per[pr.t] = (per[pr.t] || 0) + 1;
  if (list.length < pr.a.length) console.log(`dup x${pr.a.length - list.length}  [${pr.t}] ${pr.q}`);
  for (const e of list) { if (!e.keys.length) { bad++; console.log('no key', e.name); } const m = PO.match(pr, e.name); if (m !== e) { bad++; console.log(`self-match fails [${pr.q}] ${e.name} -> ${m && m.name}`); } }
  if (list.length < 12) console.log(`short (${list.length})  ${pr.q}`);
}
const qs = {}; for (const pr of PO.DATA) { const k = PO.norm(pr.q); if (qs[k]) { bad++; console.log('same prompt twice:', pr.q); } qs[k] = 1; if (!pr.t || !pr.q || !Array.isArray(pr.a)) { bad++; console.log('malformed', pr.q); } }
console.log(PO.DATA.length, 'prompts,', total, 'answers,', bad, 'problems'); console.log(per); process.exitCode = bad ? 1 : 0;
