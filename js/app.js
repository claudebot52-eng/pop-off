// POP OFF - screens, online link between two phones (PeerJS), pass-and-play.
(function () {
  const PO = window.PO, $app = document.getElementById('app');
  const PREFIX = 'popoff-v1-', ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('popoff_' + k)); return v === null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('popoff_' + k, JSON.stringify(v)); } catch (e) { } } };

  const S = {
    screen: 'home', name: store.get('name', ''), topics: store.get('topics', null), speed: store.get('speed', 1), lives: store.get('lives', 2),
    mode: null, me: 0, code: '', game: null, snap: null, linked: false, status: '', draft: '', lastBad: '', toast: null, snapAt: 0, names: ['', ''], room: '',
  };
  // One permanent private room for the two players. It lives in the link (?g=...) and is remembered on the phone.
  S.room = (new URLSearchParams(location.search).get('g') || store.get('room', '') || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
  function keepUrl() { try { history.replaceState(null, '', location.pathname + (S.room ? '?g=' + S.room : '')); } catch (e) { } }
  if (S.room) { store.set('room', S.room); keepUrl(); }
  const inviteUrl = () => location.origin + location.pathname + '?g=' + S.room;
  function makeRoom() { const a = new Uint32Array(12); crypto.getRandomValues(a); S.room = Array.from(a, n => ALPHA[n % ALPHA.length]).join(''); store.set('room', S.room); keepUrl(); }
  async function share() { const url = inviteUrl(); try { if (navigator.share) await navigator.share({ title: 'Pop Off', text: 'Our Pop Off game. Open it and we are connected.', url }); else { await navigator.clipboard.writeText(url); toast('Link copied. Send it to your friend.'); } } catch (e) { } }
  S.av = store.get('av', 0); S.avs = [0, 1];
  S.layout = store.get('layout', 'auto');
  function applyLayout() { document.body.classList.toggle('pc', S.layout === 'pc' || (S.layout === 'auto' && innerWidth >= 900)); }
  applyLayout(); addEventListener('resize', applyLayout);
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
  function push(force) { if (!S.game) return; const sn = S.game.snapshot(); apply(sn); if (S.mode === 'host' && S.linked) pub('s', { st: sn, av: S.avs }); }
  function act(m) {                                 // an action by player m.i
    const g = S.game; if (!g) return;
    if (m.t === 'ans') g.answer(m.i, m.text); else if (m.t === 'chal') g.challenge(m.i, m.text); else if (m.t === 'res') g.resolve(m.i, m.ok);
    else if (m.t === 'next') g.nextRound(); else if (m.t === 'rematch') { if (g.phase === 'over') return newGame(); } else if (m.t === 'typing') { g.typing[m.i] = String(m.text || '').slice(0, 40); }
    push();
  }
  function send(m) {
    const mine = S.mode === 'local' ? (S.snap.phase === 'challenge' ? 1 - S.snap.pending.by : S.snap.turn) : S.me; m.i = mine;
    if (S.mode === 'guest') pub('a', { a: m }, 1); else act(m);
  }
  const myTurnIn = (sn) => !!sn && sn.phase === 'turn' && (S.mode === 'local' || sn.turn === S.me);
  function apply(sn) {
    const old = S.snap; S.snap = sn; S.snapAt = performance.now();
    if (S.screen !== 'game') { S.screen = 'game'; render(); }
    if (!old || old.v !== sn.v || old.phase !== sn.phase) {
      const fb = sn.feedback, mineIdx = S.mode === 'local' ? (fb ? fb.to : 0) : S.me;
      S.mark = false;
      if (old && sn.v !== old.v && fb) {
        if (fb.kind === 'ok') { (fb.life ? sfx.life : sfx.ok)(); if (fb.to === mineIdx) { S.draft = ''; S.clear = true; } }
        else if (fb.to === mineIdx || S.mode === 'local') { sfx.bad(); S.mark = true; }
      }
      if (old && old.phase === 'turn' && (sn.phase === 'roundEnd' || sn.phase === 'over') && sn.reveal && sn.reveal.loser >= 0) sfx.pop();
      if (old && old.round !== sn.round) { S.draft = ''; S.clear = true; }
      render();
      if (S.mode !== 'local' && myTurnIn(sn) && !myTurnIn(old)) sendTyping(S.draft);       // my turn just started: show what I had ready
    } else { their(); paintClock(); }
  }
  let endAt = 0;
  setInterval(() => { if (S.game && (S.mode === 'local' || S.linked)) { const v = S.game.v; if (S.game.phase === 'roundEnd') { if (!endAt) endAt = performance.now() + 2600; else if (performance.now() > endAt) { endAt = 0; S.game.nextRound(); } } else endAt = 0; S.game.tick(.1); if (S.game.v !== v) push(); else { tickN = (tickN + 1) % 5; if (!tickN && S.mode === 'host' && links.length) pub('s', { st: S.game.snapshot(), av: S.avs }); S.snap.timeLeft = S.game.timeLeft; S.snapAt = performance.now(); } } paintClock(); }, 100);
  let tickN = 0, lastSec = 99;

  // ---- online
  // Both phones talk through public message relays (MQTT over secure WebSocket). Plain web traffic, so it works on
  // mobile data and strict networks where direct phone-to-phone links fail. Several relays are used at once.
  const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081'];
  const CID = store.get('cid', '') || (() => { const v = Math.random().toString(36).slice(2, 12); store.set('cid', v); return v; })();
  const SESSION = Math.random().toString(36).slice(2, 8);
  let links = [], peer = null, seen = 0, outN = 0, inN = {}, hb = 0;
  const topic = (k) => 'popoff2/' + S.room + '/' + k;
  function pub(k, m, qos) { m.f = CID; m.s = SESSION; m.n = ++outN; const body = JSON.stringify(m); for (const c of links) if (c.connected) { try { c.publish(topic(k), body, { qos: qos || 0 }); } catch (e) { } } }
  const hello = () => { if (S.room && links.length) pub('hi', { name: S.name || 'Friend', av: S.av }); };
  function stopNet() { clearInterval(hb); hb = 0; if (links.length) { pub('bye', {}); const old = links; links = []; setTimeout(() => old.forEach(c => { try { c.end(true); } catch (e) { } }), 150); } peer = null; seen = 0; }
  function pair() {
    stopNet(); S.mode = 'host'; S.me = 0; S.linked = false; S.game = null; S.snap = null; S.screen = 'lobby'; S.status = 'Connecting...'; render();
    if (!window.mqtt) { S.status = 'Could not load the connection library. Check the internet and reload.'; render(); return; }
    links = RELAYS.map((u) => {
      const c = mqtt.connect(u, { clientId: 'po' + CID + Math.random().toString(36).slice(2, 8), keepalive: 20, reconnectPeriod: 2000, connectTimeout: 8000, clean: true });
      c.on('connect', () => { c.subscribe(topic('#')); if (!S.linked && S.screen === 'lobby') { S.status = 'Waiting for your friend to open the game...'; render(); } hello(); });
      c.on('message', (t, buf) => { if (links.includes(c)) onMsg(t, buf); }); c.on('error', () => { });
      return c;
    });
    hb = setInterval(() => {
      hello();
      if (S.linked && performance.now() - seen > 5000) { S.linked = false; toast('Friend disconnected. Game paused.'); render(); }
      if (!S.linked && S.screen === 'lobby' && !links.some(c => c.connected)) { S.status = 'Connecting... check your internet.'; render(); }
    }, 1000);
  }
  function onMsg(t, buf) {
    let m; try { m = JSON.parse(buf.toString()); } catch (e) { return; }
    if (!m || m.f === CID || !m.f) return; const k = m.f + m.s; if (m.n <= (inN[k] || 0)) return; inN[k] = m.n;          // each relay delivers a copy
    const kind = t.slice(t.lastIndexOf('/') + 1), now = performance.now();
    if (peer && peer.id !== m.f) { if (now - seen < 5000) return; peer = null; }                                   // a third device: ignore while the friend is here
    if (kind === 'hi') {
      const fresh = !peer || peer.s !== m.s || !S.linked; peer = { id: m.f, s: m.s, name: String(m.name || 'Friend').slice(0, 16), av: (+m.av || 0) % 4 }; seen = now;
      if (fresh) linkUp();
    } else if (kind === 'bye') { if (S.linked) { S.linked = false; seen = 0; toast('Friend left. Game paused.'); render(); } }
    else if (!peer) return;
    else if (kind === 's' && CID > peer.id) { seen = now; if (Array.isArray(m.av)) S.avs = m.av; S.linked = true; apply(m.st); }
    else if (kind === 'a' && CID < peer.id && m.a && ['ans', 'chal', 'res', 'rematch', 'typing'].includes(m.a.t)) { seen = now; m.a.i = 1; act(m.a); }
  }
  function linkUp() {                                // the lower device id runs the game, so both sides always agree who does
    const was = S.linked; S.linked = true; hello();
    if (CID < peer.id) {
      S.mode = 'host'; S.me = 0; S.names = [S.name || 'Host', peer.name]; S.avs = [S.av, peer.av];
      if (S.game && S.game.phase !== 'over' && S.game.players[1].name === peer.name) { if (!was) toast(peer.name + ' is back'); push(true); render(); } else newGame();
    } else { S.mode = 'guest'; S.me = 1; S.game = null; if (S.screen !== 'game') { S.status = 'Connected. Starting...'; render(); } else render(); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && links.length) hello(); });   // back from a locked phone

  // ---- play the computer: a stand-in second player, to try the game alone
  let plan = null;
  function bot() { S.mode = 'bot'; S.me = 0; S.names = [S.name || 'You', 'Claude']; S.avs = [S.av, (S.av + 1) % 4]; S.linked = true; plan = null; newGame(); }
  setInterval(() => {
    const g = S.game; if (S.mode !== 'bot' || !g) return; const now = performance.now();
    if (g.phase === 'challenge' && g.pending && g.pending.by === 0) { if (!plan || plan.kind !== 'judge') plan = { kind: 'judge', at: now + 1400 }; else if (now > plan.at) { plan = null; act({ t: 'res', i: 1, ok: true }); } return; }
    if (g.phase !== 'turn' || g.turn !== 1) { if (plan && plan.kind === 'ans') plan = null; return; }
    const key = g.round + ':' + g.used.length;
    if (!plan || plan.key !== key) {
      const list = PO.compile(g.prompt), open = list.filter(e => !g.used.some(u => u.name === e.name));
      // it knows the common ones, fewer of the rare ones, almost none of the deep cuts; now and then it blanks
      const known = open.filter(e => { const h = [...(g.round + e.name)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1000, 7) / 1000; return h < (e.deep ? .04 : .95 - (e.pts - 25) / 75 * .6); });
      const pick = known.length && Math.random() > .06 ? known[Math.floor(Math.pow(Math.random(), 1.6) * known.length)] : null;
      plan = { kind: 'ans', key, text: pick ? pick.name.toLowerCase() : '', start: now + Math.min(g.turnTime * 450, 900 + Math.random() * 3200), n: 0 };
    }
    if (!plan.text || now < plan.start) return;
    const n = Math.min(plan.text.length, Math.floor((now - plan.start) / 110) + 1);
    if (n !== plan.n) { plan.n = n; g.typing[1] = plan.text.slice(0, n); S.snap.typing = g.typing.slice(); their(); }
    if (n >= plan.text.length && now - plan.start > plan.text.length * 110 + 350) { const t = plan.text; plan = null; g.typing[1] = ''; act({ t: 'ans', i: 1, text: t }); }
  }, 100);
  function local() { S.mode = 'local'; S.me = 0; S.names = [S.name || 'Player 1', S.name2 || 'Player 2']; S.avs = [S.av, (S.av + 1) % 4]; S.linked = true; newGame(); }
  function leave() { stopNet(); S.game = S.snap = null; S.mode = null; S.linked = false; S.screen = 'home'; keepUrl(); render(); }

  // ---- rendering
  function render() {
    if (S.screen === 'home') return home(); if (S.screen === 'lobby') return lobby(); if (S.screen === 'game' && S.snap) return game();
  }
  function home() {
    $app.dataset.scr = 'home'; $app.className = 'menu';
    $app.innerHTML = `<div class="scroll">
      <h1>Pop Off</h1>
      <div class="sub">Take turns naming answers. No repeats. The rarer the answer, the more it scores. If the balloon pops on your turn, you lose a life.</div>
      <div class="panel"><label>Your name</label><input type="text" id="name" maxlength="16" placeholder="Name" value="${esc(S.name)}" autocomplete="off">
      <label>Your player</label><div class="avs" id="avs">${[0, 1, 2, 3].map(i => `<div data-i="${i}" class="${i === S.av ? 'on' : ''}">${PO.avatar(i, 0)}</div>`).join('')}</div>
      <div class="stack" style="margin-top:16px">
        <button class="primary" id="play">${S.room ? 'Play with friend' : 'Invite friend and play'}</button>
        ${S.room ? '<button class="ghost" id="invite">Send our link again</button>' : ''}
        <div class="row"><button class="ghost" id="bot">Play the computer</button><button class="ghost" id="local">Same phone</button></div>
      </div>
      <div class="sub small">${S.room ? 'You two share one private link. Open the game and you are connected. No codes.' : 'You send one private link, once. After that you both just open the game.'}</div>
      </div><div class="panel">
      <label>Speed</label><div class="seg" id="speed">${SPEEDS.map((s, i) => `<div data-i="${i}" class="${i === S.speed ? 'on' : ''}">${s.n}<small>${s.base} seconds</small></div>`).join('')}</div>
      <label>Lives</label><div class="seg" id="lives">${[2, 3, 4].map(n => `<div data-i="${n}" class="${n === S.lives ? 'on' : ''}">${n}</div>`).join('')}</div>
      <label>Screen</label><div class="seg" id="layout">${[['auto', 'Auto'], ['phone', 'Phone'], ['pc', 'PC']].map(([k, n]) => `<div data-i="${k}" class="${k === S.layout ? 'on' : ''}">${n}</div>`).join('')}</div>
      <label>Topics (first one in sets them) <span id="tall" class="linkish">all / none</span></label>
      <div class="chips" id="topics">${allTopics.map(t => `<div class="chip ${S.topics.includes(t) ? 'on' : ''}" data-t="${esc(t)}">${esc(t)} <span class="dim">${PO.DATA.filter(p => p.t === t).length}</span></div>`).join('')}</div>
      <div class="sub small">${PO.DATA.length} prompts. Spelling can be a couple of letters off. Said answers are hidden, so remember them. Deep cuts score 150. If a right answer is missing from a list, your friend can count it.</div>
    </div></div>`;
    const nm = document.getElementById('name'); nm.oninput = () => { S.name = nm.value.trim(); store.set('name', S.name); };
    document.getElementById('play').onclick = () => { if (!need()) return; if (!S.room) { makeRoom(); share(); } pair(); };
    const inv = document.getElementById('invite'); if (inv) inv.onclick = share;
    document.getElementById('bot').onclick = () => { if (!S.topics.length) return toast('Pick at least one topic'); bot(); };
    document.getElementById('local').onclick = () => { if (!S.topics.length) return toast('Pick at least one topic'); local(); };
    document.getElementById('speed').onclick = (e) => { const i = (e.target.closest('[data-i]') || {dataset: {}}).dataset.i; if (i !== undefined) { S.speed = +i; store.set('speed', S.speed); home(); } };
    document.getElementById('lives').onclick = (e) => { const i = e.target.dataset.i; if (i !== undefined) { S.lives = +i; store.set('lives', S.lives); home(); } };
    document.getElementById('avs').onclick = (e) => { const i = e.target.closest('[data-i]'); if (i) { S.av = +i.dataset.i; store.set('av', S.av); home(); } };
    document.getElementById('layout').onclick = (e) => { const i = e.target.closest('[data-i]'); if (i) { S.layout = i.dataset.i; store.set('layout', S.layout); applyLayout(); home(); } };
    document.getElementById('topics').onclick = (e) => { const el = e.target.closest('.chip'); if (!el) return; const t = el.dataset.t; S.topics = S.topics.includes(t) ? S.topics.filter(x => x !== t) : S.topics.concat(t); store.set('topics', S.topics); el.classList.toggle('on'); };
    document.getElementById('tall').onclick = () => { S.topics = S.topics.length === allTopics.length ? [] : allTopics.slice(); store.set('topics', S.topics); home(); };
    function need() { if (!S.name) { toast('Type your name first'); nm.focus(); return false; } if (!S.topics.length) { toast('Pick at least one topic'); return false; } return true; }
  }
  function lobby() {
    $app.dataset.scr = 'lobby'; $app.className = 'menu';
    $app.innerHTML = `<div class="scroll center"><h1 class="sm">Pop Off</h1>
      <div class="stage"><canvas id="bal" width="36" height="40"></canvas></div>
      <div class="wait">${esc(S.status)}</div>
      <div class="sub">The game starts by itself when you are both here.<br>Room ends in <b>${esc(S.room.slice(-4))}</b>. Your friend's screen must show the same.</div>
      <div class="stack"><button class="primary" id="share">Send link to friend</button><button class="ghost" id="back">Settings</button></div></div>`;
    document.getElementById('back').onclick = leave; document.getElementById('share').onclick = share;
  }
  const hearts = (n) => `<span class="hearts">${n > 0 ? PO.heart(1).repeat(n) : '<span class="out">out</span>'}</span>`;
  function game() {
    const s = S.snap, local = S.mode === 'local', mine = myTurnIn(s);
    if ($app.dataset.scr !== 'game') {
      $app.dataset.scr = 'game'; $app.className = 'game'; ovKey = '';
      $app.innerHTML = `<div class="players" id="g-pl"></div><div class="prompt" id="g-pr"></div>
        <div class="arena">
          <div class="seat top" id="g-s1"></div>
          <div class="mid" id="g-mid"><div class="secs" id="secs"></div><canvas id="bal" width="36" height="40"></canvas><div class="secs"></div></div>
          <div class="seat bot" id="g-s0"></div>
        </div>
        <div class="fb" id="g-fb"></div>
        <div class="entry"><input type="text" id="ans" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"><button class="primary" id="go">Go</button></div><div id="g-ov"></div>`;
      const inp = document.getElementById('ans'); inp.value = S.draft || '';
      const submit = () => { const v = inp.value.trim(); if (!v || !myTurnIn(S.snap)) return; S.draft = v; send({ t: 'ans', text: v }); inp.focus(); };
      inp.oninput = () => { S.draft = inp.value; if (S.mode !== 'local' && myTurnIn(S.snap)) sendTyping(inp.value); };
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
      document.getElementById('go').onclick = submit;
      if (document.body.classList.contains('pc')) inp.focus();
    }
    const $ = (id) => document.getElementById(id), inp = $('ans');
    const pl = (i) => { const p = s.players[i], into = (p.score % s.lifeEvery) / s.lifeEvery; return `<div class="pl p${i} ${s.turn === i && s.phase === 'turn' ? 'turn' : ''}"><div class="nm">${esc(p.name)}${!local && i === S.me ? '<i>you</i>' : ''}</div>${hearts(p.lives)}<div class="sc">${p.score} pts</div><div class="bar"><i style="width:${Math.round(into * 100)}%"></i></div></div>`; };
    $('g-pl').innerHTML = pl(0) + pl(1);
    $('g-pr').innerHTML = `<div class="tp"><span>${esc(s.topic)}</span><span>Round ${s.round}</span><span>${s.used.length} said</span></div><div class="q">${esc(s.q)}</div>`;
    const fb = s.feedback; let h = '';
    if (fb && (local || fb.to === S.me || fb.kind === 'ok')) {
      const who = esc(s.players[fb.to].name);
      if (fb.kind === 'ok') h = '';
      else if (fb.kind === 'used') h = `<span class="m">"${esc(fb.text)}" was already said</span>`;
      else if (fb.kind === 'denied') h = `<span class="m">"${esc(fb.text)}" was not counted</span>`;
      else if (fb.kind === 'bad' && mine) h = `<span class="m">"${esc(fb.text)}" is not on the list<span class="lnk" id="chal">Should count?</span></span>`;
    }
    $('g-fb').innerHTML = h; const ch = $('chal'); if (ch) ch.onclick = () => send({ t: 'chal', text: fb.text });
    if (S.clear) { inp.value = ''; S.clear = false; } if (S.mark) { S.mark = false; try { inp.select(); } catch (e) { } }
    inp.placeholder = mine ? 'Type an answer' : 'Get your answer ready'; $('go').disabled = !mine; $('go').textContent = mine ? 'Go' : 'Wait'; inp.classList.toggle('ready', !mine);
    their(); $('g-mid').className = 'mid ' + (s.phase !== 'turn' ? '' : s.turn === (local ? 0 : S.me) ? 'tome' : 'tothem');
    const key = s.phase + ':' + (s.phase === 'turn' ? '' : s.v) + ':' + S.linked + ':' + S.mode;
    if (key !== ovKey) {
      ovKey = key;
      $('g-ov').innerHTML = (!S.linked && S.mode !== 'local' ? `<div class="overlay"><div class="sheet center"><h2>Paused</h2><div class="sub">${S.mode === 'host' ? 'Your friend dropped out. Waiting for them to come back.' : 'Reconnecting to the game...'}</div><button class="ghost" id="quit">Leave game</button></div></div>` : '') + overlay(s);
      const q = $('quit'); if (q) q.onclick = leave;
      for (const [id, m] of [['yes', { t: 'res', ok: true }], ['nope', { t: 'res', ok: false }], ['next', { t: 'next' }], ['again', { t: 'rematch' }]]) { const b = $(id); if (b) b.onclick = () => send(m); }
      const hm = $('home'); if (hm) hm.onclick = leave;
    }
    paintClock();
  }
  let ovKey = '';
  // The two seats: the other player across from you (top), you at the bottom. Each has a speech bubble.
  function their() {
    const s = S.snap; if (!s || !document.getElementById('g-s0')) return; const local = S.mode === 'local', meI = local ? 0 : S.me, fb = s.feedback;
    for (const i of [0, 1]) {
      const el = document.getElementById(i === meI ? 'g-s0' : 'g-s1'), p = s.players[i], turn = s.phase === 'turn' && s.turn === i; let b = '', cls = '';
      const popped = (s.phase === 'roundEnd' || s.phase === 'over') && s.reveal && s.reveal.loser === i;
      if (popped) { b = '<b>Pop!</b>'; cls = 'pop'; }
      else if (turn && i !== meI && !local && s.typing && s.typing[i]) { b = `<b>${esc(s.typing[i])}</b>`; cls = 'ty'; }
      else if (turn) { b = i === meI && !local ? 'Your turn' : local ? esc(p.name) + ', your turn' : 'thinking...'; cls = 'idle'; }
      else if (fb && fb.kind === 'ok' && fb.to === i) { b = `<b>${esc(fb.text)}</b><em>+${fb.pts}${fb.deep ? ' deep cut' : ''}${fb.life ? ' +1 life' : ''}</em>`; cls = 'said' + (fb.deep ? ' deep' : ''); }
      const html = `<div class="av ${turn ? 'on' : ''} ${popped ? 'hit' : ''}">${PO.avatar(S.avs[i] || 0, i)}</div>${b ? `<div class="bub ${cls} c${i}">${b}</div>` : ''}`;
      if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
    }
  }
  let typT = 0, typH = 0; function sendTyping(v) { clearTimeout(typH); const go = () => { typT = Date.now(); if (S.snap && S.mode !== 'local') send({ t: 'typing', text: v }); }; if (Date.now() - typT > 200) go(); else typH = setTimeout(go, 200); }
  function overlay(s) {
    const local = S.mode === 'local';
    if (s.phase === 'challenge') {
      const by = s.pending.by, judge = 1 - by, iJudge = local || judge === S.me;
      return `<div class="overlay"><div class="sheet center"><h2>Should it count?</h2><div class="sub">${esc(s.players[by].name)} says <b style="color:var(--ink)">"${esc(s.pending.text)}"</b> fits:<br>${esc(s.q)}</div>${iJudge ? `<div class="sub small">${esc(s.players[judge].name)} decides. Clock is stopped.</div><div class="row"><button class="ok" id="yes">Count it</button><button class="no" id="nope">No</button></div>` : `<div class="sub">Waiting for ${esc(s.players[judge].name)} to decide...</div>`}</div></div>`;
    }
    if (s.phase === 'over') {
      const w = s.winner, [a, b] = s.players, row = (l, x, y) => `<tr><td>${l}</td><td class="c0">${esc(x)}</td><td class="c1">${esc(y)}</td></tr>`;
      return `<div class="overlay"><div class="sheet"><h2 class="center" style="color:var(--${w ? 'p1' : 'p0'})">${esc(s.players[w].name)} wins</h2>
        <table>${row('', a.name, b.name)}${row('Points', a.score, b.score)}${row('Answers', a.answers, b.answers)}${row('Lives left', Math.max(0, a.lives), Math.max(0, b.lives))}${row('Best answer', a.best ? a.best.name + ' +' + a.best.pts : '-', b.best ? b.best.name + ' +' + b.best.pts : '-')}${row('Rounds', s.round, '')}</table>
        <div class="row"><button class="primary" id="again">Rematch</button><button class="ghost" id="home">Home</button></div></div></div>`;
    }
    return '';
  }
  function paintClock() {
    const bal = document.getElementById('bal'); if (!bal) return;
    const s = S.snap; if (S.screen !== 'game' || !s) return PO.balloon(bal, .45, 0, false);
    const el = document.getElementById('secs'); if (!el) return;
    let left = s.timeLeft; if (s.phase === 'turn' && S.mode === 'guest' && S.linked) left = Math.max(0, s.timeLeft - (performance.now() - S.snapAt) / 1000);
    if (s.phase === 'roundEnd' || s.phase === 'over') { el.textContent = ''; if (s.reveal && s.reveal.loser >= 0) PO.burst(bal, s.reveal.loser); else PO.balloon(bal, 0, s.turn, false); return; }
    if (s.phase !== 'turn') { el.textContent = ''; PO.balloon(bal, 1 - Math.max(0, left) / s.turnTime, s.turn, false); return; }
    const frac = 1 - Math.max(0, left) / s.turnTime, sec = Math.ceil(Math.max(0, left));
    el.textContent = sec; el.classList.toggle('low', left < 3); PO.balloon(bal, frac, s.turn, left < 3);
    if (sec !== lastSec) { if (sec <= 3 && sec > 0) sfx.tick(); lastSec = sec; }
  }
  (function anim() { paintClock(); requestAnimationFrame(anim); })();

  window.addEventListener('beforeunload', (e) => { if (S.screen === 'game' && S.snap && S.snap.phase !== 'over') { e.preventDefault(); e.returnValue = ''; } });
  PO.debug = S; S.relays = () => links.filter(c => c.connected).length; if (S.room && S.name) pair(); else render();
})();
