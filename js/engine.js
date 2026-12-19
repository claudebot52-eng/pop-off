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

  // ---- the game. Two players, host-authoritative.
  class Game {
    constructor(names, prompts, opts) {
      this.o = Object.assign({ lives: 2, lifeEvery: 600, maxLives: 5, baseTime: 15, minTime: 6, step: .5, rng: Math.random }, opts || {});
      this.players = names.map(n => ({ name: n, lives: this.o.lives, score: 0, nextLife: this.o.lifeEvery, answers: 0, best: null }));
      this.pool = prompts.slice(); this.queue = []; this.round = 0; this.turn = 0; this.phase = 'idle'; this.used = []; this.log = [];
      this.feedback = null; this.pending = null; this.reveal = null; this.winner = null; this.typing = ['', '']; this.v = 0;
    }
    _next() {
      if (!this.queue.length) {                    // reshuffle, spreading topics out
        const byT = {}; for (const p of this.pool) (byT[p.t] = byT[p.t] || []).push(p);
        const r = this.o.rng, sh = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
        const lists = sh(Object.values(byT).map(l => sh(l.slice()))); let more = true;
        while (more) { more = false; for (const l of lists) if (l.length) { this.queue.push(l.pop()); more = true; } }
      }
      return this.queue.shift();
    }
    start(first) { this.turn = first || 0; this._newRound(); }
    _newRound() {
      this.round++; this.prompt = this._next(); PO.compile(this.prompt); this.used = []; this.count = 0; this.reveal = null; this.pending = null; this.feedback = null;
      this.phase = 'turn'; this._clock(); this.v++;
    }
    _clock() { this.turnTime = Math.max(this.o.minTime, this.o.baseTime - this.o.step * this.count); this.timeLeft = this.turnTime; }
    tick(dt) {
      if (this.phase !== 'turn') return;
      this.timeLeft -= dt; if (this.timeLeft <= 0) this._pop();
    }
    _pop() {
      const p = this.players[this.turn]; p.lives--; this.timeLeft = 0;
      const left = PO.compile(this.prompt).filter(e => !this.used.some(u => u.name === e.name));
      this.reveal = { loser: this.turn, missed: left.slice(0, 4).concat(left.slice(-4)).filter((e, i, a) => a.indexOf(e) === i).map(e => ({ name: e.name, pts: e.pts, deep: !!e.deep })), left: left.length, total: PO.compile(this.prompt).length };
      if (p.lives <= 0) { this.phase = 'over'; this.winner = 1 - this.turn; } else this.phase = 'roundEnd';
      this.v++;
    }
    _score(i, entryName, pts, deep) {
      const p = this.players[i]; p.score += pts; p.answers++; if (!p.best || pts > p.best.pts) p.best = { name: entryName, pts };
      let gained = false; while (p.score >= p.nextLife) { p.nextLife += this.o.lifeEvery; if (p.lives < this.o.maxLives) { p.lives++; gained = true; } }
      this.used.push({ name: entryName, by: i, pts, deep: !!deep }); this.count++;
      this.feedback = { to: i, kind: 'ok', text: entryName, pts, life: gained, deep: !!deep };
      const list = PO.compile(this.prompt);
      if (this.used.filter(u => !u.custom).length >= list.length) { this.reveal = { loser: -1, missed: [], left: 0, total: list.length }; this.phase = 'roundEnd'; this.v++; return; }
      this.turn = 1 - this.turn; this._clock(); this.v++;
    }
    answer(i, text) {
      if (this.phase !== 'turn' || i !== this.turn) return 'no';
      const e = PO.match(this.prompt, text);
      if (!e) {
        const k = PO.norm(text); if (this.used.some(u => u.custom && PO.norm(u.name) === k)) { this.feedback = { to: i, kind: 'used', text }; this.v++; return 'used'; }
        this.feedback = { to: i, kind: 'bad', text: String(text).slice(0, 60) }; this.v++; return 'bad';
      }
      if (this.used.some(u => u.name === e.name)) { this.feedback = { to: i, kind: 'used', text: e.name }; this.v++; return 'used'; }
      this._score(i, e.name, e.pts, e.deep); return 'ok';
    }
    // "that should count": the other player decides. Clock stops meanwhile.
    challenge(i, text) {
      if (this.phase !== 'turn' || i !== this.turn || !PO.norm(text)) return false;
      this.pending = { by: i, text: String(text).slice(0, 60) }; this.phase = 'challenge'; this.v++; return true;
    }
    resolve(i, ok) {
      if (this.phase !== 'challenge' || i === this.pending.by) return false;
      const pd = this.pending; this.pending = null; this.phase = 'turn';
      if (ok) this._custom(pd); else { this.feedback = { to: pd.by, kind: 'denied', text: pd.text }; this.timeLeft = Math.max(this.timeLeft, 4); this.v++; }
      return true;
    }
    _custom(pd) {
      const p = this.players[pd.by]; p.score += 50; p.answers++; let gained = false;
      while (p.score >= p.nextLife) { p.nextLife += this.o.lifeEvery; if (p.lives < this.o.maxLives) { p.lives++; gained = true; } }
      this.used.push({ name: pd.text, by: pd.by, pts: 50, custom: true }); this.count++;
      this.feedback = { to: pd.by, kind: 'ok', text: pd.text, pts: 50, life: gained }; this.turn = 1 - this.turn; this._clock(); this.v++;
    }
    nextRound() { if (this.phase !== 'roundEnd') return; if (this.reveal && this.reveal.loser >= 0) this.turn = this.reveal.loser; this._newRound(); }
    snapshot() {
      return { v: this.v, phase: this.phase, round: this.round, turn: this.turn, timeLeft: this.timeLeft, turnTime: this.turnTime, topic: this.prompt && this.prompt.t, q: this.prompt && this.prompt.q,
        total: this.prompt ? PO.compile(this.prompt).length : 0, players: this.players, used: this.used, feedback: this.feedback, pending: this.pending, reveal: this.reveal, winner: this.winner, typing: this.typing, lifeEvery: this.o.lifeEvery };
    }
  }
  PO.Game = Game;
  PO.topics = () => [...new Set(PO.DATA.map(p => p.t))];
})(typeof window !== 'undefined' ? window : globalThis);
