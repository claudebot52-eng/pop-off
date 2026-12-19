// Data check: node tests/lint.js
for (const f of ['../js/engine.js', '../data/a_cars_games.js', '../data/b_gulf_world.js', '../data/c_screen_people.js']) require(f);
const PO = globalThis.PO; let total = 0, bad = 0; const per = {};
for (const pr of PO.DATA) {
  const list = PO.compile(pr); total += list.length; per[pr.t] = (per[pr.t] || 0) + 1;
  if (list.length < pr.a.length) console.log(`dup x${pr.a.length - list.length}  [${pr.t}] ${pr.q}`);
  for (const e of list) { if (!e.keys.length) { bad++; console.log('no key', e.name); } const m = PO.match(pr, e.name); if (m !== e) { bad++; console.log(`self-match fails [${pr.q}] ${e.name} -> ${m && m.name}`); } }
  if (list.length < 12) console.log(`short (${list.length})  ${pr.q}`);
}
console.log(PO.DATA.length, 'prompts,', total, 'answers,', bad, 'problems'); console.log(per);
