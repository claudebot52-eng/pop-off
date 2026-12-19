// POP OFF - game rules. No DOM: runs in the browser and in Node (tests).
(function (root) {
  const PO = root.PO = root.PO || {};
  PO.DATA = PO.DATA || [];

  // ---- text matching
  PO.norm = function (s) {
    const base = String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9 ]/g, ' ');
    const out = base.replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
    return out || base.replace(/\s+/g, ' ').trim();
  };
  PO.DEEP = 150;
  PO.lev = function (a, b) {                     // edit distance; two swapped neighbours count as one slip
    if (a === b) return 0; const m = a.length, n = b.length; if (Math.abs(m - n) > 3) return 9;
    let pp = null, prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
      }
      pp = prev; prev = cur;
    }
    return prev[n];
  };

  // A prompt is { t: topic, q: question, p: 1 if answers are people (surname alone accepted), a: ['Name|alias|alias', ...] common first, rare last }
  PO.compile = function (pr) {
    if (pr._c) return pr._c;
    // An answer that starts with * is a deep cut: something most people would never think of. It always scores 150.
    const seenKey = new Set(), raws = pr.a.filter(raw => { const k = PO.norm(raw.replace(/^\*/, '').split('|')[0]); if (seenKey.has(k)) return false; seenKey.add(k); return true; });
    const n = raws.filter(r => r[0] !== '*').length; let i = 0;
    const list = raws.map((raw) => {
      const deep = raw[0] === '*', parts = raw.replace(/^\*/, '').split('|').map(x => x.trim()), keys = [...new Set(parts.map(PO.norm))].filter(k => k);
      return deep ? { name: parts[0], keys, pts: PO.DEEP, deep: true } : { name: parts[0], keys, pts: 25 + Math.round(75 * (n > 1 ? i++ / (n - 1) : 0) / 5) * 5 };
    });
    const owner = {}; for (const e of list) e.keys = e.keys.filter((k, i) => { if (owner[k] && owner[k] !== e) return false; owner[k] = e; return true; });
    for (let i = list.length - 1; i >= 0; i--) if (!list[i].keys.length) list.splice(i, 1);
    if (pr.p) {                                   // surname alone counts when only one person in the list has it
      const count = {}; for (const e of list) { const w = e.keys[0].split(' '); if (w.length > 1) { const l = w[w.length - 1]; count[l] = (count[l] || 0) + 1; } }
      for (const e of list) { const w = e.keys[0].split(' '), l = w[w.length - 1]; if (w.length > 1 && l.length >= 4 && count[l] === 1 && !list.some(o => o !== e && o.keys.includes(l))) e.keys.push(l); }
    }
    return (pr._c = list);
  };
  // -> { entry } or null. Exact first, then small typos (1 slip for 5+ letters, 2 for 9+) if only one answer is that close.
  PO.match = function (pr, text) {
    const list = PO.compile(pr), k = PO.norm(text); if (!k) return null;
    for (const e of list) if (e.keys.includes(k)) return e;
    const squash = k.replace(/ /g, ''); for (const e of list) if (e.keys.some(x => x.replace(/ /g, '') === squash)) return e;
    // Spelling slips: 1 letter off for short words, 2 from six letters, 3 from thirteen. Numbers must be exact (GTA 4 is not GTA 5).
    const tolOf = (len) => len >= 13 ? 3 : len >= 6 ? 2 : len >= 4 ? 1 : 0, digits = (x) => x.replace(/[^0-9]/g, ''), kd = digits(k);
    let best = null, bd = 9, tie = false;
    for (const e of list) for (const x of e.keys) {
      if (digits(x) !== kd) continue; const d = PO.lev(k, x); if (d > tolOf(Math.min(k.length, x.length))) continue;
      if (d < bd) { bd = d; best = e; tie = false; } else if (d === bd && e !== best) tie = true;
    }
    return best && !tie ? best : null;
  };

  // ---- the game. Two to four players. One device (the host) owns it; the rest get copies.
  // Optional rules (all off unless asked for): steal, power (power-ups), streak, sudden (sudden death), pick (loser picks topic), pics (picture rounds).
  const DEF = { lives: 2, lifeEvery: 600, maxLives: 5, baseTime: 15, minTime: 6, step: .5, steal: false, power: false, streak: false, sudden: false, pick: false,
    picEvery: 4, stealTime: 3, pickTime: 10, freezeTime: 6, peekTime: 5, streakNeed: 3, streakBonus: 100, rareFrom: 75 };
  const KEEP = ['gid', 'round', 'turn', 'phase', 'used', 'count', 'feedback', 'pending', 'reveal', 'winner', 'typing', 'v', 'frozen', 'peek', 'steal', 'pick', 'target', 'sudden', 'timeLeft', 'turnTime'];
  class Game {
    constructor(players, prompts, opts) {
      const o = Object.assign({}, DEF, opts || {}); this.rng = o.rng || Math.random; this.pics = o.pics || []; delete o.rng; delete o.pics; this.o = o;
      this.players = players.map((p, i) => this._player(typeof p === 'string' ? { name: p, id: 'p' + i } : p));
      this.pool = prompts.slice(); this.queue = []; this.played = []; this.round = 0; this.turn = 0; this.phase = 'idle'; this.used = []; this.count = 0;
      this.feedback = null; this.pending = null; this.reveal = null; this.winner = null; this.typing = this.players.map(() => ''); this.v = 0;
      this.frozen = 0; this.peek = null; this.steal = null; this.pick = null; this.target = null; this.sudden = false; this.gid = Math.floor(this.rng() * 1e9).toString(36);
    }
    _player(p) { return { name: p.name, id: p.id, av: p.av || 0, taunt: p.taunt || '', lives: this.o.lives, score: 0, nextLife: this.o.lifeEvery, answers: 0, best: null, streak: 0, pw: { freeze: 1, skip: 1, peek: 1 } }; }
    _ref(p) { const i = PO.DATA.indexOf(p); return i >= 0 ? i : 'x' + this.pool.indexOf(p); }
    _sh(a) { const r = this.rng; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    _next() {
      if (!this.queue.length) {                    // reshuffle what has not been played yet, spreading topics out
        let fresh = this.pool.filter(p => !this.played.includes(this._ref(p))); if (!fresh.length) { this.played = []; fresh = this.pool.slice(); }
        const byT = {}; for (const p of fresh) (byT[p.t] = byT[p.t] || []).push(p);
        const lists = this._sh(Object.values(byT).map(l => this._sh(l.slice()))); let more = true;
        while (more) { more = false; for (const l of lists) if (l.length) { this.queue.push(l.pop()); more = true; } }
      }
      const p = this.queue.shift(); this.played.push(this._ref(p)); return p;
    }
    alive() { return this.players.filter(p => p.lives > 0); }
    _after(i) { const n = this.players.length; for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (this.players[j].lives > 0) return j; } return i; }
    _left() { return PO.compile(this.prompt).filter(e => !this.used.some(u => u.name === e.name)); }
    start(first) { this.turn = first || 0; this._newRound(); }
    _newRound(prompt) {
      this.round++; this.prompt = prompt || (this.pics.length && this.round % this.o.picEvery === 0 ? this.pics[Math.floor(this.rng() * this.pics.length)] : this._next());
      PO.compile(this.prompt); this.used = []; this.count = 0; this.reveal = null; this.pending = null; this.feedback = null; this.steal = null; this.pick = null;
      if (this.players[this.turn].lives <= 0) this.turn = this._after(this.turn);
      this.phase = 'turn'; this._turnStart();
    }
    // A picture round shows one thing at a time; only that answer counts.
    _turnStart() {
      this.frozen = 0; this.peek = null; this.target = null;
      if (this.prompt.pic) { const l = this._left(); if (l.length) { const e = l[Math.floor(this.rng() * l.length)]; this.target = { name: e.name, code: this.prompt.code[e.name] }; } }
      this._clock(); this.v++;
    }
    _clock() {
      let t = Math.max(this.o.minTime, this.o.baseTime - this.o.step * this.count); const al = this.alive();
      this.sudden = !!this.o.sudden && al.length > 1 && al.every(p => p.lives === 1); if (this.sudden) t = Math.max(3, t / 2);   // everyone on their last life: half the time
      this.turnTime = t; this.timeLeft = t;
    }
    tick(dt) {
      if (this.phase === 'pick') { this.pick.left -= dt; if (this.pick.left <= 0) this.choose(this.pick.by, this.pick.options[Math.floor(this.rng() * this.pick.options.length)]); return; }
      if (this.phase === 'steal') { this.timeLeft -= dt; if (this.timeLeft <= 0) this._pop(this.steal.from); return; }
      if (this.phase !== 'turn') return;
      if (this.peek) { this.peek.left -= dt; if (this.peek.left <= 0) { this.peek = null; this.v++; } }
      if (this.frozen > 0) { this.frozen -= dt; if (this.frozen <= 0) { this.frozen = 0; this.v++; } return; }
      this.timeLeft -= dt; if (this.timeLeft <= 0) this._timeout();
    }
    // Clock ran out. With steal on, the next player gets a few seconds to say one for double points. The life is lost either way.
    _timeout() {
      this.timeLeft = 0;
      if (this.o.steal && this.alive().length > 1 && this._left().length) { this.steal = { from: this.turn, by: this._after(this.turn) }; this.phase = 'steal'; this.timeLeft = this.turnTime = this.o.stealTime; this.frozen = 0; this.peek = null; this.v++; }
      else this._pop(this.turn);
    }
    _pop(i) {
      const p = this.players[i]; p.lives--; p.streak = 0; this.timeLeft = 0; this.steal = null; this.turn = i; this.frozen = 0; this.peek = null;
      const left = this._left();
      this.reveal = { loser: i, missed: left.slice(0, 4).concat(left.slice(-4)).filter((e, k, a) => a.indexOf(e) === k).map(e => ({ name: e.name, pts: e.pts, deep: !!e.deep })), left: left.length, total: PO.compile(this.prompt).length };
      this._endCheck() || (this.phase = 'roundEnd'); this.v++;
    }
    _endCheck() { const al = this.alive(); if (al.length > 1) return false; this.phase = 'over'; this.winner = al.length ? this.players.indexOf(al[0]) : -1; return true; }
    _award(i, name, base, mult, extra) {
      const p = this.players[i], pts = base * mult; let bonus = 0; p.score += pts; p.answers++; if (!p.best || pts > p.best.pts) p.best = { name, pts };
      if (this.o.streak) { if (base >= this.o.rareFrom) { p.streak++; if (p.streak >= this.o.streakNeed) { bonus = this.o.streakBonus; p.score += bonus; p.streak = 0; } } else p.streak = 0; }
      let gained = false; while (p.score >= p.nextLife) { p.nextLife += this.o.lifeEvery; if (p.lives < this.o.maxLives) { p.lives++; gained = true; } }
      this.used.push(Object.assign({ name, by: i, pts }, extra)); this.count++;
      this.feedback = Object.assign({ to: i, kind: 'ok', text: name, pts, life: gained, bonus, streak: p.streak }, extra);
    }
    _pass() { this.turn = this._after(this.turn); this._turnStart(); }
    _find(text) {                                   // -> entry, 'used' or null
      const e = PO.match(this.prompt, text);
      if (this.prompt.pic) return e && this.target && e.name === this.target.name ? e : null;
      if (!e) return this.used.some(u => u.custom && PO.norm(u.name) === PO.norm(text)) ? 'used' : null;
      return this.used.some(u => u.name === e.name) ? 'used' : e;
    }
    answer(i, text) {
      const stealing = this.phase === 'steal';
      if (stealing ? i !== this.steal.by : (this.phase !== 'turn' || i !== this.turn)) return 'no';
      const e = this._find(text);
      if (!e || e === 'used') { const m = PO.match(this.prompt, text); this.feedback = { to: i, kind: e ? 'used' : 'bad', text: e && m ? m.name : String(text).slice(0, 60) }; this.v++; return e ? 'used' : 'bad'; }
      if (stealing) { this._award(i, e.name, e.pts, 2, { deep: !!e.deep, steal: true }); this._pop(this.steal.from); return 'ok'; }
      this._award(i, e.name, e.pts, 1, { deep: !!e.deep });
      if (!this._left().length) { this.reveal = { loser: -1, missed: [], left: 0, total: PO.compile(this.prompt).length }; this.phase = 'roundEnd'; this.v++; return 'ok'; }
      this._pass(); return 'ok';
    }
    // "that should count": any other player decides. Clock stops meanwhile. Not in picture rounds.
    challenge(i, text) {
      if (this.phase !== 'turn' || i !== this.turn || this.prompt.pic || !PO.norm(text)) return false;
      this.pending = { by: i, text: String(text).slice(0, 60) }; this.phase = 'challenge'; this.v++; return true;
    }
    resolve(i, ok) {
      if (this.phase !== 'challenge' || i === this.pending.by || !this.players[i] || this.players[i].lives <= 0) return false;
      const pd = this.pending; this.pending = null; this.phase = 'turn';
      if (ok) { this._award(pd.by, pd.text, 50, 1, { custom: true }); this._pass(); }
      else { this.feedback = { to: pd.by, kind: 'denied', text: pd.text }; this.timeLeft = Math.max(this.timeLeft, 4); this.v++; }
      return true;
    }
    // Power-ups, one of each per game, on your own turn: freeze (your clock stops), skip (new prompt), peek (see what was said).
    power(i, kind) {
      const p = this.players[i]; if (!this.o.power || this.phase !== 'turn' || i !== this.turn || !p.pw[kind]) return false;
      p.pw[kind]--;
      if (kind === 'freeze') this.frozen = this.o.freezeTime;
      else if (kind === 'peek') this.peek = { by: i, left: this.o.peekTime };
      else if (kind === 'skip') { this.prompt = this._next(); PO.compile(this.prompt); this.used = []; this.count = 0; this._turnStart(); }
      this.feedback = { to: i, kind: 'power', text: kind }; this.v++; return true;
    }
    nextRound() {
      if (this.phase !== 'roundEnd') return; const loser = this.reveal ? this.reveal.loser : -1;
      if (loser >= 0) this.turn = this.players[loser].lives > 0 ? loser : this._after(loser);
      const topics = [...new Set(this.pool.map(p => p.t))], picNext = this.pics.length && (this.round + 1) % this.o.picEvery === 0;
      if (this.o.pick && loser >= 0 && this.players[loser].lives > 0 && topics.length > 2 && !picNext) {
        this.pick = { by: loser, options: this._sh(topics).slice(0, 3), left: this.o.pickTime }; this.phase = 'pick'; this.v++; return;
      }
      this._newRound();
    }
    choose(i, topic) {                              // the player who popped picks the next topic
      if (this.phase !== 'pick' || i !== this.pick.by || !this.pick.options.includes(topic)) return false;
      let k = this.queue.findIndex(p => p.t === topic), p;
      if (k >= 0) { p = this.queue.splice(k, 1)[0]; this.played.push(this._ref(p)); }
      else { const all = this.pool.filter(x => x.t === topic), fresh = all.filter(x => !this.played.includes(this._ref(x))), from = fresh.length ? fresh : all; p = from[Math.floor(this.rng() * from.length)]; this.played.push(this._ref(p)); }
      this._newRound(p); return true;
    }
    pass(i) { if (this.phase !== 'turn' || this.turn !== i || this.alive().length < 3) return false; this._pass(); return true; }   // skip someone who is away, no penalty
    join(pl) { if (this.players.length >= 4 || this.players.some(p => p.id === pl.id)) return false; this.players.push(this._player(pl)); this.typing.push(''); this.v++; return true; }
    drop(i) {                                       // a player left for good
      const p = this.players[i]; if (!p || p.lives <= 0 || this.phase === 'over') return; p.lives = 0; const ph = this.phase;
      if (this._endCheck()) { this.pending = this.steal = this.pick = null; this.v++; return; }
      if (ph === 'turn' && this.turn === i) this._pass();
      else if (ph === 'challenge' && this.pending.by === i) { this.pending = null; this.phase = 'turn'; this._pass(); }
      else if (ph === 'steal' && this.steal.from === i) { this.steal = null; this.reveal = { loser: -1, missed: [], left: 0, total: 0 }; this.phase = 'roundEnd'; }
      else if (ph === 'steal' && this.steal.by === i) this._pop(this.steal.from);
      else if (ph === 'pick' && this.pick.by === i) { this.turn = this._after(i); this._newRound(); }
      this.v++;
    }
    snapshot() {
      const s = { o: this.o, players: this.players, topic: this.prompt && this.prompt.t, q: this.prompt && this.prompt.q, pic: this.prompt && this.prompt.pic || null,
        pr: this.prompt ? (this.prompt.pic ? 'pic' + this.pics.indexOf(this.prompt) : this._ref(this.prompt)) : null, total: this.prompt ? PO.compile(this.prompt).length : 0, lifeEvery: this.o.lifeEvery };
      for (const k of KEEP) s[k] = this[k]; return s;
    }
    save() { return Object.assign(this.snapshot(), { played: this.played }); }
    // Rebuild a game from a snapshot or a save (after a reload, or when another device takes over as host).
    static load(s, prompts, pics) {
      s = JSON.parse(JSON.stringify(s)); const g = new Game([], prompts, Object.assign({}, s.o, { pics: pics || [] }));
      for (const k of KEEP) g[k] = s[k]; g.players = s.players; g.played = s.played || [];
      g.prompt = typeof s.pr === 'string' && s.pr.startsWith('pic') ? g.pics[+s.pr.slice(3)] : typeof s.pr === 'number' && PO.DATA[s.pr] && PO.DATA[s.pr].q === s.q ? PO.DATA[s.pr] : g.pool.concat(PO.DATA).find(p => p.q === s.q && p.t === s.topic);
      if (!g.prompt || !g.players.length) return null; PO.compile(g.prompt); return g;
    }
  }
  PO.Game = Game;
  PO.topics = () => [...new Set(PO.DATA.map(p => p.t))];
})(typeof window !== 'undefined' ? window : globalThis);
