# Screenshots + behaviour checks without network (vs the computer): python tests/look.py <outdir>
import sys, time
from playwright.sync_api import sync_playwright
out = sys.argv[1]; URL = "http://127.0.0.1:8766/index.html"
G = "PO.debug.game"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def run(tag, w, h):
        pg = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 600 else 1).new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        ev = pg.evaluate; say = lambda *a: print(tag, *a)
        pg.goto(URL); pg.wait_for_timeout(1200); pg.fill("#name", "Rashid"); pg.screenshot(path=f"{out}/{tag}1.png", full_page=True)
        say("rule switches:", pg.locator(".tog").count(), "| on:", pg.locator(".tog.on").count())
        pg.click("#bot"); pg.wait_for_selector("#ans")
        nxt = lambda: ev(f"({G}.target ? {G}.target.name : {G}._left()[2].name)")
        myturn = lambda t=25000: pg.wait_for_function("PO.debug.snap.turn === 0 && PO.debug.snap.phase === 'turn'", timeout=t)
        if ev("PO.debug.snap.turn") == 0: pg.fill("#ans", nxt()); pg.press("#ans", "Enter"); time.sleep(.3)
        ready = ev(f"{G}._left()[3].name"); pg.type("#ans", ready); pg.press("#ans", "Enter")
        say("wait state: button", pg.inner_text("#go"), "| disabled", pg.is_disabled("#go"), "| power buttons", pg.locator("[data-pw]").count(), "enabled", pg.locator("[data-pw]:not([disabled])").count())
        pg.wait_for_function("PO.debug.snap.typing[1].length > 2", timeout=9000); pg.screenshot(path=f"{out}/{tag}2.png"); say("their typing shown:", pg.inner_text("#g-top").replace("\n", " "))
        myturn(); time.sleep(.2); say("draft kept:", pg.input_value("#ans") == ready, "| button", pg.inner_text("#go"), "| power enabled", pg.locator("[data-pw]:not([disabled])").count())
        pg.press("#ans", "Enter"); time.sleep(.3); say("my answer counted:", ev("PO.debug.snap.used.some(u => u.by === 0 && u.name === %r)" % ready), "| box cleared:", pg.input_value("#ans") == "")
        # power-ups
        myturn(); t0 = ev("PO.debug.snap.timeLeft"); pg.click("[data-pw=freeze]"); time.sleep(1.2); say("freeze: clock held", abs(ev("PO.debug.snap.timeLeft") - t0) < .3, "| label", pg.inner_text("#g-side"), "| spent", pg.locator("[data-pw=freeze].spent").count())
        pg.click("[data-pw=peek]"); time.sleep(.3); say("peek shows", pg.locator(".peek span").count(), "said answers"); pg.screenshot(path=f"{out}/{tag}3.png")
        q0 = ev("PO.debug.snap.q"); pg.click("[data-pw=skip]"); time.sleep(.3); say("skip: new prompt", ev("PO.debug.snap.q") != q0, "| still my turn", ev("PO.debug.snap.turn") == 0)
        # reactions
        pg.click("#react"); pg.click("[data-e]"); time.sleep(.2); say("emote at my seat:", pg.locator("#g-bot .emo").count())
        pg.click("#react"); pg.fill("#sayt", "watch this"); pg.click("#sayb"); time.sleep(.2); say("line at my seat:", pg.inner_text("#g-bot").strip()); pg.screenshot(path=f"{out}/{tag}4.png")
        # challenge
        pg.fill("#ans", "zzzz"); pg.press("#ans", "Enter"); time.sleep(.3); pg.click("#chal"); time.sleep(.3); pg.wait_for_function("PO.debug.snap.phase === 'turn'", timeout=6000); say("computer judged the challenge:", ev("PO.debug.snap.feedback.kind"))
        # I run out of time: the computer may steal, then I pick the topic
        myturn(); ev(f"{G}.timeLeft = .1"); pg.wait_for_function("PO.debug.snap.phase === 'steal'", timeout=3000); pg.screenshot(path=f"{out}/{tag}5.png"); say("steal phase | my button:", pg.inner_text("#go"), "| label", pg.inner_text("#g-side"))
        pg.wait_for_function("PO.debug.snap.phase === 'roundEnd'", timeout=6000); time.sleep(.4); say("after pop: lives", ev("PO.debug.snap.players.map(p => p.lives)"), "| stolen:", ev("!!PO.debug.snap.feedback && !!PO.debug.snap.feedback.steal"), "| their bubble:", pg.inner_text("#g-top").replace("\n", " ")); pg.screenshot(path=f"{out}/{tag}6.png")
        pg.wait_for_selector("[data-topic]", timeout=6000); pg.screenshot(path=f"{out}/{tag}7.png"); want = pg.locator("[data-topic]").nth(1).inner_text(); pg.locator("[data-topic]").nth(1).click(); time.sleep(.4); say("picked topic:", want, "| got:", ev("PO.debug.snap.topic"), "| round", ev("PO.debug.snap.round"))
        # the computer runs out: I steal
        if ev("PO.debug.snap.turn") == 0: pg.fill("#ans", nxt()); pg.press("#ans", "Enter"); time.sleep(.3)
        ev(f"{G}.timeLeft = .1"); pg.wait_for_function("PO.debug.snap.phase === 'steal' && PO.debug.snap.steal.by === 0", timeout=3000); s0 = ev("PO.debug.snap.players[0].score"); e = ev(f"{G}._left()[0]"); pg.fill("#ans", e["name"]); pg.press("#ans", "Enter"); time.sleep(.4)
        say("my steal: +%d for a %d-point answer" % (ev("PO.debug.snap.players[0].score") - s0, e["pts"]), "| computer lives", ev("PO.debug.snap.players[1].lives"))
        # picture round (round 4), then reload mid-game
        ev(f"{G}.players.forEach(p => p.lives = 3)"); pg.wait_for_function("PO.debug.snap.phase === 'turn' || PO.debug.snap.phase === 'pick'", timeout=8000)
        for i in range(12):
            if ev("PO.debug.snap.pic"): break
            ph = ev("PO.debug.snap.phase")
            if ph == "pick" and pg.locator("[data-topic]").count(): pg.locator("[data-topic]").first.click()
            elif ph == "turn": ev(f"{G}.steal = null, {G}.o.steal = false, {G}.timeLeft = .05")
            time.sleep(.9)
        pg.wait_for_selector(".flag", timeout=8000); time.sleep(.4); pg.screenshot(path=f"{out}/{tag}8.png"); say("picture round: flag loaded", ev("document.querySelector('.flag').naturalWidth > 0"), "| round", ev("PO.debug.snap.round"))
        ev(f"{G}.turn = 0, {G}._turnStart(), PO.debug.push()"); time.sleep(.3); tg = ev(f"{G}.target.name"); pg.fill("#ans", "Wakanda"); pg.press("#ans", "Enter"); time.sleep(.3); k1 = ev("PO.debug.snap.feedback.kind"); pg.fill("#ans", tg); pg.press("#ans", "Enter"); time.sleep(.3); say("flag: wrong country", k1, "| right one", ev("PO.debug.snap.feedback.kind"))
        st = ev("[PO.debug.snap.gid, PO.debug.snap.round, PO.debug.snap.players[0].score]"); pg.reload(); pg.wait_for_selector("#ans", timeout=8000); time.sleep(.5)
        say("reload: same game carried on", ev("[PO.debug.snap.gid, PO.debug.snap.round, PO.debug.snap.players[0].score]") == st, "| mode", ev("PO.debug.mode"))
        # finish and check the record
        ev(f"{G}.players[1].lives = 1, {G}.o.steal = false"); pg.wait_for_function("PO.debug.snap.turn === 1 && PO.debug.snap.phase === 'turn'", timeout=30000); ev(f"{G}.timeLeft = .05"); pg.wait_for_selector("#again", timeout=5000); time.sleep(.3); pg.screenshot(path=f"{out}/{tag}9.png")
        say("winner card:", pg.inner_text(".sheet h2"), "| record:", pg.inner_text(".rec .tally").replace("\n", " "))
        pg.click("#home"); time.sleep(.3); say("home record shown:", pg.locator(".rec").count()); pg.screenshot(path=f"{out}/{tag}10.png", full_page=True)
    run("m", 390, 844); run("d", 1366, 800)
    print("errors:", errs[:5]); b.close()
