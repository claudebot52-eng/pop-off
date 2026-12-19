// node tests/engine.test.js
require('../js/engine.js'); for (const f of require('fs').readdirSync(__dirname + '/../data').filter(f => f.endsWith('.js')).sort()) require('../data/' + f);
const PO = globalThis.PO, assert = require('assert'); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const pr = { t: 'T', q: 'Q', p: 1, a: ['Lionel Messi|Messi', 'Cristiano Ronaldo|CR7', 'Ronaldo Nazario|R9', 'Kylian Mbappe', 'The Rock|Dwayne Johnson', 'A$AP Rocky|ASAP Rocky'] };
ok(PO.match(pr, 'messi').name === 'Lionel Messi'); ok(PO.match(pr, '  LIONEL  MESSI ').name === 'Lionel Messi'); ok(PO.match(pr, 'mbappé').name === 'Kylian Mbappe'); ok(PO.match(pr, 'mbape').name === 'Kylian Mbappe', 'typo');
ok(PO.match(pr, 'ronaldo') === null || PO.match(pr, 'ronaldo').name === 'Cristiano Ronaldo', 'ambiguous surname is not given to the wrong one'); ok(PO.match(pr, 'rock').name === 'The Rock'); ok(PO.match(pr, 'asap rocky').name === 'A$AP Rocky'); ok(PO.match(pr, 'zidane') === null); ok(PO.match(pr, '') === null);
const cars = PO.DATA.find(p => p.q === 'German car brands'); ok(PO.match(cars, 'mercedes').name === 'Mercedes-Benz'); ok(PO.match(cars, 'bmw').name === 'BMW'); ok(PO.match(cars, 'bmx') === null, 'short words need exact'); ok(PO.match(cars, 'volkswagon').name === 'Volkswagen');
// rules
let seq = 0; const g = new PO.Game(['A', 'B'], [pr], { lives: 2, baseTime: 10, minTime: 4, rng: () => (seq = (seq * 9301 + 49297) % 233280) / 233280 }); g.start(0);
ok(g.phase === 'turn' && g.turn === 0); ok(g.answer(1, 'messi') === 'no', 'not your turn'); ok(g.answer(0, 'messi') === 'ok'); ok(g.turn === 1 && g.players[0].score === 25);
ok(g.answer(1, 'Messi') === 'used'); ok(g.turn === 1); ok(g.answer(1, 'pele') === 'bad'); ok(g.challenge(1, 'pele')); ok(g.phase === 'challenge'); const t0 = g.timeLeft; g.tick(5); ok(g.timeLeft === t0, 'clock stops in a challenge');
ok(!g.resolve(1, true), 'cannot judge yourself'); ok(g.resolve(0, true)); ok(g.phase === 'turn' && g.turn === 0 && g.players[1].score === 50); ok(g.answer(0, 'Pele') === 'used', 'accepted custom answer cannot be reused');
ok(g.turnTime === 9, 'clock shrinks'); g.tick(20); ok(g.phase === 'roundEnd' && g.players[0].lives === 1 && g.reveal.loser === 0); g.nextRound(); ok(g.phase === 'turn' && g.turn === 0 && g.used.length === 0);
g.tick(99); ok(g.phase === 'over' && g.winner === 1);
// extra life at 600
const g2 = new PO.Game(['A', 'B'], [PO.DATA.find(p => p.q.startsWith('Pokemon'))], { lives: 2 }); g2.start(0); const list = PO.compile(g2.prompt); let i = list.length - 1;
while (g2.players[0].lives === 2 && i > 0) { g2.answer(g2.turn, list[i--].name); } ok(g2.players[0].lives === 3 || g2.players[1].lives === 3, 'extra life'); ok(g2.players.some(p => p.score >= 600));
// full random playthroughs never get stuck
for (let k = 0; k < 300; k++) { const gg = new PO.Game(['A', 'B'], PO.DATA, {}); gg.start(k % 2); let steps = 0; while (gg.phase !== 'over' && steps++ < 5000) { if (gg.phase === 'roundEnd') gg.nextRound(); else { const l = PO.compile(gg.prompt).filter(e => !gg.used.some(u => u.name === e.name)); if (Math.random() < .8 && l.length) gg.answer(gg.turn, l[Math.floor(Math.random() * l.length)].name); else gg.tick(30); } } ok(gg.phase === 'over', 'game ends'); JSON.stringify(gg.snapshot()); }
// spelling slips
ok(PO.match(cars, 'mercedez bens').name === 'Mercedes-Benz', 'two letters off'); ok(PO.match(cars, 'porshce').name === 'Porsche', 'swapped letters'); ok(PO.match(cars, 'volkzwagon').name === 'Volkswagen');
const nums = { t: 'T', q: 'N', a: ['GTA 4|GTA IV', 'GTA 5|GTA V', 'Toy Story 2', 'Toy Story 3', 'Iran', 'Iraq', '*Zanzibar Land'] };
ok(PO.match(nums, 'gta 6') === null, 'numbers exact'); ok(PO.match(nums, 'toy stori 3').name === 'Toy Story 3'); ok(PO.match(nums, 'irqa').name === 'Iraq'); ok(PO.match(nums, 'irak') === null, 'tie gives nothing'); ok(PO.match(nums, 'ira') === null);
const deep = PO.compile(nums).find(e => e.name === 'Zanzibar Land'); ok(deep.deep && deep.pts === 150, 'deep cut'); ok(PO.compile(nums)[5].pts === 100, 'normal scale ignores deep cuts');
console.log('engine tests passed:', n);
