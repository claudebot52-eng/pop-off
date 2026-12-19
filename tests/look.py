# Screenshots of each screen (same-phone mode, no network): python tests/look.py <outdir>
import sys, time
from playwright.sync_api import sync_playwright
out = sys.argv[1]; URL = "http://127.0.0.1:8766/index.html"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500); pg.fill("#name", "Rashid"); pg.screenshot(path=f"{out}/1.png")
    pg.evaluate("PO.debug.room='TESTROOM0000'; PO.debug.status='Waiting for your friend to open the game...'; PO.debug.screen='lobby'"); pg.evaluate("document.getElementById('name')"); 
    pg.click("#local"); pg.wait_for_selector("#ans")
    for i in range(7):
        a = pg.evaluate("PO.compile(PO.debug.game.prompt).filter(e => !PO.debug.game.used.some(u => u.name === e.name))[%d].name" % (i * 3)); pg.fill("#ans", a); pg.press("#ans", "Enter"); time.sleep(.15)
    pg.evaluate("PO.debug.game.timeLeft = PO.debug.game.turnTime * .45"); pg.fill("#ans", "zzz"); pg.press("#ans", "Enter"); time.sleep(.4); pg.screenshot(path=f"{out}/2.png")
    pg.evaluate("PO.debug.game.timeLeft = 2.4"); time.sleep(.5); pg.screenshot(path=f"{out}/3.png")
    pg.click("#chal"); time.sleep(.3); pg.screenshot(path=f"{out}/4.png"); pg.click("#nope"); pg.evaluate("PO.debug.game.timeLeft = .1"); time.sleep(.6); pg.screenshot(path=f"{out}/5.png")
    pg.click("#next"); pg.evaluate("PO.debug.game.players[PO.debug.game.turn].lives = 1; PO.debug.game.timeLeft = .1"); time.sleep(.6); pg.screenshot(path=f"{out}/6.png")
    print("errors:", errs[:5]); b.close()
