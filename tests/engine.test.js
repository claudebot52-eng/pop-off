// node tests/engine.test.js
require('../js/engine.js'); require('../js/pics.js'); for (const f of require('fs').readdirSync(__dirname + '/../data').filter(f => f.endsWith('.js')).sort()) require('../data/' + f);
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
// ---- four players and the optional rules
const big = { t: 'T', q: 'Big', a: Array.from({ length: 30 }, (_, i) => 'Answer number ' + 'abcdefghijklmnopqrstuvwxyzABCD'[i] + 'x'.repeat(i % 3)) }, bl = PO.compile(big);
const topics = ['A', 'B', 'C', 'D'].map(t => ({ t, q: 'Q' + t, a: ['one thing', 'two things', 'three stuff', 'fourth item'] }));
const mk = (n, o, prompts) => { const x = new PO.Game(['A', 'B', 'C', 'D'].slice(0, n), prompts || [big], Object.assign({ lives: 2, baseTime: 10, minTime: 4 }, o)); x.start(0); return x; };
// turn order with 4, and going out
let f = mk(4); ok(f.answer(0, bl[0].name) === 'ok' && f.turn === 1); f.answer(1, bl[1].name); f.answer(2, bl[2].name); ok(f.turn === 3); f.answer(3, bl[3].name); ok(f.turn === 0, 'wraps');
f.tick(99); ok(f.phase === 'roundEnd' && f.players[0].lives === 1); f.nextRound(); ok(f.turn === 0); f.tick(99); ok(f.players[0].lives === 0 && f.phase === 'roundEnd', 'out, game goes on'); f.nextRound(); ok(f.turn === 1, 'skips the player who is out');
f.answer(1, bl[0].name); f.answer(2, bl[1].name); f.answer(3, bl[2].name); ok(f.turn === 1, 'dead player never gets a turn');
for (const i of [1, 1, 2, 2]) { while (f.phase === 'turn' && f.turn !== i) f.answer(f.turn, f._left()[0].name); f.tick(99); if (f.phase === 'roundEnd') f.nextRound(); } ok(f.phase === 'over' && f.winner === 3, 'last one standing wins');
// steal
f = mk(2, { steal: true }); f.tick(99); ok(f.phase === 'steal' && f.steal.from === 0 && f.steal.by === 1 && f.players[0].lives === 2); ok(f.answer(0, bl[0].name) === 'no'); ok(f.answer(1, 'zzzz') === 'bad' && f.phase === 'steal');
ok(f.answer(1, bl[29].name) === 'ok' && f.players[1].score === 200 && f.feedback.steal && f.phase === 'roundEnd' && f.players[0].lives === 1 && f.reveal.loser === 0, 'steal doubles, life still lost');
f.nextRound(); f.tick(99); ok(f.phase === 'steal'); f.tick(2.9); ok(f.phase === 'steal'); f.tick(.2); ok(f.phase === 'over' && f.winner === 1 && f.players[1].score === 200, 'steal window closes');
// power-ups
f = mk(2, { power: true }); ok(!f.power(1, 'freeze'), 'only on your turn'); ok(f.power(0, 'freeze')); const tl = f.timeLeft; f.tick(5); ok(f.timeLeft === tl, 'frozen'); f.tick(2); f.tick(1); ok(f.timeLeft < tl); ok(!f.power(0, 'freeze'), 'once per game');
ok(f.power(0, 'peek') && f.peek.by === 0); f.tick(6); ok(f.peek === null); f.answer(0, bl[0].name); const two = mk(2, { power: true }, [big, topics[0]]); const q0 = two.q || two.prompt.q; ok(two.power(0, 'skip') && two.prompt.q !== q0 && two.turn === 0 && two.used.length === 0 && two.round === 1, 'skip swaps the prompt');
ok(!mk(2).power(0, 'freeze'), 'off unless switched on');
// streak
f = mk(2, { streak: true, lifeEvery: 99999 }); const rare = bl.filter(e => e.pts >= 75).map(e => e.name), common = bl.filter(e => e.pts < 75).map(e => e.name);
f.answer(0, rare[0]); f.answer(1, common[0]); f.answer(0, rare[1]); f.answer(1, common[1]); const b4 = f.players[0].score; f.answer(0, rare[2]); ok(f.feedback.bonus === 100 && f.players[0].score === b4 + PO.match(big, rare[2]).pts + 100 && f.players[0].streak === 0, 'third rare in a row pays 100'); ok(f.players[1].score < 150);
f.answer(1, common[2]); f.answer(0, rare[3]); f.answer(1, common[3]); f.answer(0, common[4]); ok(f.players[0].streak === 0, 'common answer breaks it');
// sudden death
f = mk(2, { sudden: true }); ok(!f.sudden && f.turnTime === 10); f.tick(99); f.nextRound(); ok(!f.sudden); f.answer(0, bl[0].name); f.tick(99); f.nextRound(); ok(f.sudden && f.turnTime === 5, 'both on last life: half time');
// loser picks topic
f = mk(2, { pick: true }, topics); f.tick(99); f.nextRound(); ok(f.phase === 'pick' && f.pick.by === 0 && f.pick.options.length === 3); ok(!f.choose(1, f.pick.options[0])); const want = f.pick.options[1]; ok(f.choose(0, want) && f.phase === 'turn' && f.prompt.t === want && f.turn === 0 && f.round === 2);
f.answer(0, 'one thing'); f.tick(99); f.nextRound(); ok(f.phase === 'pick' && f.pick.by === 1); f.tick(11); ok(f.phase === 'turn' && f.round === 3, 'picks for you after 10 seconds');
// picture rounds
f = mk(2, { pics: PO.PICS, picEvery: 1 }); ok(f.prompt.pic && f.target && /^[a-z]{2}$/.test(f.target.code)); const tg = f.target.name, wrong = PO.compile(f.prompt).find(e => e.name !== tg).name;
ok(f.answer(0, wrong) === 'bad', 'only the flag shown counts'); ok(!f.challenge(0, 'x y z')); ok(f.answer(0, tg) === 'ok' && f.turn === 1 && f.target.name !== tg); ok(f.snapshot().pr === 'pic0');
ok(PO.FLAGS.every(c => require('fs').existsSync(__dirname + '/../img/flags/' + c + '.png')), 'every flag has its image');
// save and load in every phase, join, drop
for (const o of [{ steal: true, pick: true, power: true, pics: PO.PICS, picEvery: 2 }]) for (let k = 0; k < 60; k++) {
  let gg = new PO.Game(['A', 'B', 'C'], PO.DATA, o); gg.start(k % 3); let steps = 0;
  while (gg.phase !== 'over' && steps++ < 3000) {
    if (steps % 7 === 0) { const s2 = JSON.parse(JSON.stringify(gg.save())), g3 = PO.Game.load(s2, PO.DATA, PO.PICS); ok(g3 && g3.phase === gg.phase && g3.prompt === gg.prompt && g3.turn === gg.turn && g3.players[1].score === gg.players[1].score, 'load'); gg = g3; }
    if (steps === 20 && gg.phase === 'roundEnd') ok(gg.join({ name: 'D', id: 'late' }) && gg.players.length === 4);
    if (gg.phase === 'roundEnd') gg.nextRound(); else if (gg.phase === 'pick') Math.random() < .5 ? gg.choose(gg.pick.by, gg.pick.options[0]) : gg.tick(11);
    else if (gg.phase === 'steal') Math.random() < .5 ? gg.answer(gg.steal.by, gg.target ? gg.target.name : gg._left()[0].name) : gg.tick(4);
    else { const l = gg.target ? [gg.target] : gg._left(); if (Math.random() < .1) gg.power(gg.turn, ['freeze', 'skip', 'peek'][steps % 3]); if (Math.random() < .75 && l.length) gg.answer(gg.turn, l[Math.floor(Math.random() * l.length)].name); else gg.tick(30); }
  }
  ok(gg.phase === 'over' && gg.alive().length === 1 && gg.players[gg.winner].lives > 0, 'three-player game ends with one left');
}
f = mk(3); f.drop(0); ok(f.turn === 1 && f.phase === 'turn' && f.players[0].lives === 0); f.drop(1); ok(f.phase === 'over' && f.winner === 2, 'drop ends the game when one is left');
f = mk(4, { steal: true }); f.tick(99); f.drop(1); ok(f.phase === 'roundEnd' && f.players[0].lives === 1, 'stealer leaves: pop still happens');
f = mk(3); ok(f.pass(0) && f.turn === 1 && f.players[0].lives === 2, 'away player skipped'); ok(!mk(2).pass(0), 'never with two');
console.log('engine tests passed:', n);
