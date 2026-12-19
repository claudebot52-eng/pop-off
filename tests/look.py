# Screenshots + behaviour checks without network: python tests/look.py <outdir>
import sys, time
from playwright.sync_api import sync_playwright
out = sys.argv[1]; URL = "http://127.0.0.1:8766/index.html"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def run(tag, w, h):
        pg = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 600 else 1).new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_timeout(1200); pg.fill("#name", "Rashid"); pg.screenshot(path=f"{out}/{tag}1.png")
        pg.click("#bot"); pg.wait_for_selector("#ans")
        nxt = lambda: pg.evaluate("PO.compile(PO.debug.game.prompt).filter(e => !PO.debug.game.used.some(u => u.name === e.name))[2].name")
        # make it the computer's turn, pre-type while waiting, check Enter does nothing, then check the draft survives
        if pg.evaluate("PO.debug.snap.turn") == 0: pg.fill("#ans", nxt()); pg.press("#ans", "Enter"); time.sleep(.3)
        ready = nxt(); pg.type("#ans", ready); pg.press("#ans", "Enter"); u0 = pg.evaluate("PO.debug.snap.used.length")
        print(tag, "wait state: button", pg.inner_text("#go"), "| disabled", pg.is_disabled("#go"), "| used", u0, "| said list on screen", pg.locator(".missed").count())
        pg.wait_for_function("PO.debug.snap.typing[1].length > 2", timeout=9000); pg.screenshot(path=f"{out}/{tag}2.png"); print(tag, "their typing shown:", pg.inner_text("#g-s1").replace("\n", " "))
        pg.wait_for_function("PO.debug.snap.turn === 0 && PO.debug.snap.phase === 'turn'", timeout=15000); time.sleep(.2)
        print(tag, "draft kept:", pg.input_value("#ans") == ready, "| button", pg.inner_text("#go")); pg.screenshot(path=f"{out}/{tag}3.png")
        pg.press("#ans", "Enter"); time.sleep(.3); print(tag, "my answer counted:", pg.evaluate("PO.debug.snap.used.some(u => u.by === 0 && u.name === %r)" % ready) or pg.evaluate("PO.debug.snap.feedback.kind"), "| box cleared:", pg.input_value("#ans") == "")
        pg.wait_for_function("PO.debug.snap.turn === 0 && PO.debug.snap.phase === 'turn'", timeout=20000)
        pg.fill("#ans", "zzzz"); pg.press("#ans", "Enter"); time.sleep(.3); pg.click("#chal"); time.sleep(.3); pg.screenshot(path=f"{out}/{tag}4.png"); pg.wait_for_function("PO.debug.snap.phase === 'turn'", timeout=6000)
        print(tag, "computer judged the challenge:", pg.evaluate("PO.debug.snap.feedback.kind"))
        pg.wait_for_function("PO.debug.snap.turn === 0 && PO.debug.snap.phase === 'turn'", timeout=20000); pg.evaluate("PO.debug.game.timeLeft = .1"); time.sleep(.7); pg.screenshot(path=f"{out}/{tag}5.png")
        pg.wait_for_function("PO.debug.snap.round === 2", timeout=8000); print(tag, "next round started by itself")
    run("m", 390, 844); run("d", 1366, 800)
    print("errors:", errs[:5]); b.close()
