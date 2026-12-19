// POP OFF - screens, online link between two phones (PeerJS), pass-and-play.
(function () {
  const PO = window.PO, $app = document.getElementById('app');
  const PREFIX = 'popoff-v1-', ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('popoff_' + k)); return v === null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('popoff_' + k, JSON.stringify(v)); } catch (e) { } } };

  const S = {
    screen: 'home', name: store.get('name', ''), topics: store.get('topics', null), speed: store.get('speed', 1), lives: store.get('lives', 2),
    mode: null, me: 0, code: '', game: null, snap: null, peer: null, conn: null, linked: false, status: '', draft: '', lastBad: '', toast: null, snapAt: 0, names: ['', ''], joinCode: (new URLSearchParams(location.search).get('room') || '').toUpperCase(),
  };
  const SPEEDS = [{ n: 'Relaxed', base: 22, min: 9 }, { n: 'Normal', base: 15, min: 6 }, { n: 'Fast', base: 10, min: 4 }];
  const allTopics = PO.topics(); if (!S.topics) S.topics = allTopics.slice(); S.topics = S.topics.filter(t => allTopics.includes(t)); if (!S.topics.length) S.topics = allTopics.slice();

  // ---- sound + buzz
  let ac = null; function beep(f, d, type, vol) { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(vol || .12, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (e) { } }
  const sfx = { ok() { beep(660, .09); setTimeout(() => beep(990, .14), 80); }, bad() { beep(160, .18, 'square', .08); }, pop() { beep(90, .35, 'sawtooth', .2); if (navigator.vibrate) navigator.vibrate([120, 60, 200]); }, tick() { beep(1200, .03, 'square', .04); }, life() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .12), i * 90)); } };
  function toast(t) { S.toast = t; clearTimeout(toast.h); toast.h = setTimeout(() => { S.toast = null; const el = document.querySelector('.toast'); if (el) el.remove(); }, 2600); const old = document.querySelector('.toast'); if (old) old.remove(); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); }

  // ---- game control (host or local owns the Game; guest only sends requests)
  function newGame() {
    const sp = SPEEDS[S.speed], prompts = PO.DATA.filter(p => S.topics.includes(p.t));
    S.game = new PO.Game(S.names.slice(), prompts, { lives: S.lives, baseTime: sp.base, minTime: sp.min });
    S.game.start(Math.random() < .5 ? 0 : 1); S.draft = ''; S.lastBad = ''; push(true);
  }
  function push(force) { if (!S.game) return; const sn = S.game.snapshot(); apply(sn); if (S.mode === 'host' && S.conn && S.conn.open) S.conn.send({ t: 'state', s: sn }); }
  function act(m) {                                 // an action by player m.i
    const g = S.game; if (!g) return;
    if (m.t === 'ans') g.answer(m.i, m.text); else if (m.t === 'chal') g.challenge(m.i, m.text); else if (m.t === 'res') g.resolve(m.i, m.ok);
    else if (m.t === 'next') g.nextRound(); else if (m.t === 'rematch') { if (g.phase === 'over') return newGame(); } else if (m.t === 'typing') { g.typing[m.i] = String(m.text || '').slice(0, 40); }
    push();
  }
  function send(m) {
    const mine = S.mode === 'local' ? (S.snap.phase === 'challenge' ? 1 - S.snap.pending.by : S.snap.turn) : S.me; m.i = mine;
    if (S.mode === 'guest') { if (S.conn && S.conn.open) S.conn.send(m); } else act(m);
  }
  let lastV = -1, prev = null;
  function apply(sn) {
    const old = S.snap; S.snap = sn; S.snapAt = performance.now();
    if (S.screen !== 'game') { S.screen = 'game'; render(); }
    if (!old || old.v !== sn.v || old.phase !== sn.phase) {
      const fb = sn.feedback, mineIdx = S.mode === 'local' ? (fb ? fb.to : 0) : S.me;
      if (old && sn.v !== old.v && fb) { if (fb.kind === 'ok') { (fb.life ? sfx.life : sfx.ok)(); if (fb.to === mineIdx) { S.draft = ''; S.lastBad = ''; } } else if (fb.to === mineIdx || S.mode === 'local') { sfx.bad(); if (fb.kind === 'bad') S.lastBad = fb.text; } }
      if (old && old.phase === 'turn' && (sn.phase === 'roundEnd' || sn.phase === 'over') && sn.reveal && sn.reveal.loser >= 0) sfx.pop();
      if (old && old.round !== sn.round) { S.draft = ''; S.lastBad = ''; }
      render();
    } else {
      const ty = document.querySelector('.typing'); if (ty && sn.phase === 'turn') { const tp = sn.typing && sn.typing[sn.turn]; ty.textContent = sn.players[sn.turn].name + (tp ? ' is typing: ' + tp : ' is thinking...'); }
      paintClock();
    }
  }
  setInterval(() => { if (S.game && (S.mode === 'local' || S.linked)) { const v = S.game.v; S.game.tick(.1); if (S.game.v !== v) push(); else { tickN = (tickN + 1) % 3; if (!tickN && S.mode === 'host' && S.conn && S.conn.open) S.conn.send({ t: 'state', s: S.game.snapshot() }); S.snap.timeLeft = S.game.timeLeft; S.snapAt = performance.now(); } } paintClock(); }, 100);
  let tickN = 0, lastSec = 99;

  // ---- online
  function openPeer(id, cb) {
    if (!window.Peer) { S.status = 'Could not load the connection library. Check the internet and reload.'; render(); return; }
    if (S.peer) { try { S.peer.destroy(); } catch (e) { } }
    const p = S.peer = id ? new Peer(id) : new Peer();
    p.on('open', () => cb(p));
    p.on('error', (e) => { const t = e && e.type; S.status = t === 'unavailable-id' ? 'That code is taken, making a new one...' : t === 'peer-unavailable' ? 'No game with that code. Check it with your friend.' : 'Connection problem (' + (t || 'unknown') + ').'; if (t === 'unavailable-id') return host(); if (S.mode === 'guest' && t === 'peer-unavailable' && S.screen === 'game') return; render(); });
    p.on('disconnected', () => { try { p.reconnect(); } catch (e) { } });
  }
  function host() {
    S.mode = 'host'; S.me = 0; S.code = Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join(''); S.screen = 'lobby'; S.status = 'Setting up...'; S.linked = false; render();
    openPeer(PREFIX + S.code, (p) => {
      S.status = 'Waiting for your friend...'; render();
      p.on('connection', (c) => {
        if (S.conn && S.conn.open && S.conn !== c && S.linked) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
        S.conn = c;
        c.on('data', (m) => {
          if (!m || typeof m !== 'object') return;
          if (m.t === 'hello') { S.names = [S.name || 'Host', String(m.name || 'Friend').slice(0, 16)]; S.linked = true; if (S.game && S.game.phase !== 'over' && S.game.players[1].name === S.names[1]) { toast(S.names[1] + ' is back'); push(true); } else newGame(); }
          else if (['ans', 'chal', 'res', 'next', 'rematch', 'typing'].includes(m.t)) { m.i = 1; act(m); }
        });
        c.on('close', () => { if (S.conn === c) { S.linked = false; toast('Friend disconnected. Game paused.'); render(); } });
      });
    });
  }
  function join(code) {
    S.mode = 'guest'; S.me = 1; S.code = code; S.screen = 'lobby'; S.status = 'Connecting...'; S.linked = false; render();
    openPeer(null, (p) => link(p));
  }
  function link(p) {
    const c = S.conn = p.connect(PREFIX + S.code, { reliable: true });
    const to = setTimeout(() => { if (!S.linked) { S.status = 'Still trying to reach the game... ask your friend to keep their screen open.'; render(); } }, 7000);
    c.on('open', () => { clearTimeout(to); S.linked = true; S.status = 'Connected. Starting...'; c.send({ t: 'hello', name: S.name || 'Friend' }); render(); });
    c.on('data', (m) => { if (m && m.t === 'state') apply(m.s); else if (m && m.t === 'full') { S.status = 'That game already has two players.'; S.screen = 'lobby'; render(); } });
    c.on('close', () => { S.linked = false; toast('Connection lost. Reconnecting...'); render(); setTimeout(() => { if (S.mode === 'guest' && !S.linked && S.peer && !S.peer.destroyed) link(S.peer); }, 2500); });
  }
  function local() { S.mode = 'local'; S.names = [S.name || 'Player 1', S.name2 || 'Player 2']; S.linked = true; newGame(); }
  function leave() { try { if (S.peer) S.peer.destroy(); } catch (e) { } S.peer = S.conn = S.game = S.snap = null; S.mode = null; S.linked = false; S.screen = 'home'; history.replaceState(null, '', location.pathname); render(); }

  // ---- rendering
  function render() {
    if (S.screen === 'home') return home(); if (S.screen === 'lobby') return lobby(); if (S.screen === 'game' && S.snap) return game();
  }
  function home() {
    $app.innerHTML = `<div class="scroll">
      <h1>POP<span> OFF</span></h1>
      <div class="sub">Take turns naming answers. No repeats. Rare answers score more. Balloon pops on you = lose a life.</div>
      <label>Your name</label><input type="text" id="name" maxlength="16" placeholder="Name" value="${esc(S.name)}" autocomplete="off">
      <div class="stack" style="margin-top:16px">
        <button class="primary" id="host">Create game</button>
        <div class="row"><input type="text" id="code" maxlength="5" placeholder="CODE" value="${esc(S.joinCode)}" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase;text-align:center;letter-spacing:.2em;font-weight:700"><button class="blue" id="join">Join</button></div>
        <button class="ghost" id="local">Same phone (pass and play)</button>
      </div>
      <label>Speed</label><div class="seg" id="speed">${SPEEDS.map((s, i) => `<div data-i="${i}" class="${i === S.speed ? 'on' : ''}">${s.n} · ${s.base}s</div>`).join('')}</div>
      <label>Lives</label><div class="seg" id="lives">${[2, 3, 4].map(n => `<div data-i="${n}" class="${n === S.lives ? 'on' : ''}">${n}</div>`).join('')}</div>
      <label>Topics (game creator's choice counts) <span id="tall" style="color:var(--p1);float:right;text-transform:none">all / none</span></label>
      <div class="chips" id="topics">${allTopics.map(t => `<div class="chip ${S.topics.includes(t) ? 'on' : ''}" data-t="${esc(t)}">${esc(t)} <span class="dim">${PO.DATA.filter(p => p.t === t).length}</span></div>`).join('')}</div>
      <div class="sub small" style="margin-top:18px">${PO.DATA.length} prompts. Typos are forgiven. If a right answer is not on the list, ask your friend to count it.</div>
    </div>`;
    const nm = document.getElementById('name'); nm.oninput = () => { S.name = nm.value.trim(); store.set('name', S.name); };
    document.getElementById('host').onclick = () => { if (need()) host(); };
    document.getElementById('join').onclick = () => { const c = document.getElementById('code').value.trim().toUpperCase(); if (c.length !== 5) return toast('Enter the 5-letter code'); if (need()) join(c); };
    document.getElementById('local').onclick = () => { if (!S.topics.length) return toast('Pick at least one topic'); local(); };
    document.getElementById('speed').onclick = (e) => { const i = e.target.dataset.i; if (i !== undefined) { S.speed = +i; store.set('speed', S.speed); home(); } };
    document.getElementById('lives').onclick = (e) => { const i = e.target.dataset.i; if (i !== undefined) { S.lives = +i; store.set('lives', S.lives); home(); } };
    document.getElementById('topics').onclick = (e) => { const el = e.target.closest('.chip'); if (!el) return; const t = el.dataset.t; S.topics = S.topics.includes(t) ? S.topics.filter(x => x !== t) : S.topics.concat(t); store.set('topics', S.topics); el.classList.toggle('on'); };
    document.getElementById('tall').onclick = () => { S.topics = S.topics.length === allTopics.length ? [] : allTopics.slice(); store.set('topics', S.topics); home(); };
    function need() { if (!S.name) { toast('Type your name first'); nm.focus(); return false; } if (!S.topics.length) { toast('Pick at least one topic'); return false; } return true; }
  }
  function lobby() {
    const url = location.origin + location.pathname + '?room=' + S.code;
    $app.innerHTML = `<div class="scroll center"><h1 style="font-size:38px">POP<span> OFF</span></h1>
      ${S.mode === 'host' ? `<div class="sub">Send this code to your friend</div><div class="code">${S.code}</div><div class="stack" style="margin:14px 0"><button class="primary" id="share">Share invite link</button></div>` : `<div class="sub">Joining game</div><div class="code">${esc(S.code)}</div>`}
      <div class="sub">${esc(S.status)}</div><div class="stack"><button class="ghost" id="back">Back</button></div></div>`;
    document.getElementById('back').onclick = leave;
    const sh = document.getElementById('share'); if (sh) sh.onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'Pop Off', text: 'Join my Pop Off game. Code ' + S.code, url }); else { await navigator.clipboard.writeText(url); toast('Link copied'); } } catch (e) { } };
  }
  const hearts = (n) => n > 0 ? '❤️'.repeat(n) : '💀';
  function game() {
    const s = S.snap, local = S.mode === 'local', myTurn = local ? s.phase === 'turn' : (s.phase === 'turn' && s.turn === S.me), other = 1 - S.me;
    const pl = (i) => { const p = s.players[i], into = (p.score % s.lifeEvery) / s.lifeEvery; return `<div class="pl p${i} ${s.turn === i && s.phase === 'turn' ? 'turn' : ''}"><div class="nm">${esc(p.name)}${!local && i === S.me ? ' (you)' : ''}</div><div class="hearts">${hearts(p.lives)}</div><div class="sc">${p.score} pts</div><div class="bar"><i style="width:${Math.round(into * 100)}%"></i></div></div>`; };
    const fb = s.feedback; let fbHtml = '';
    if (fb && (local || fb.to === S.me || fb.kind === 'ok')) {
      const who = esc(s.players[fb.to].name);
      if (fb.kind === 'ok') fbHtml = `<div class="fb ok">${local || fb.to !== S.me ? who + ': ' : ''}${esc(fb.text)} +${fb.pts}${fb.life ? ' · extra life!' : ''}</div>`;
      else if (fb.kind === 'used') fbHtml = `<div class="fb bad">"${esc(fb.text)}" was already said</div>`;
      else if (fb.kind === 'denied') fbHtml = `<div class="fb bad">"${esc(fb.text)}" was not accepted</div>`;
      else if (fb.kind === 'bad' && s.phase === 'turn' && (local || s.turn === S.me)) fbHtml = `<div class="fb bad">"${esc(fb.text)}" is not on the list<span class="lnk" id="chal">should count?</span></div>`;
    }
    const tp = s.typing && s.typing[s.turn];
    $app.innerHTML = `
      <div class="players">${pl(0)}${pl(1)}</div>
      <div class="prompt"><div class="tp">${esc(s.topic)} · round ${s.round} · ${s.used.length} of ${s.total} said</div><div class="q">${esc(s.q)}</div></div>
      <div class="stage"><div class="secs" id="secs"></div><div class="balloon ${s.turn === 1 ? 'blue' : ''}" id="bal"></div><div class="who">${s.phase === 'turn' ? `<b>${esc(s.players[s.turn].name)}</b>${myTurn && !local ? 'your turn' : 'to answer'}` : ''}</div></div>
      <div class="scroll"><div class="used">${s.used.slice().reverse().map(u => `<div class="u b${u.by}">${esc(u.name)}<small>+${u.pts}</small></div>`).join('')}</div></div>
      ${fbHtml || '<div class="fb"></div>'}
      <div class="entry">${myTurn ? `<input type="text" id="ans" placeholder="Type an answer" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" value="${esc(S.draft)}"><button class="primary" id="go">Go</button>` : `<div class="typing">${s.phase === 'turn' ? esc(s.players[s.turn].name) + (tp ? ' is typing: ' + esc(tp) : ' is thinking...') : ''}</div>`}</div>
      ${!S.linked && S.mode !== 'local' ? `<div class="overlay"><div class="sheet center"><h2>Paused</h2><div class="sub">${S.mode === 'host' ? 'Your friend dropped out. Waiting for them to come back. Code ' + S.code : 'Reconnecting to the game...'}</div><button class="ghost" id="quit">Leave game</button></div></div>` : ''}
      ${overlay(s)}`;
    const q = document.getElementById('quit'); if (q) q.onclick = leave;
    const inp = document.getElementById('ans');
    if (inp) {
      const submit = () => { const v = inp.value.trim(); if (!v) return; S.draft = v; send({ t: 'ans', text: v }); const again = document.getElementById('ans'); if (again) { again.focus(); again.select(); } };
      inp.oninput = () => { S.draft = inp.value; if (S.mode !== 'local') throttleTyping(inp.value); };
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
      document.getElementById('go').onclick = submit;
      if (!document.querySelector('.overlay')) { inp.focus(); const n = inp.value.length; try { inp.setSelectionRange(n, n); } catch (e) { } }
    }
    const ch = document.getElementById('chal'); if (ch) ch.onclick = () => send({ t: 'chal', text: fb.text });
    for (const [id, m] of [['yes', { t: 'res', ok: true }], ['nope', { t: 'res', ok: false }], ['next', { t: 'next' }], ['again', { t: 'rematch' }]]) { const b = document.getElementById(id); if (b) b.onclick = () => send(m); }
    const hm = document.getElementById('home'); if (hm) hm.onclick = leave;
    paintClock();
  }
  let typT = 0; function throttleTyping(v) { const now = Date.now(); if (now - typT > 250) { typT = now; send({ t: 'typing', text: v }); } }
  function overlay(s) {
    const local = S.mode === 'local';
    if (s.phase === 'challenge') {
      const by = s.pending.by, judge = 1 - by, iJudge = local || judge === S.me;
      return `<div class="overlay"><div class="sheet center"><h2>Should it count?</h2><div class="sub">${esc(s.players[by].name)} says <b style="color:var(--ink)">"${esc(s.pending.text)}"</b> fits:<br>${esc(s.q)}</div>${iJudge ? `<div class="sub small">${esc(s.players[judge].name)} decides. Clock is stopped.</div><div class="row"><button class="ok" id="yes">Count it</button><button class="no" id="nope">No</button></div>` : `<div class="sub">Waiting for ${esc(s.players[judge].name)} to decide...</div>`}</div></div>`;
    }
    if (s.phase === 'roundEnd' && s.reveal) {
      const r = s.reveal, miss = r.missed.map(m => `<span>${esc(m.name)}<small>+${m.pts}</small></span>`).join('');
      return `<div class="overlay"><div class="sheet"><div class="big">${r.loser >= 0 ? '💥' : '🏁'}</div><h2 class="center">${r.loser >= 0 ? esc(s.players[r.loser].name) + ' popped' : 'List finished!'}</h2>
        <div class="sub center">${r.loser >= 0 ? `Lives left: ${hearts(s.players[r.loser].lives)}` : 'Every answer was said. No one loses a life.'}</div>
        ${miss ? `<div class="dim small">Still open (${r.left} of ${r.total}):</div><div class="missed">${miss}</div>` : ''}<div class="stack"><button class="primary" id="next">Next round</button></div></div></div>`;
    }
    if (s.phase === 'over') {
      const w = s.winner, [a, b] = s.players, row = (l, x, y) => `<tr><td>${l}</td><td class="c0">${esc(x)}</td><td class="c1">${esc(y)}</td></tr>`;
      return `<div class="overlay"><div class="sheet"><div class="big">🏆</div><h2 class="center">${esc(s.players[w].name)} wins</h2>
        <table>${row('', a.name, b.name)}${row('Points', a.score, b.score)}${row('Answers', a.answers, b.answers)}${row('Lives left', Math.max(0, a.lives), Math.max(0, b.lives))}${row('Best answer', a.best ? a.best.name + ' +' + a.best.pts : '-', b.best ? b.best.name + ' +' + b.best.pts : '-')}${row('Rounds', s.round, '')}</table>
        ${s.reveal && s.reveal.missed.length ? `<div class="dim small">Last prompt, still open:</div><div class="missed">${s.reveal.missed.map(m => `<span>${esc(m.name)}</span>`).join('')}</div>` : ''}
        <div class="row"><button class="primary" id="again">Rematch</button><button class="ghost" id="home">Home</button></div></div></div>`;
    }
    return '';
  }
  function paintClock() {
    const s = S.snap; if (!s || S.screen !== 'game') return; const el = document.getElementById('secs'), bal = document.getElementById('bal'); if (!el || !bal) return;
    let left = s.timeLeft; if (s.phase === 'turn' && S.mode === 'guest' && S.linked) left = Math.max(0, s.timeLeft - (performance.now() - S.snapAt) / 1000);
    if (s.phase !== 'turn') { el.textContent = s.phase === 'challenge' ? '⏸' : ''; bal.style.transform = 'scale(' + (s.phase === 'challenge' ? 1 : .2) + ')'; bal.classList.remove('shake'); return; }
    const frac = 1 - Math.max(0, left) / s.turnTime, sec = Math.ceil(Math.max(0, left));
    el.textContent = sec; el.style.color = left < 3 ? 'var(--bad)' : 'var(--ink)'; bal.style.transform = `scale(${(.55 + frac * .85).toFixed(3)})`; bal.classList.toggle('shake', left < 3);
    if (sec !== lastSec) { if (sec <= 3 && sec > 0) sfx.tick(); lastSec = sec; }
  }

  window.addEventListener('beforeunload', (e) => { if (S.screen === 'game' && S.snap && S.snap.phase !== 'over') { e.preventDefault(); e.returnValue = ''; } });
  PO.debug = S; render();
})();
