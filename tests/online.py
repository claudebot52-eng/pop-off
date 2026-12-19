# Up to five simulated phones over the real relays: python tests/online.py <outdir> [url]
import sys, time
from playwright.sync_api import sync_playwright
out = sys.argv[1]; URL = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8766/index.html"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page():
        pg = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); return pg
    A, B = page(), page(); live = [A, B]
    ingame = lambda pgs, t=40000: [pg.wait_for_function("PO.debug.screen === 'game' && PO.debug.linked && PO.debug.me >= 0", timeout=t) for pg in pgs]
    host = lambda: next(pg for pg in live if pg.evaluate("PO.debug.host"))
    hv = lambda js: host().evaluate(js)
    def settle(js, t=8000):
        try: [pg.wait_for_function(js, timeout=t) for pg in live]
        except Exception: print("STUCK waiting for", js, [pg.evaluate("JSON.stringify([PO.debug.host, PO.debug.linked, PO.debug.me, PO.debug.snap && [PO.debug.snap.gid, PO.debug.snap.v, PO.debug.snap.phase, PO.debug.snap.turn, PO.debug.snap.round, PO.debug.snap.q, PO.debug.snap.feedback], PO.debug.peers().map(p => p.name + (p.host ? '*' : ''))])") for pg in live]); raise
    def whose(): return next(pg for pg in live if pg.evaluate("PO.debug.me === PO.debug.snap.turn"))
    def play(n=1):
        for i in range(n):
            settle("PO.debug.snap.phase === 'turn'", 15000); v = hv("PO.debug.game.v"); pg = whose(); pg.wait_for_selector("#go:not([disabled])", timeout=8000)
            pg.fill("#ans", hv("PO.debug.game.target ? PO.debug.game.target.name : PO.debug.game._left()[0].name")); pg.press("#ans", "Enter"); settle(f"PO.debug.snap.v > {v}")
    def pop(steal=False):                      # the player whose turn it is runs out of time
        hv(f"PO.debug.game.o.steal = {'true' if steal else 'false'}, PO.debug.game.o.pick = false, PO.debug.game.timeLeft = 0.2")
    # first time: A invites, B opens the link once
    A.goto(URL); A.fill("#name", "Rashid"); A.click("#play")
    A.wait_for_function("PO.debug.status.startsWith('Waiting')", timeout=20000); room = A.evaluate("PO.debug.room"); gurl = URL + "?g=" + room
    t0 = time.time(); B.goto(gurl); B.fill("#name", "Ali"); B.click("#play"); B.wait_for_function("PO.debug.peers().length === 1"); time.sleep(.8); B.screenshot(path=f"{out}/o1_lobby.png"); print("lobby:", B.inner_text(".wait"), "| roster", B.locator(".roster > div").count())
    ingame(live); print("2 players in a game %.1fs after the second opened | hosts: %d | rules on: %s" % (time.time() - t0, sum(pg.evaluate("PO.debug.host") for pg in live), hv("['steal','power','streak','sudden','pick'].filter(k => PO.debug.game.o[k]).length")))
    hv("PO.debug.game.pics = []"); play(4); print("4 answers, used on both:", [pg.evaluate("PO.debug.snap.used.length") for pg in live])
    # typing seen by the other side, banter both ways
    pg = whose(); other = [x for x in live if x is not pg][0]; pg.type("#ans", "hello th", delay=40); time.sleep(.9); print("typing seen across:", other.inner_text("#g-top").replace("\n", " "))
    other.click("#react"); other.click("[data-e]"); time.sleep(.9); print("emote seen across:", pg.locator("#g-top .emo").count()); other.click("#react"); other.click("[data-l='1']"); time.sleep(.9); print("line seen across:", pg.inner_text("#g-top").replace("\n", " ")); pg.screenshot(path=f"{out}/o2_banter.png")
    # power-up by a guest, steal across devices
    pg.fill("#ans", ""); g = next(x for x in live if not x.evaluate("PO.debug.host"))
    if whose() is not g: play(1)
    q0 = g.evaluate("PO.debug.snap.q"); g.click("[data-pw=skip]"); settle(f"PO.debug.snap.q !== {q0!r}"); print("guest used skip: new prompt on both")
    loser = whose(); thief = [x for x in live if x is not loser][0]; pop(steal=True); settle("PO.debug.snap.phase === 'steal'", 4000); s0 = thief.evaluate("PO.debug.snap.players[PO.debug.me].score")
    thief.fill("#ans", hv("PO.debug.game._left()[0].name")); thief.press("#ans", "Enter"); settle("PO.debug.snap.phase === 'roundEnd' || PO.debug.snap.round === 2", 5000)
    print("steal across devices: +%d | lives %s" % (thief.evaluate("PO.debug.snap.players[PO.debug.me].score") - s0, loser.evaluate("PO.debug.snap.players.map(p => p.lives)"))); time.sleep(.5); print("taunt shown to the one who popped:", loser.inner_text("#g-top").replace("\n", " "))
    settle("PO.debug.snap.round === 2 && PO.debug.snap.phase !== 'roundEnd'", 9000); print("round 2:", A.evaluate("PO.debug.snap.phase"))
    if A.evaluate("PO.debug.snap.phase") == "pick": pk = next(x for x in live if x.locator("[data-topic]").count()); pk.locator("[data-topic]").first.click(); settle("PO.debug.snap.phase === 'turn'"); print("loser picked topic:", A.evaluate("PO.debug.snap.topic"))
    hv("PO.debug.game.pics = []"); play(2)
    # reloads: guest, then host. Same game both times.
    H = host(); Gs = [x for x in live if x is not H][0]; gid = hv("PO.debug.snap.gid"); st = "[PO.debug.snap.gid, PO.debug.snap.round, PO.debug.snap.used.length]"; want = hv(st)
    t0 = time.time(); Gs.goto(gurl); ingame(live); print("guest reload: back in %.1fs, same game: %s" % (time.time() - t0, Gs.evaluate(st) == want))
    t0 = time.time(); H.goto(gurl); ingame(live, 60000); print("host reload: back in %.1fs, same game: %s | hosts: %d" % (time.time() - t0, [pg.evaluate(st) for pg in live] == [want, want], sum(pg.evaluate("PO.debug.host") for pg in live)))
    play(2); print("answers after reloads reached both:", [pg.evaluate("PO.debug.snap.used.length") for pg in live])
    # third and fourth player arrive mid-game, fifth only watches
    C, D = page(), page()
    for pg, nm in ((C, "Saif"), (D, "Omar")): pg.goto(gurl); pg.fill("#name", nm); pg.click("#play")
    C.wait_for_function("PO.debug.screen === 'game'", timeout=20000); time.sleep(.5); print("late arrival sees:", C.inner_text("#g-fb"))
    hv("PO.debug.game.players.forEach(p => p.lives = 3)"); pop(); live += [C, D]; ingame(live); settle("PO.debug.snap.players.length === 4 && PO.debug.snap.phase === 'turn'", 12000); print("4 players after the next round:", A.evaluate("PO.debug.snap.players.map(p => p.name)"), "| me index", [pg.evaluate("PO.debug.me") for pg in live])
    hv("PO.debug.game.pics = []"); play(5); time.sleep(.6); A.screenshot(path=f"{out}/o3_four.png"); print("5 answers round the table, used:", [pg.evaluate("PO.debug.snap.used.length") for pg in live])
    E = page(); E.goto(gurl); E.fill("#name", "Extra"); E.click("#play"); E.wait_for_function("PO.debug.screen === 'game'", timeout=20000); time.sleep(.5); print("fifth device:", E.inner_text("#g-fb"), "| me", E.evaluate("PO.debug.me")); E.close()
    # challenge with four: any other player decides
    pg = whose(); pg.fill("#ans", "zzz wrong"); pg.press("#ans", "Enter"); pg.click("#chal"); settle("PO.debug.snap.phase === 'challenge'"); j = [x for x in live if x is not pg][2]; j.click("#yes"); settle("PO.debug.snap.phase === 'turn'"); print("challenge judged by another player:", A.evaluate("PO.debug.snap.feedback.kind"))
    # one leaves for good (dropped), then the host vanishes (another device carries on)
    D.click("#quit2") if False else D.evaluate("document.querySelector('#quit2') && (window.confirm = () => true)"); D.click("#quit2"); live.remove(D); settle("PO.debug.snap.players[3].lives === 0", 8000); print("player who quit is out, game goes on:", A.evaluate("PO.debug.snap.phase"), A.evaluate("PO.debug.snap.players.map(p => p.lives)"))
    H = host(); want = hv("[PO.debug.snap.gid, PO.debug.snap.round]"); live.remove(H); t0 = time.time(); H.close()
    [pg.wait_for_function("PO.debug.linked && PO.debug.peers().length === 1 && (PO.debug.host || PO.debug.peers()[0].host)", timeout=30000) for pg in live]; time.sleep(1.2)
    print("host vanished: another took over in %.1fs, same game: %s | hosts: %d" % (time.time() - t0, hv("[PO.debug.snap.gid, PO.debug.snap.round]") == want, sum(pg.evaluate("PO.debug.host") for pg in live)))
    settle("PO.debug.snap.phase === 'turn' || PO.debug.snap.phase === 'pick'", 20000)
    if hv("PO.debug.snap.phase") == "pick": hv("PO.debug.game.tick(11), PO.debug.push()")
    hv("PO.debug.game.pics = []"); play(2); print("play goes on after takeover, used:", [pg.evaluate("PO.debug.snap.used.length") for pg in live])
    # finish: winner card and record on both
    hv("PO.debug.game.players.forEach((p, i) => { if (p.lives > 0 && i !== PO.debug.game.turn) p.lives = 0 }), PO.debug.game._endCheck(), PO.debug.game.v++, PO.debug.push()"); [pg.wait_for_selector("#again", timeout=8000) for pg in live]; time.sleep(.4)
    print("winner card:", [pg.inner_text(".sheet h2") for pg in live], "| record:", live[1].inner_text(".rec .tally").replace("\n", " ")); live[0].screenshot(path=f"{out}/o4_over.png")
    next(x for x in live if not x.evaluate("PO.debug.host")).click("#again"); settle("PO.debug.snap.phase === 'turn' && PO.debug.snap.round === 1", 10000); print("rematch asked by a guest: new game with", live[0].evaluate("PO.debug.snap.players.length"), "players")
    t0 = time.time(); [pg.goto(gurl) for pg in live]; ingame(live, 60000); print("both opened together: in a game in %.1fs | hosts: %d" % (time.time() - t0, sum(pg.evaluate("PO.debug.host") for pg in live)))
    print("relays connected:", [pg.evaluate("PO.debug.relays()") for pg in live]); print("errors:", errs[:5]); b.close()
