# Two phones over the real PeerJS relay: python tests/online.py <outdir> [url]
import sys, time
from playwright.sync_api import sync_playwright
out = sys.argv[1]; URL = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8766/index.html"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page():
        pg = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); return pg
    A, B = page(), page()
    both = lambda t=40000: [pg.wait_for_function("PO.debug.screen === 'game' && PO.debug.linked", timeout=t) for pg in (A, B)]
    # first time: A invites, B opens the link once
    A.goto(URL); A.fill("#name", "Host"); A.screenshot(path=f"{out}/p1_home.png"); A.click("#play")
    A.wait_for_function("PO.debug.status.startsWith('Waiting')", timeout=20000); room = A.evaluate("PO.debug.room"); A.screenshot(path=f"{out}/p2_lobby.png")
    print("invite link ends with ?g=" + room[:3] + "...", "| url kept:", "?g=" in A.url)
    B.goto(URL + "?g=" + room); B.fill("#name", "Guest"); B.click("#play"); both()
    print("linked | prompt:", A.evaluate("PO.debug.snap.q"))
    host = lambda: A if A.evaluate("PO.debug.mode") == "host" else B
    pages = lambda: [host(), B if host() is A else A]
    def turn(): return host().evaluate("PO.debug.snap.turn")
    def answers(n): return host().evaluate(f"PO.compile(PO.debug.game.prompt).filter(e => !PO.debug.game.used.some(u => u.name === e.name)).slice(0,{n}).map(e => e.name)")
    for i in range(5):
        pg = pages()[turn()]; pg.wait_for_selector("#go:not([disabled])", timeout=8000); pg.fill("#ans", answers(1)[0]); pg.press("#ans", "Enter"); time.sleep(1.0)
    t = turn(); pg = pages()[t]; pg.wait_for_selector("#go:not([disabled])"); pg.type("#ans", "zzz wrong", delay=30); time.sleep(.5); pg.press("#ans", "Enter"); time.sleep(.5)
    pg.click("#chal"); time.sleep(.7); pages()[1 - t].click("#yes"); time.sleep(.6)
    time.sleep(.8); print("used on both", A.evaluate("PO.debug.snap.used.length"), B.evaluate("PO.debug.snap.used.length"))
    host().evaluate("PO.debug.game.timeLeft = 0.3"); time.sleep(1.2); print("lives after pop", B.evaluate("PO.debug.snap.players.map(p=>p.lives)"))
    [x.wait_for_function("PO.debug.snap.round === 2", timeout=9000) for x in (A, B)]; print("round 2 started by itself on both")
    H = host(); G = B if H is A else A; gurl = URL + "?g=" + room
    # guest closes the app and opens it again: no taps at all
    t0 = time.time(); G.goto(gurl); both(); print("guest reopened, auto-rejoined in %.1fs, same game: %s" % (time.time() - t0, H.evaluate("PO.debug.snap.round") == 2 and G.evaluate("PO.debug.snap.round") == 2))
    # the phone running the game closes and opens again: new game, both linked
    t0 = time.time(); H.goto(gurl); time.sleep(1); both(60000); print("host reopened, both linked again in %.1fs" % (time.time() - t0))
    pg = pages()[turn()]; pg.wait_for_selector("#go:not([disabled])", timeout=8000); pg.fill("#ans", answers(1)[0]); pg.press("#ans", "Enter"); time.sleep(1.2); print("answer after reopen reached both:", A.evaluate("PO.debug.snap.used.length"), B.evaluate("PO.debug.snap.used.length"))
    t0 = time.time(); A.goto(gurl); B.goto(gurl); both(60000); print("both opened together, linked in %.1fs, modes: %s %s" % (time.time() - t0, A.evaluate("PO.debug.mode"), B.evaluate("PO.debug.mode")))
    print("relays connected:", A.evaluate("PO.debug.relays()"), B.evaluate("PO.debug.relays()"))
    A.screenshot(path=f"{out}/p3_game.png"); print("errors:", errs[:5]); b.close()
