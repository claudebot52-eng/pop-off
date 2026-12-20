// POP OFF - screens, online play for up to four devices (message relays), play the computer, same phone.
(function () {
  const PO = window.PO, $app = document.getElementById('app'), ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('popoff_' + k)); return v === null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('popoff_' + k, JSON.stringify(v)); } catch (e) { } } };
  const $ = (id) => document.getElementById(id);
  const SPEEDS = [{ n: 'Relaxed', base: 22, min: 9 }, { n: 'Normal', base: 15, min: 6 }, { n: 'Fast', base: 10, min: 4 }];
  const RULES = [['steal', 'Steal', 'A friend runs out of time: the next player gets 3 seconds to say one for double points'], ['power', 'Power-ups', 'One of each per game: freeze your clock, skip the prompt, peek at what was said'],
    ['streak', 'Streak bonus', 'Three rare answers in a row: +100'], ['sudden', 'Sudden death', 'Everyone on their last life: half the time'], ['pick', 'Loser picks topic', 'Whoever popped chooses the next topic'], ['pics', 'Picture rounds', 'Every fourth round is flags: name the one shown']];
  const EMO = ['😂', '🤡', '⏰', '🔥', '😴', '💀'], LINES = ['Too slow', 'Easy', 'How did you not know that', 'Lucky', 'Yalla, hurry up', 'No way'], PW = { freeze: 'Freeze', skip: 'Skip', peek: 'Peek' };
  const allTopics = PO.topics();

  const S = { screen: 'home', name: store.get('name', ''), av: store.get('av', 0), taunt: store.get('taunt', 'Too slow'), layout: store.get('layout', 'auto'),
    mode: null, host: false, me: 0, game: null, snap: null, linked: false, status: '', draft: '', snapAt: 0, room: '', say: {}, reactOpen: false };
  // Settings for the next game. Online, the most recently changed settings among the players are used.
  S.cfg = Object.assign({ topics: store.get('topics', null) || allTopics.slice(), speed: store.get('speed', 1), lives: store.get('lives', 2), steal: true, power: true, streak: true, sudden: true, pick: true, pics: true }, store.get('cfg', {}));
  S.cfgAt = store.get('cfgAt', 0);
  function cleanCfg(c) {
    c = c && typeof c === 'object' ? c : {}; const t = (Array.isArray(c.topics) ? c.topics : []).filter(x => allTopics.includes(x)), o = { topics: t.length ? t : allTopics.slice(), speed: SPEEDS[c.speed] ? +c.speed : 1, lives: [2, 3, 4, 5].includes(c.lives) ? c.lives : 2 };
    for (const [k] of RULES) o[k] = !!c[k]; return o;
  }
  S.cfg = cleanCfg(S.cfg);
  function setCfg(k, v) { S.cfg[k] = v; S.cfgAt = Date.now(); store.set('cfg', S.cfg); store.set('cfgAt', S.cfgAt); }
  // One permanent private room for the group. It lives in the link (?g=...) and is remembered on the device.
  S.room = (new URLSearchParams(location.search).get('g') || store.get('room', '') || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
  function keepUrl() { try { history.replaceState(null, '', location.pathname + (S.room ? '?g=' + S.room : '')); } catch (e) { } }
  if (S.room) { store.set('room', S.room); keepUrl(); }
  const inviteUrl = () => location.origin + location.pathname + '?g=' + S.room;
  function makeRoom() { const a = new Uint32Array(12); crypto.getRandomValues(a); S.room = Array.from(a, n => ALPHA[n % ALPHA.length]).join(''); store.set('room', S.room); keepUrl(); }
  async function share() { const url = inviteUrl(); try { if (navigator.share) await navigator.share({ title: 'Pop Off', text: 'Our Pop Off game. Open it and we are connected.', url }); else { await navigator.clipboard.writeText(url); toast('Link copied. Send it to your friends.'); } } catch (e) { } }
  function applyLayout() { document.body.classList.toggle('pc', S.layout === 'pc' || (S.layout === 'auto' && innerWidth >= 900)); }
  applyLayout(); addEventListener('resize', applyLayout);
  // Phone keyboard: size the game to the part of the screen that is still visible, so the question stays above the keyboard.
  const vv = window.visualViewport;
  function fit() {
    const h = vv ? vv.height : innerHeight, r = document.documentElement, kb = !document.body.classList.contains('pc') && !!document.getElementById('ans') && h < 560;
    r.style.setProperty('--vh', Math.round(h) + 'px'); r.style.setProperty('--vtop', Math.round(vv ? vv.offsetTop : 0) + 'px');
    if (kb !== document.body.classList.contains('kb')) document.body.classList.toggle('kb', kb);
  }
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  addEventListener('resize', fit); addEventListener('focusin', () => setTimeout(fit, 60)); addEventListener('focusout', () => setTimeout(fit, 60)); fit();

  // ---- sound + buzz
  let ac = null; const actx = () => (ac = ac || new (window.AudioContext || window.webkitAudioContext)());
  function beep(f, d, type, vol) { try { const a = actx(), o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(vol || .12, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + d); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + d); } catch (e) { } }
  function bang(d, vol) { try { const a = actx(), n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0); for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); const src = a.createBufferSource(), g = a.createGain(); g.gain.value = vol; src.buffer = buf; src.connect(g).connect(a.destination); src.start(); } catch (e) { } }
  const sfx = { ok() { beep(660, .09); setTimeout(() => beep(990, .14), 80); }, bad() { beep(160, .18, 'square', .08); }, tick() { beep(1200, .03, 'square', .04); }, life() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .12), i * 90)); },
    pop() { bang(.3, .55); beep(70, .3, 'sawtooth', .2); [[300, 233], [520, 208], [760, 175]].forEach(([t, f]) => setTimeout(() => beep(f, .22, 'square', .06), t)); if (navigator.vibrate) navigator.vibrate([120, 60, 200]); },   // burst, then a sad little tune
    steal() { beep(880, .07, 'square', .07); setTimeout(() => beep(1320, .1, 'square', .07), 70); }, blip() { beep(740, .05, 'triangle', .08); }, power() { beep(392, .08, 'triangle'); setTimeout(() => beep(784, .16, 'triangle'), 80); } };
  function toast(t) { clearTimeout(toast.h); toast.h = setTimeout(() => { const el = document.querySelector('.toast'); if (el) el.remove(); }, 2600); const old = document.querySelector('.toast'); if (old) old.remove(); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); }

  // ---- all-time record, kept on this device: one for the room, one against the computer, one for same-phone games
  const recKey = () => 'rec_' + (S.mode === 'net' ? S.room : S.mode || 'bot');
  const recGet = (k) => Object.assign({ games: 0, wins: {}, run: { name: '', n: 0 }, bestRun: { name: '', n: 0 }, best: null, top: null, pops: {}, seen: [] }, store.get(k, {}));
  function recPop(sn) { const r = recGet(recKey()), nm = sn.players[sn.reveal.loser].name; (r.pops[nm] = r.pops[nm] || {})[sn.topic] = (r.pops[nm][sn.topic] || 0) + 1; store.set(recKey(), r); }
  function recGame(sn) {
    const r = recGet(recKey()); if (r.seen.includes(sn.gid) || sn.winner < 0) return; r.seen = r.seen.concat(sn.gid).slice(-30); r.games++;
    const w = sn.players[sn.winner].name; r.wins[w] = (r.wins[w] || 0) + 1; r.run = r.run.name === w ? { name: w, n: r.run.n + 1 } : { name: w, n: 1 }; if (r.run.n > r.bestRun.n) r.bestRun = r.run;
    for (const p of sn.players) { if (p.best && (!r.best || p.best.pts > r.best.pts)) r.best = { name: p.name, text: p.best.name, pts: p.best.pts }; if (!r.top || p.score > r.top.score) r.top = { name: p.name, score: p.score }; }
    store.set(recKey(), r);
  }
  function recHtml(r, names) {
    if (!r.games) return ''; const ns = [...new Set((names || []).concat(Object.keys(r.wins)))].sort((a, b) => (r.wins[b] || 0) - (r.wins[a] || 0));
    const worst = Object.entries(r.pops).map(([n, t]) => { const e = Object.entries(t).sort((a, b) => b[1] - a[1])[0]; return e && e[1] > 1 ? `${esc(n)}: ${esc(e[0])} (${e[1]})` : ''; }).filter(x => x);
    return `<div class="rec"><div class="tally">${ns.map(n => `<span><b>${r.wins[n] || 0}</b>${esc(n)}</span>`).join('')}</div>
      <div class="sub small">${r.games} game${r.games > 1 ? 's' : ''}${r.bestRun.n > 1 ? `. Longest winning run: ${esc(r.bestRun.name)}, ${r.bestRun.n}` : ''}${r.best ? `. Best answer: ${esc(r.best.text)} +${r.best.pts} (${esc(r.best.name)})` : ''}${r.top ? `. Top score: ${r.top.score} (${esc(r.top.name)})` : ''}${worst.length ? `. Pops most on ${worst.join(', ')}` : ''}.</div></div>`;
  }

  // ---- game control. Whoever owns the Game (the host online, or this device in the other modes) applies actions; the rest send requests.
  const poolOf = (topics) => { const l = PO.DATA.filter(p => topics.includes(p.t)); return l.length ? l : PO.DATA; };
  const owner = () => S.mode !== 'net' || S.host;
  function begin(players, cfg) {
    cfg = cfg || S.cfg; const sp = SPEEDS[cfg.speed] || SPEEDS[1], o = { lives: cfg.lives, maxLives: Math.max(5, cfg.lives + 1), baseTime: sp.base, minTime: sp.min, topics: cfg.topics, picsOn: !!cfg.pics, pics: cfg.pics ? PO.PICS : [] };
    for (const [k] of RULES) if (k !== 'pics') o[k] = !!cfg[k];
    S.game = new PO.Game(players, poolOf(cfg.topics), o); S.game.start(Math.floor(Math.random() * players.length)); S.draft = ''; hat = Date.now(); push();
  }
  const revive = (s) => { try { return PO.Game.load(s, poolOf((s.o && s.o.topics) || allTopics), s.o && s.o.picsOn ? PO.PICS : []); } catch (e) { return null; } };
  let savedV = -1;
  function push() {
    const g = S.game; if (!g) return; const sn = g.snapshot(); if (S.mode === 'net') pubState(sn);
    if (g.gid + g.v !== savedV) { savedV = g.gid + g.v; hat = Date.now(); store.set('live', { mode: S.mode, room: S.room, at: Date.now(), g: g.save() }); }     // so a reload can carry on
    apply(sn);
  }
  function act(m) {                                 // an action by player m.i
    const g = S.game, i = m.i; if (!g || !g.players[i]) return;
    if (m.t === 'typing') { g.typing[i] = String(m.text || '').slice(0, 40); if (S.mode === 'net') pubTick(); their(); return; }
    if (m.t === 'ans') g.answer(i, String(m.text || '')); else if (m.t === 'chal') g.challenge(i, String(m.text || '')); else if (m.t === 'res') g.resolve(i, !!m.ok);
    else if (m.t === 'pow') g.power(i, m.k); else if (m.t === 'choose') g.choose(i, m.topic); else if (m.t === 'rematch') { if (g.phase === 'over') restart(); return; } else return;
    push();
  }
  // Who is acting on this device right now: me online, or whoever's go it is when sharing one phone.
  function actor(sn) {
    if (S.mode !== 'local') return S.me;
    return sn.phase === 'challenge' ? sn.players.findIndex((p, i) => i !== sn.pending.by && p.lives > 0) : sn.phase === 'steal' ? sn.steal.by : sn.phase === 'pick' ? sn.pick.by : sn.turn;
  }
  function send(m) { m.i = actor(S.snap); if (owner()) act(m); else pub('a', { a: m }, 1); }
  const canAnswer = (sn) => { if (!sn) return false; const a = actor(sn); return (sn.phase === 'turn' && sn.turn === a) || (sn.phase === 'steal' && sn.steal.by === a); };
  function apply(sn) {
    const old = S.snap; S.snap = sn; S.snapAt = performance.now();
    if (S.mode === 'net') S.me = sn.players.findIndex(p => p.id === CID);
    if (S.screen !== 'game') { S.screen = 'game'; render(); }
    if (!old || old.gid !== sn.gid || old.v !== sn.v || old.phase !== sn.phase) {
      const fb = sn.feedback, same = old && old.gid === sn.gid, mine = (i) => S.mode === 'local' || i === S.me;
      S.mark = false;
      if (same && sn.v !== old.v && fb && JSON.stringify(fb) !== JSON.stringify(old.feedback)) {
        if (fb.kind === 'ok') { (fb.life || fb.bonus ? sfx.life : sfx.ok)(); if (mine(fb.to)) { S.draft = ''; S.clear = true; } }
        else if (fb.kind === 'power') { if (old.phase === 'turn' && sn.phase === 'turn') sfx.power(); }
        else if (mine(fb.to)) { sfx.bad(); S.mark = true; }
      }
      if (same && old.phase === 'turn' && sn.phase === 'steal') sfx.steal();
      const ended = (p) => p === 'roundEnd' || p === 'over';
      if (same && !ended(old.phase) && ended(sn.phase) && sn.reveal && sn.reveal.loser >= 0) { sfx.pop(); recPop(sn); if (S.mode === 'bot' && sn.reveal.loser === 0 && Math.random() < .5) say('bot', 'emo', EMO[Math.floor(Math.random() * 2)]); }
      if (same && old.phase !== 'over' && sn.phase === 'over') recGame(sn);
      if (!same || old.round !== sn.round || old.q !== sn.q) { S.draft = ''; S.clear = true; }
      render();
      if (S.mode !== 'local' && canAnswer(sn) && !canAnswer(old)) sendTyping(S.draft);       // my go just started: show what I had ready
    } else { their(); paintClock(); }
  }
  let endAt = 0, tickN = 0, lastTick = performance.now(), lastSec = 99;
  setInterval(() => {
    const g = S.game, now = performance.now(), dt = Math.min(1, (now - lastTick) / 1000); lastTick = now;
    if (g && owner() && (S.mode !== 'net' || S.linked)) {
      const v = g.v;
      if (g.phase === 'roundEnd') {
        if (!endAt) endAt = now + 2600;
        else if (now > endAt) { endAt = 0; if (S.mode === 'net') for (const p of present()) g.join({ name: p.name, id: p.id, av: p.av, taunt: p.taunt }); g.nextRound(); }     // anyone who arrived mid-game joins here
      } else endAt = 0;
      if (S.mode === 'net' && g.phase === 'turn' && g.players[g.turn].id !== CID && !present().some(p => p.id === g.players[g.turn].id)) g.pass(g.turn);     // with 3 or more, nobody waits for a player who is away
      g.tick(dt);
      if (g.v !== v) push();
      else { tickN++; if (S.mode === 'net') { if (tickN % 20 === 0) pubState(g.snapshot()); else if (tickN % 5 === 0) pubTick(); } if (S.snap) { S.snap.timeLeft = g.timeLeft; S.snap.frozen = g.frozen; S.snapAt = now; } }
    }
    paintClock();
  }, 100);

  // ---- online
  // Every device talks through public message relays (MQTT over secure WebSocket). Plain web traffic, so it works on
  // mobile data and strict networks. Several relays are used at once. One device is the host and owns the game; it is
  // the first one there (lowest id if several arrive together). If the host goes away another device carries on from
  // its last copy; if two ever host at once, the one whose game moved most recently keeps it.
  const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081'];
  const CID = store.get('cid', '') || (() => { const v = Math.random().toString(36).slice(2, 12); store.set('cid', v); return v; })();
  const SESSION = Math.random().toString(36).slice(2, 8);
  let links = [], peers = {}, outN = 0, inN = {}, hb = 0, netAt = 0, lastState = 0, syncAt = 0, hat = 0, cdAt = 0, cdN = 0, lobbyKey = '', lastGid = '';
  const usedCfg = {};      // settings stamp of each device that the running game already reflects; a newer stamp means that player changed the rules
  const topic = (k) => 'popoff3/' + S.room + '/' + k;
  function pub(k, m, qos) { m.f = CID; m.s = SESSION; m.n = ++outN; const body = JSON.stringify(m); for (const c of links) if (c.connected) { try { c.publish(topic(k), body, { qos: qos || 0 }); } catch (e) { } } }
  const present = () => { const now = performance.now(); return Object.values(peers).filter(p => now - p.seen < 5000).sort((a, b) => a.joined - b.joined); };
  const cdLeft = () => S.host && !S.game && cdAt ? Math.max(1, Math.ceil((cdAt - performance.now()) / 1000)) : 0;
  const hello = () => { if (S.room && links.length) pub('hi', { name: S.name || 'Friend', av: S.av, taunt: S.taunt, cfg: S.cfg, cfgAt: S.cfgAt, h: S.host ? 1 : 0, hat: S.host ? hat : 0, cd: cdLeft() }); };
  const pubState = (sn) => pub('s', { st: sn, hat });
  const pubTick = () => { const g = S.game; if (g) pub('k', { g: g.gid, v: g.v, tl: g.timeLeft, ty: g.typing, fz: g.frozen, hat }); };
  function stopNet() { clearInterval(hb); hb = 0; if (links.length) { pub('bye', {}); const old = links; links = []; setTimeout(() => old.forEach(c => { try { c.end(true); } catch (e) { } }), 150); } peers = {}; netAt = 0; S.host = false; }
  function pair() {
    stopNet(); S.mode = 'net'; S.host = false; S.me = -1; S.linked = false; S.game = null; S.snap = null; S.screen = 'lobby'; S.status = 'Connecting...'; cdAt = 0; lastState = 0; render();
    if (!window.mqtt) { S.status = 'Could not load the connection library. Check the internet and reload.'; render(); return; }
    links = RELAYS.map((u) => {
      const c = mqtt.connect(u, { clientId: 'po' + CID + Math.random().toString(36).slice(2, 8), keepalive: 20, reconnectPeriod: 2000, connectTimeout: 8000, clean: true });
      c.on('connect', () => { c.subscribe(topic('#')); if (!netAt) netAt = performance.now(); hello(); beat(); });
      c.on('message', (t, buf) => { if (links.includes(c)) onMsg(t, buf); }); c.on('error', () => { });
      return c;
    });
    hb = setInterval(beat, 500);
  }
  function beat() {
    if (S.mode !== 'net') return; const now = performance.now(), here = present(), other = here.filter(p => p.host).sort((a, b) => b.hat - a.hat || (a.id < b.id ? -1 : 1))[0];
    if (S.host && other && (other.hat > hat || (other.hat === hat && other.id < CID))) { S.host = false; S.game = null; cdAt = 0; }                 // two hosts: step down
    else if (!S.host && !other && here.length && netAt && now - netAt > 1500 && here.every(p => p.id > CID)) takeOver(here);
    if (!S.host && S.snap && S.snap.gid !== lastGid) { lastGid = S.snap.gid; here.forEach(p => { usedCfg[p.id] = p.cfgAt; }); }   // a new game reflects everyone's settings
    const chg = S.host && S.game ? here.find(p => p.cfgAt > (usedCfg[p.id] || 0)) : null;
    if (chg) { toast(chg.name + ' changed the settings. New game.'); startNet(); }                    // someone went back, changed the rules and returned
    if (S.host && !S.game) {                         // lobby: start by itself a few seconds after the last arrival
      if (!here.length) cdAt = 0; else { if (here.length !== cdN || !cdAt) { cdN = here.length; cdAt = now + 3000; } if (now >= cdAt) { cdAt = 0; startNet(); } }
    }
    const linked = S.host ? here.length > 0 : now - lastState < 5000;
    if (linked !== S.linked) { S.linked = linked; if (!linked && S.screen === 'game') toast(S.host ? 'Everyone else dropped out. Game paused.' : 'Lost the game. Reconnecting...'); if (S.screen === 'game') render(); }
    if (now - (beat.at || 0) > 900) { beat.at = now; hello(); }
    if (S.screen === 'lobby') {
      const up = links.some(c => c.connected), cd = S.host ? cdLeft() : (other && other.cd) || 0;
      S.status = !up ? 'Connecting... check your internet.' : !here.length ? 'Waiting for a friend to open the game...' : cd ? 'Starting in ' + cd : 'Connected. Starting...';
      const key = S.status + here.map(p => p.id + p.name + p.av).join(); if (key !== lobbyKey) { lobbyKey = key; render(); }
    }
  }
  function takeOver(here) {
    S.host = true; hat = 0; let g = null;
    if (S.snap && S.snap.players) g = revive(S.snap);                                              // carry on from the copy I was watching
    else { const sv = store.get('live', null); if (sv && sv.mode === 'net' && sv.room === S.room && Date.now() - sv.at < 30 * 60e3 && sv.g && sv.g.phase !== 'over' && here.some(p => sv.g.players.some(q => q.id === p.id))) g = revive(sv.g); }   // or from before I reloaded
    if (g) { S.game = g; hat = Date.now(); S.linked = true; push(); } else { S.game = null; cdAt = 0; }
    hello();
  }
  function startNet() {
    const here = present().slice(0, 3), all = [{ name: S.name || 'Host', id: CID, av: S.av, taunt: S.taunt, cfg: S.cfg, cfgAt: S.cfgAt }].concat(here);
    const cfg = all.slice().sort((a, b) => (b.cfgAt || 0) - (a.cfgAt || 0))[0].cfg || S.cfg;
    here.forEach(p => { usedCfg[p.id] = p.cfgAt; });
    S.linked = true; begin(all.map(p => ({ name: p.name, id: p.id, av: p.av, taunt: p.taunt })), cfg); hello();
  }
  function onMsg(t, buf) {
    let m; try { m = JSON.parse(buf.toString()); } catch (e) { return; }
    if (!m || m.f === CID || !m.f) return; const k = m.f + m.s; if (m.n <= (inN[k] || 0)) return; inN[k] = m.n;          // each relay delivers a copy
    const kind = t.slice(t.lastIndexOf('/') + 1), now = performance.now(), g = S.game;
    if (kind === 'hi') {
      const o = peers[m.f], back = !o || now - o.seen > 5000;
      peers[m.f] = { id: m.f, name: String(m.name || 'Friend').slice(0, 16), av: (+m.av || 0) % 4, taunt: String(m.taunt || '').slice(0, 40), cfg: cleanCfg(m.cfg), cfgAt: +m.cfgAt || 0, host: !!m.h, hat: +m.hat || 0, cd: +m.cd || 0, seen: now, joined: o ? o.joined : now };
      if (!(m.f in usedCfg)) usedCfg[m.f] = peers[m.f].cfgAt;
      if (back) { if (S.screen === 'game' && o) toast(peers[m.f].name + ' is back'); hello(); beat(); if (S.host && g) pubState(g.snapshot()); }
    } else if (kind === 'bye') {
      const o = peers[m.f]; delete peers[m.f]; if (o && S.screen === 'game') toast(o.name + ' left');
      if (S.host && g) { const i = g.players.findIndex(p => p.id === m.f); if (i >= 0 && g.alive().length > 2) { g.drop(i); push(); } }
      beat();
    } else if (kind === 'b') { if (peers[m.f]) say(m.f, m.k === 'emo' ? 'emo' : 'say', String(m.v || '').slice(0, 40), true); }
    else if (kind === 's') {
      if (!m.st || !Array.isArray(m.st.players)) return;
      if (S.host) { if (!(m.hat > hat || (m.hat === hat && m.f < CID))) return; S.host = false; S.game = null; cdAt = 0; }
      lastState = now; if (peers[m.f]) { peers[m.f].host = true; peers[m.f].hat = +m.hat || 0; } if (!S.linked) { S.linked = true; if (S.screen === 'game') setTimeout(render, 0); } apply(m.st);
    } else if (kind === 'k') {
      if (S.host) return; const sn = S.snap;
      if (sn && sn.gid === m.g && sn.v === m.v) { lastState = now; sn.timeLeft = m.tl; sn.typing = m.ty || []; sn.frozen = m.fz; S.snapAt = now; their(); }
      else if (now - syncAt > 800) { syncAt = now; pub('a', { a: { t: 'sync' } }); }
    } else if (kind === 'a' && S.host && g && m.a) {
      if (m.a.t === 'sync') return pubState(g.snapshot());
      const i = g.players.findIndex(p => p.id === m.f); if (i < 0 || !['ans', 'chal', 'res', 'rematch', 'typing', 'pow', 'choose'].includes(m.a.t)) return;
      if (peers[m.f]) peers[m.f].seen = now; m.a.i = i; act(m.a);
    }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && links.length) { hello(); beat(); } });   // back from a locked phone

  // ---- banter: quick reactions and one-liners, shown at your seat on every screen
  function myId() { const s = S.snap; if (!s) return null; const a = S.mode === 'net' ? S.me : S.mode === 'local' ? actor(s) : 0; return s.players[a] ? s.players[a].id : null; }
  function say(id, k, v, remote) { if (!id || !v) return; const d = k === 'emo' ? 2400 : 4200; S.say[id] = { k, v, until: performance.now() + d }; if (remote || id === 'bot') sfx.blip(); their(); setTimeout(their, d + 60); }
  function banter(k, v) { v = String(v).trim().slice(0, 40); if (!v) return; say(myId(), k, v); if (S.mode === 'net') pub('b', { k, v }); S.reactOpen = false; tools(); }

  // ---- play the computer: a stand-in second player, to try the game alone
  let plan = null;
  function bot() { stopNet(); S.mode = 'bot'; S.me = 0; S.linked = true; plan = null; begin([{ name: S.name || 'You', id: 'me', av: S.av, taunt: S.taunt }, { name: 'Claude', id: 'bot', av: (S.av + 1) % 4, taunt: LINES[Math.floor(Math.random() * LINES.length)] }]); }
  setInterval(() => {
    const g = S.game; if (S.mode !== 'bot' || !g) return; const now = performance.now(), wait = (kind, ms, fn) => { if (!plan || plan.kind !== kind) plan = { kind, at: now + ms }; else if (now > plan.at) { plan = null; fn(); } };
    if (g.phase === 'challenge') { if (g.pending.by === 0) wait('judge', 1400, () => act({ t: 'res', i: 1, ok: true })); return; }
    if (g.phase === 'pick') { if (g.pick.by === 1) wait('pick', 1500, () => act({ t: 'choose', i: 1, topic: g.pick.options[Math.floor(Math.random() * g.pick.options.length)] })); return; }
    const stealing = g.phase === 'steal' && g.steal.by === 1;
    if (!stealing && !(g.phase === 'turn' && g.turn === 1)) { if (plan && plan.kind === 'ans') plan = null; return; }
    const key = g.phase + g.round + ':' + g.used.length + ':' + g.q + (g.target ? g.target.name : '');
    if (!plan || plan.key !== key) {
      const list = PO.compile(g.prompt), open = list.filter(e => g.target ? e.name === g.target.name : !g.used.some(u => u.name === e.name));
      // it knows the common ones, fewer of the rare ones, almost none of the deep cuts; now and then it blanks
      const known = open.filter(e => { const h = [...(g.round + e.name)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1000, 7) / 1000; return h < (e.deep ? .04 : .95 - (e.pts - 25) / 75 * .6); });
      const pick = known.length && Math.random() > (stealing ? .45 : .06) ? known[Math.floor(Math.pow(Math.random(), 1.6) * known.length)] : null;
      plan = { kind: 'ans', key, text: pick ? pick.name.toLowerCase() : '', per: stealing ? 60 : 110, start: now + (stealing ? 350 : Math.min(g.turnTime * 450, 900 + Math.random() * 3200)), n: 0 };
    }
    if (!plan.text || now < plan.start) return;
    const n = Math.min(plan.text.length, Math.floor((now - plan.start) / plan.per) + 1);
    if (n !== plan.n) { plan.n = n; g.typing[1] = plan.text.slice(0, n); their(); }
    if (n >= plan.text.length && now - plan.start > plan.text.length * plan.per + 300) { const t = plan.text; plan = null; g.typing[1] = ''; act({ t: 'ans', i: 1, text: t }); }
  }, 100);
  function local() { stopNet(); S.mode = 'local'; S.me = 0; S.linked = true; begin([{ name: S.name || 'Player 1', id: 'p0', av: S.av }, { name: 'Player 2', id: 'p1', av: (S.av + 1) % 4 }]); }
  function restart() { if (S.mode === 'net') { if (S.host) startNet(); } else if (S.mode === 'bot') bot(); else local(); }
  function resume() { const sv = store.get('live', null), g = sv && revive(sv.g); if (!g) return toast('That game is gone'); stopNet(); S.mode = sv.mode; S.me = 0; S.linked = true; plan = null; S.game = g; push(); }
  const liveSolo = () => { const sv = store.get('live', null); return sv && (sv.mode === 'bot' || sv.mode === 'local') && sv.g && sv.g.phase !== 'over' && Date.now() - sv.at < 6 * 3600e3 ? sv : null; };
  function leave() { stopNet(); store.set('live', null); S.game = S.snap = null; S.mode = null; S.linked = false; S.screen = 'home'; S.say = {}; S.reactOpen = false; keepUrl(); render(); }

  // ---- rendering
  function render() { if (S.screen === 'home') return home(); if (S.screen === 'lobby') return lobby(); if (S.screen === 'game' && S.snap) return game(); }
  function home() {
    $app.dataset.scr = 'home'; $app.className = 'menu'; const sv = liveSolo(), rr = S.room ? recHtml(recGet('rec_' + S.room)) : '', rb = recHtml(recGet('rec_bot'));
    $app.innerHTML = `<div class="scroll">
      <h1>Pop Off</h1>
      <div class="sub">Take turns naming answers. No repeats. The rarer the answer, the more it scores. If the balloon pops on your turn, you lose a life.</div>
      <div class="panel"><label>Your name</label><input type="text" id="name" maxlength="16" placeholder="Name" value="${esc(S.name)}" autocomplete="off">
      <label>Your player</label><div class="avs" id="avs">${[0, 1, 2, 3].map(i => `<div data-i="${i}" class="${i === S.av ? 'on' : ''}">${PO.avatar(i, 0)}</div>`).join('')}</div>
      <label>Your line when a friend pops</label><input type="text" id="taunt" maxlength="40" placeholder="Too slow" value="${esc(S.taunt)}" autocomplete="off">
      <div class="stack" style="margin-top:16px">
        ${sv ? `<button class="primary" id="resume">Continue your game</button>` : ''}
        <button class="${sv ? 'ghost' : 'primary'}" id="play">${S.room ? 'Play with friends' : 'Invite friends and play'}</button>
        ${S.room ? '<button class="ghost" id="invite">Send our link again</button>' : ''}
        <div class="row"><button class="ghost" id="bot">Play the computer</button><button class="ghost" id="local">Same phone</button></div>
      </div>
      <div class="sub small">${S.room ? 'Your group shares one private link, up to 4 players. Open the game and you are connected. No codes.' : 'You send one private link, once, to up to 3 friends. After that you all just open the game.'}</div>
      ${rr || rb ? `<label>Record</label>${rr ? `<div class="sub small">With friends</div>${rr}` : ''}${rb ? `<div class="sub small">Against the computer</div>${rb}` : ''}` : ''}
      </div><div class="panel">
      <label>Speed</label><div class="seg" id="speed">${SPEEDS.map((s, i) => `<div data-i="${i}" class="${i === S.cfg.speed ? 'on' : ''}">${s.n}<small>${s.base} seconds</small></div>`).join('')}</div>
      <label>Lives</label><div class="seg" id="lives">${[2, 3, 4, 5].map(n => `<div data-i="${n}" class="${n === S.cfg.lives ? 'on' : ''}">${n}</div>`).join('')}</div>
      <label>Rules</label><div class="togs" id="rules">${RULES.map(([k, n, d]) => `<div class="tog ${S.cfg[k] ? 'on' : ''}" data-k="${k}" role="switch" aria-checked="${!!S.cfg[k]}" tabindex="0"><div><b>${n}</b><small>${d}</small></div><i>${S.cfg[k] ? 'On' : 'Off'}</i></div>`).join('')}</div>
      <label>Screen</label><div class="seg" id="layout">${[['auto', 'Auto'], ['phone', 'Phone'], ['pc', 'PC']].map(([k, n]) => `<div data-i="${k}" class="${k === S.layout ? 'on' : ''}">${n}</div>`).join('')}</div>
      <label>Topics <span id="tall" class="linkish">all / none</span></label>
      <div class="chips" id="topics">${allTopics.map(t => `<div class="chip ${S.cfg.topics.includes(t) ? 'on' : ''}" data-t="${esc(t)}">${esc(t)} <span class="dim">${PO.DATA.filter(p => p.t === t).length}</span></div>`).join('')}</div>
      <div class="sub small">${PO.DATA.length} prompts. Online, the settings of whoever changed theirs last are used. Spelling can be a couple of letters off. Said answers are hidden, so remember them. Deep cuts score 150. If a right answer is missing from a list, a friend can count it.</div>
    </div></div>`;
    const nm = $('name'); nm.oninput = () => { S.name = nm.value.trim(); store.set('name', S.name); };
    const tn = $('taunt'); tn.oninput = () => { S.taunt = tn.value.trim(); store.set('taunt', S.taunt); };
    const pickOf = (id, fn) => { $(id).onclick = (e) => { const el = e.target.closest('[data-i]'); if (el) { fn(el.dataset.i); home(); } }; };
    $('play').onclick = () => { if (!need()) return; if (!S.room) { makeRoom(); share(); } pair(); };
    if ($('invite')) $('invite').onclick = share; if ($('resume')) $('resume').onclick = resume;
    $('bot').onclick = () => { if (need(1)) bot(); }; $('local').onclick = () => { if (need(1)) local(); };
    pickOf('speed', (i) => setCfg('speed', +i)); pickOf('lives', (i) => setCfg('lives', +i)); pickOf('avs', (i) => { S.av = +i; store.set('av', S.av); }); pickOf('layout', (i) => { S.layout = i; store.set('layout', i); applyLayout(); });
    const flip = (e) => { const el = e.target.closest('.tog'); if (!el || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); const k = el.dataset.k; setCfg(k, !S.cfg[k]); el.classList.toggle('on', S.cfg[k]); el.setAttribute('aria-checked', S.cfg[k]); el.querySelector('i').textContent = S.cfg[k] ? 'On' : 'Off'; };
    $('rules').onclick = flip; $('rules').onkeydown = flip;
    $('topics').onclick = (e) => { const el = e.target.closest('.chip'); if (!el) return; const t = el.dataset.t; setCfg('topics', S.cfg.topics.includes(t) ? S.cfg.topics.filter(x => x !== t) : S.cfg.topics.concat(t)); el.classList.toggle('on'); };
    $('tall').onclick = () => { setCfg('topics', S.cfg.topics.length === allTopics.length ? [] : allTopics.slice()); home(); };
    function need(solo) { if (!solo && !S.name) { toast('Type your name first'); nm.focus(); return false; } if (!S.cfg.topics.length) { toast('Pick at least one topic'); return false; } return true; }
  }
  function lobby() {
    $app.dataset.scr = 'lobby'; $app.className = 'menu'; const here = present();
    $app.innerHTML = `<div class="scroll center"><h1 class="sm">Pop Off</h1>
      <div class="roster"><div><div class="av on">${PO.avatar(S.av, 0)}</div><span>${esc(S.name || 'You')}</span></div>${here.slice(0, 3).map((p, i) => `<div><div class="av on">${PO.avatar(p.av, i + 1)}</div><span>${esc(p.name)}</span></div>`).join('')}</div>
      <div class="wait">${esc(S.status)}</div>
      <div class="sub">The game starts by itself when you are all here. Up to 4 players.<br>Room ends in <b>${esc(S.room.slice(-4))}</b>. Every screen must show the same.</div>
      <div class="stack"><button class="primary" id="share">Send link to friends</button><button class="ghost" id="back">Settings</button></div></div>`;
    $('back').onclick = leave; $('share').onclick = share;
  }
  const hearts = (n) => `<span class="hearts">${n > 0 ? PO.heart(1).repeat(n) : '<span class="out">out</span>'}</span>`;
  let ovKey = '';
  function game() {
    const s = S.snap, local = S.mode === 'local', mine = canAnswer(s), a = actor(s);
    if ($app.dataset.scr !== 'game') {
      $app.dataset.scr = 'game'; $app.className = 'game'; ovKey = '';
      $app.innerHTML = `<div class="players" id="g-pl"></div><div class="prompt" id="g-pr"></div>
        <div class="arena">
          <div class="seats" id="g-top"></div>
          <div class="mid" id="g-mid"><div class="secs" id="secs"></div><canvas id="bal" width="36" height="40"></canvas><div class="side" id="g-side"></div></div>
          <div class="seats mine" id="g-bot"></div>
        </div>
        <div class="fb" id="g-fb"></div><div class="tools" id="g-tools"></div>
        <div class="entry"><input type="text" id="ans" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"><button class="primary" id="go">Go</button></div><div id="g-ov"></div>`;
      const inp = $('ans'); inp.value = S.draft || '';
      const submit = () => { const v = inp.value.trim(); if (!v || !canAnswer(S.snap)) return; S.draft = v; send({ t: 'ans', text: v }); inp.focus(); };
      inp.oninput = () => { S.draft = inp.value; if (S.mode !== 'local' && canAnswer(S.snap)) sendTyping(inp.value); };
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
      $('go').onclick = submit;
      $('g-tools').onclick = (e) => {
        const b = e.target.closest('[data-pw],[data-e],[data-l],#react,#sayb,#quit2'); if (!b) return;
        if (b.dataset.pw) send({ t: 'pow', k: b.dataset.pw }); else if (b.dataset.e) banter('emo', b.dataset.e); else if (b.dataset.l) banter('say', LINES[+b.dataset.l]);
        else if (b.id === 'react') { S.reactOpen = !S.reactOpen; tools(); } else if (b.id === 'sayb') banter('say', $('sayt').value); else if (b.id === 'quit2' && confirm('Leave this game?')) leave();
      };
      $('g-tools').onkeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'sayt') { e.preventDefault(); banter('say', e.target.value); } };
      if (document.body.classList.contains('pc')) inp.focus();
    }
    const inp = $('ans'), n = s.players.length;
    const pl = (p, i) => { const into = (p.score % s.lifeEvery) / s.lifeEvery, on = (s.phase === 'turn' && s.turn === i) || (s.phase === 'steal' && s.steal.by === i);
      return `<div class="pl p${i} ${on ? 'turn' : ''} ${p.lives <= 0 ? 'dead' : ''}"><div class="nm">${esc(p.name)}${!local && i === S.me ? '<i>you</i>' : ''}</div>${hearts(p.lives)}<div class="sc">${p.score} pts${s.o.streak && p.streak ? `<em>${p.streak}/3</em>` : ''}</div><div class="bar"><i style="width:${Math.round(into * 100)}%"></i></div></div>`; };
    $('g-pl').className = 'players' + (n > 2 ? ' many' : ''); $('g-pl').innerHTML = s.players.map(pl).join('');
    const flag = s.pic && s.target && /^[a-z]{2}$/.test(s.target.code || '') ? `<img class="flag" src="img/flags/${s.target.code}.png" alt="Flag to name">` : '';
    const prHtml = `<div class="tp"><span>${esc(s.topic)}</span><span>Round ${s.round}</span><span>${s.used.length} said</span></div><div class="q ${flag ? 'pic' : ''}"><span>${flag && ['roundEnd', 'over', 'pick'].includes(s.phase) ? `It was <b class="was">${esc(s.target.name)}</b>` : esc(s.q)}</span>${flag}</div>`;
    if ($('g-pr').dataset.h !== prHtml) { $('g-pr').dataset.h = prHtml; $('g-pr').innerHTML = prHtml; }
    $('g-side').innerHTML = s.phase === 'steal' ? '<b class="hot">Steal!</b>' : s.phase === 'turn' && s.frozen > 0 ? '<b class="ice">Frozen</b>' : s.sudden && s.phase === 'turn' ? '<b class="hot">Sudden death</b>' : '';
    const fb = s.feedback, forMe = fb && (local || fb.to === S.me); let h = '';
    if (s.peek && s.phase === 'turn' && (local || s.peek.by === S.me)) h = `<div class="peek"><b>Said so far</b>${s.used.map(u => `<span class="c${u.by}">${esc(u.name)}</span>`).join('') || '<span>nothing yet</span>'}</div>`;
    else if (fb && fb.kind === 'power') h = `<span class="m info">${esc(s.players[fb.to].name)} used ${PW[fb.text] || ''}${fb.text === 'skip' ? ': new prompt' : fb.text === 'freeze' ? ': clock stopped' : ''}</span>`;
    else if (fb && forMe && fb.kind === 'used') h = `<span class="m">"${esc(fb.text)}" was already said</span>`;
    else if (fb && forMe && fb.kind === 'denied') h = `<span class="m">"${esc(fb.text)}" was not counted</span>`;
    else if (fb && forMe && fb.kind === 'bad' && mine) h = `<span class="m">"${esc(fb.text)}" is ${s.pic ? 'not it' : 'not on the list'}${s.phase === 'turn' && !s.pic ? '<span class="lnk" id="chal">Should count?</span>' : ''}</span>`;
    else if (S.mode === 'net' && S.me < 0) h = `<span class="m info">${n >= 4 ? 'This game is full. You are watching.' : 'You join at the next round.'}</span>`;
    $('g-fb').innerHTML = h; const ch = $('chal'); if (ch) ch.onclick = () => send({ t: 'chal', text: fb.text });
    if (S.clear) { inp.value = ''; S.clear = false; } if (S.mark) { S.mark = false; try { inp.select(); } catch (e) { } }
    const stealing = mine && s.phase === 'steal';
    inp.placeholder = stealing ? 'Steal it for double points' : mine ? (s.pic ? 'Name the flag' : 'Type an answer') : 'Get your answer ready'; $('go').disabled = !mine; $('go').textContent = stealing ? 'Steal' : mine ? 'Go' : 'Wait'; inp.classList.toggle('ready', !mine);
    their(); tools(); $('g-mid').className = 'mid ' + (s.phase !== 'turn' && s.phase !== 'steal' ? '' : mine && !local ? 'tome' : local ? (a === 0 ? 'tome' : 'tothem') : 'tothem');
    const key = s.gid + s.phase + ':' + (s.phase === 'turn' || s.phase === 'steal' ? '' : s.v) + ':' + S.linked + ':' + S.mode + S.me;
    if (key !== ovKey) {
      ovKey = key;
      $('g-ov').innerHTML = (!S.linked && S.mode === 'net' ? `<div class="overlay"><div class="sheet center"><h2>Paused</h2><div class="sub">${S.host ? 'Everyone else dropped out. Waiting for them to come back.' : 'Reconnecting to the game...'}</div><button class="ghost" id="quit">Leave game</button></div></div>` : '') + overlay(s);
      if ($('quit')) $('quit').onclick = leave; if ($('home')) $('home').onclick = leave;
      for (const [id, m] of [['yes', { t: 'res', ok: true }], ['nope', { t: 'res', ok: false }], ['again', { t: 'rematch' }]]) { const b = $(id); if (b) b.onclick = () => send(m); }
      document.querySelectorAll('#g-ov [data-topic]').forEach(b => { b.onclick = () => send({ t: 'choose', topic: b.dataset.topic }); });
    }
    paintClock();
  }
  // Power-ups on the left, reactions on the right.
  function tools() {
    const el = $('g-tools'), s = S.snap; if (!el || !s) return; const a = actor(s), p = s.players[a], myGo = s.phase === 'turn' && s.turn === a;
    let h = '<div class="pws">' + (s.o.power && p ? Object.keys(PW).map(k => `<button class="pw ${p.pw[k] ? '' : 'spent'}" data-pw="${k}" ${myGo && p.pw[k] ? '' : 'disabled'}>${PW[k]}</button>`).join('') : '') + '</div>';
    h += `<div class="pws">${p ? `<button class="pw ${S.reactOpen ? 'open' : ''}" id="react" aria-expanded="${S.reactOpen}">React</button>` : ''}<button class="pw quit" id="quit2" aria-label="Leave game">Quit</button></div>`;
    if (S.reactOpen && p) h += `<div class="rx"><div class="emos">${EMO.map(e => `<button data-e="${e}">${e}</button>`).join('')}</div><div class="lines">${LINES.map((l, i) => `<button data-l="${i}">${l}</button>`).join('')}</div><div class="row"><input type="text" id="sayt" maxlength="40" placeholder="Say something" autocomplete="off"><button id="sayb">Say</button></div></div>`;
    if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  }
  // The seats: everyone else across from you (top), you at the bottom. Each has a speech bubble.
  function their() {
    const s = S.snap, top = $('g-top'); if (!s || !top) return; const local = S.mode === 'local', meI = local ? 0 : S.me, fb = s.feedback, now = performance.now();
    const ended = s.phase === 'roundEnd' || s.phase === 'over', loser = ended && s.reveal ? s.reveal.loser : -1, others = s.players.map((p, i) => i).filter(i => i !== meI), multi = others.length > 1;
    const bubble = (i) => {
      const p = s.players[i], sy = S.say[p.id], go = (s.phase === 'turn' && s.turn === i) || (s.phase === 'steal' && s.steal.by === i), steal = s.phase === 'steal';
      const said = fb && fb.kind === 'ok' && fb.to === i ? [`<b>${esc(fb.text)}</b><em>+${fb.pts}${fb.steal ? ' steal' : ''}${fb.deep ? ' deep cut' : ''}${fb.bonus ? ' +' + fb.bonus + ' streak' : ''}${fb.life ? ' +1 life' : ''}</em>`, 'said' + (fb.deep || fb.steal || fb.bonus ? ' deep' : '')] : null;
      if (sy && sy.k === 'say' && sy.until > now) return [esc(sy.v), 'talk'];
      if (loser === i) return ['<b>Pop!</b>', 'pop'];
      if (loser >= 0 && said && fb.steal) return said;
      if (loser >= 0 && p.lives > 0 && p.taunt) return [esc(p.taunt), 'talk'];
      if (go && i !== meI && !local && s.typing && s.typing[i]) return [`<b>${esc(s.typing[i])}</b>`, 'ty'];
      if (go) return [local ? esc(p.name) + (steal ? ', steal it!' : ', your turn') : i === meI ? (steal ? 'Steal it!' : 'Your turn') : steal ? 'stealing...' : 'thinking...', 'idle'];
      if (s.phase === 'pick' && s.pick.by === i) return ['picking a topic...', 'idle'];
      return said || ['', ''];
    };
    const seat = (i) => {
      const p = s.players[i], [b, cls] = bubble(i), sy = S.say[p.id], on = (s.phase === 'turn' && s.turn === i) || (s.phase === 'steal' && s.steal.by === i);
      return `<div class="seat ${p.lives <= 0 ? 'dead' : ''}"><div class="av ${on ? 'on' : ''} ${loser === i ? 'hit' : ''}">${PO.avatar(p.av || 0, i)}${sy && sy.k === 'emo' && sy.until > now ? `<div class="emo">${esc(sy.v)}</div>` : ''}</div>${multi && i !== meI ? `<div class="snm c${i}">${esc(p.name)}</div>` : ''}${b ? `<div class="bub ${cls} c${i}">${b}</div>` : ''}</div>`;
    };
    const set = (el, html, cls) => { if (el.dataset.h !== cls + html) { el.dataset.h = cls + html; el.className = cls; el.innerHTML = html; } };
    set(top, others.map(seat).join(''), 'seats' + (multi ? ' multi' : '')); set($('g-bot'), meI >= 0 && s.players[meI] ? seat(meI) : '', 'seats mine');
  }
  let typT = 0, typH = 0; function sendTyping(v) { clearTimeout(typH); const go = () => { typT = Date.now(); if (S.snap && S.mode !== 'local' && S.me >= 0) send({ t: 'typing', text: v }); }; if (Date.now() - typT > 200) go(); else typH = setTimeout(go, 200); }
  function overlay(s) {
    const local = S.mode === 'local', me = s.players[S.me];
    if (s.phase === 'challenge') {
      const by = s.pending.by, iJudge = local || (S.me >= 0 && S.me !== by && me && me.lives > 0);
      return `<div class="overlay"><div class="sheet center"><h2>Should it count?</h2><div class="sub">${esc(s.players[by].name)} says <b style="color:var(--cream)">"${esc(s.pending.text)}"</b> fits:<br>${esc(s.q)}</div>${iJudge ? `<div class="sub small">You decide. Clock is stopped.</div><div class="row"><button class="ok" id="yes">Count it</button><button class="no" id="nope">No</button></div>` : `<div class="sub">Waiting for the others to decide...</div>`}</div></div>`;
    }
    if (s.phase === 'pick') {
      const by = s.pick.by, mine = local || by === S.me;
      return `<div class="overlay"><div class="sheet center"><h2>${mine ? (local ? esc(s.players[by].name) + ', pick' : 'Pick') + ' the next topic' : esc(s.players[by].name) + ' is picking'}</h2>${mine ? `<div class="sub small">You popped, so you choose. 10 seconds.</div><div class="stack">${s.pick.options.map(t => `<button class="ghost" data-topic="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : `<div class="sub">Whoever pops chooses the next topic.</div>`}</div></div>`;
    }
    if (s.phase === 'over') {
      const w = s.winner, ps = s.players, row = (l, f) => `<tr><td>${l}</td>${ps.map((p, i) => `<td class="c${i}">${esc(f(p))}</td>`).join('')}</tr>`, rec = recHtml(recGet(recKey()), ps.map(p => p.name));
      return `<div class="overlay"><div class="sheet"><h2 class="center" style="color:var(--p${w < 0 ? 0 : w})">${w < 0 ? 'Nobody wins' : esc(ps[w].name) + ' wins'}</h2>
        <table class="n${ps.length}">${row('', p => p.name)}${row('Points', p => p.score)}${row('Answers', p => p.answers)}${row('Lives left', p => Math.max(0, p.lives))}${row('Best answer', p => p.best ? p.best.name + ' +' + p.best.pts : '-')}</table>
        ${rec ? `<div class="sub small">All time, ${s.round} round${s.round > 1 ? 's' : ''} this game</div>${rec}` : ''}
        <div class="row"><button class="primary" id="again">Rematch</button><button class="ghost" id="home">Home</button></div></div></div>`;
    }
    return '';
  }
  function paintClock() {
    const bal = $('bal'); if (!bal) return;
    const s = S.snap; if (S.screen !== 'game' || !s) return;
    const el = $('secs'); if (!el) return; const run = s.phase === 'turn' || s.phase === 'steal', who = s.phase === 'steal' ? s.steal.from : s.turn;
    let left = s.timeLeft; if (run && !owner() && S.linked && !(s.frozen > 0)) left = Math.max(0, s.timeLeft - (performance.now() - S.snapAt) / 1000);
    if (s.phase === 'roundEnd' || s.phase === 'over') { el.textContent = ''; if (s.reveal && s.reveal.loser >= 0) PO.burst(bal, s.reveal.loser); else PO.balloon(bal, 0, s.turn, false); return; }
    if (!run) { el.textContent = ''; PO.balloon(bal, .5, who, false); return; }
    const frac = s.phase === 'steal' ? 1 : 1 - Math.max(0, left) / s.turnTime, sec = Math.ceil(Math.max(0, left));
    el.textContent = sec; el.classList.toggle('low', left < 3 || s.phase === 'steal'); el.classList.toggle('ice', s.frozen > 0); PO.balloon(bal, frac, who, left < 3 || s.phase === 'steal');
    if (sec !== lastSec) { if (sec <= 3 && sec > 0) sfx.tick(); lastSec = sec; }
  }
  (function anim() { paintClock(); requestAnimationFrame(anim); })();

  PO.debug = S; S.relays = () => links.filter(c => c.connected).length; S.cid = CID; S.peers = () => present(); S.push = push;
  const sv0 = liveSolo(); if (sv0 && Date.now() - sv0.at < 10 * 60e3) resume(); else if (S.room && S.name) pair(); else render();
})();
