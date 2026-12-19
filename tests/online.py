# Two phones over the real PeerJS relay: python tests/online.py <outdir>
import sys, time
from playwright.sync_api import sync_playwright
out = sys.argv[1]; URL = "http://127.0.0.1:8766/index.html"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page():
        pg = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); return pg
    A, B = page(), page()
    A.goto(URL); A.fill("#name", "Host"); A.screenshot(path=f"{out}/p1_home.png"); A.click("#host")
    A.wait_for_function("PO.debug.status.startsWith('Waiting')", timeout=20000); code = A.evaluate("PO.debug.code"); A.screenshot(path=f"{out}/p2_lobby.png")
    B.goto(URL + "?room=" + code); B.fill("#name", "Guest"); B.click("#join")
    A.wait_for_function("PO.debug.screen === 'game'", timeout=25000); B.wait_for_function("PO.debug.screen === 'game'", timeout=25000)
    print("linked, code", code, "| prompt:", A.evaluate("PO.debug.snap.q"))
    pages = [A, B]
    def turn(): return A.evaluate("PO.debug.snap.turn")
    def answers(n): return A.evaluate(f"PO.compile(PO.debug.game.prompt).filter(e => !PO.debug.game.used.some(u => u.name === e.name)).slice(0,{n}).map(e => e.name)")
    for i in range(5):
        t = turn(); pg = pages[t]; pg.wait_for_selector("#ans", timeout=8000); pg.fill("#ans", answers(1)[0]); pg.press("#ans", "Enter"); time.sleep(.6)
    t = turn(); pg = pages[t]; pg.wait_for_selector("#ans"); pg.type("#ans", "zzz wrong", delay=30); time.sleep(.5); pages[1 - t].screenshot(path=f"{out}/p3_waiting.png"); pg.press("#ans", "Enter"); time.sleep(.5); pg.screenshot(path=f"{out}/p4_bad.png")
    pg.click("#chal"); time.sleep(.7); pages[1 - t].screenshot(path=f"{out}/p5_judge.png"); pages[1 - t].click("#yes"); time.sleep(.6)
    used = A.evaluate("PO.debug.snap.used.length"); usedB = B.evaluate("PO.debug.snap.used.length"); print("used on host", used, "on guest", usedB)
    A.evaluate("PO.debug.game.timeLeft = 0.3"); time.sleep(1.2); B.screenshot(path=f"{out}/p6_pop.png"); print("phase", B.evaluate("PO.debug.snap.phase"), "lives", B.evaluate("PO.debug.snap.players.map(p=>p.lives)"))
    B.click("#next"); time.sleep(.7); print("round", A.evaluate("PO.debug.snap.round"))
    A.evaluate("PO.debug.game.players[PO.debug.game.turn].lives = 1; PO.debug.game.timeLeft = 0.2"); time.sleep(1.2); A.screenshot(path=f"{out}/p7_over.png"); print("phase", A.evaluate("PO.debug.snap.phase"))
    B.click("#again"); time.sleep(.8); print("rematch round", B.evaluate("PO.debug.snap.round"), B.evaluate("PO.debug.snap.phase"))
    # guest drops and comes back
    B.reload(); time.sleep(.5); B.fill("#name", "Guest"); B.click("#join"); B.wait_for_function("PO.debug.screen === 'game'", timeout=25000); time.sleep(.5); print("rejoined, linked:", A.evaluate("PO.debug.linked"), "same round:", A.evaluate("PO.debug.snap.round"))
    print("errors:", errs[:5]); b.close()
