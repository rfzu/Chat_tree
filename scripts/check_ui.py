"""Run local browser smoke tests with Python Playwright, without a running server."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SIZES = [(320, 568), (375, 812), (740, 360), (800, 1024), (801, 720), (1024, 768), (1366, 860)]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_guest_panel(page):
    results = page.locator(".planner-search-results")
    expect(results).to_be_visible()
    bounds = results.bounding_box()
    assert abs(page.viewport_size["height"] - bounds["y"] - bounds["height"]) <= 24, bounds
    assert results.evaluate("el => el.scrollHeight > el.clientHeight")


def check_layout(page):
    for width, height in SIZES:
        page.set_viewport_size({"width": width, "height": height})
        for screen in ("map", "analysis", "planner", "conflict", "game", "tarot", "night"):
            tab = page.locator(f"#{screen}-tab")
            tab.click()
            expect(tab).to_have_attribute("aria-selected", "true")
            expect(page.locator(f"#{screen}-screen")).to_be_visible()
            bounds = tab.bounding_box()
            assert 0 <= bounds["y"] <= height - 40, (width, height, screen, bounds)
            if width <= 800:
                assert bounds["y"] >= height - 65, bounds
            if screen == "planner" and width > 800:
                check_guest_panel(page)
                toggle = page.locator(".planner-report-toggle")
                toggle.click()
                expect(page.locator("[data-planner-report]")).to_be_in_viewport()
                toggle.click()
                expect(page.locator("[data-planner-person]").first).to_be_checked()
            overflow = page.evaluate("""() => [...document.querySelectorAll(
                'body, .top, .screen-nav, [role=tabpanel]:not([hidden]), .planner-controls, .analysis-main, .conflict-main'
              )].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.id || el.className)""")
            assert not overflow, (width, screen, overflow)


def swipe(page, x, y, dx, dy):
    session = page.context.new_cdp_session(page)
    try:
        for i in range(11):
            session.send("Input.dispatchTouchEvent", {
                "type": "touchMove" if i else "touchStart",
                "touchPoints": [{"x": x + dx * i / 10, "y": y + dy * i / 10}],
            })
        session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    finally:
        session.detach()


def check_cover(page, panel):
    image = page.locator(panel + " .catalog-event-thumb").first
    expect(image).to_be_visible()
    assert image.bounding_box()["width"] >= page.locator(panel).bounding_box()["width"] * 0.85


def check_map(page):
    page.locator("#people-search").fill("мент")
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(page.locator("#card .profile-head")).to_be_visible()
    page.locator("[data-tab=in]").click()
    page.locator("#card [data-trait]").first.click()
    page.locator("#card [data-back]").click()
    page.locator("#card [data-close]").click()
    page.locator("#catalog-open").click()
    search = page.locator(".catalog-trait-search input")
    check_cover(page, "#card")
    search.fill("кинопоказ")
    page.locator("#card .catalog-row").first.click()
    page.locator("[data-open-image]").click()
    page.keyboard.press("ArrowRight")
    expect(page.locator(".image-viewer-controls [role=status]")).to_have_text("2 / 2")
    page.keyboard.press("Escape")
    page.locator("#card [data-back]").click()
    expect(search).to_have_value("кинопоказ")
    page.locator("#card [data-close]").click()
    page.locator("#map-filters").click()
    page.locator("[data-filter=friend]").click()
    page.keyboard.press("Escape")
    for mode in ("communities", "default", "ego", "proximity"):
        page.locator("#layout-toggle").click()
        page.locator("#layout-mode").select_option(mode)
        if page.locator("#card [data-close]").is_visible():
            page.locator("#card [data-close]").click()
    page.locator("#map-tab").focus()
    page.keyboard.press("ArrowRight")
    expect(page.locator("#analysis-screen")).to_be_visible()
    page.go_back()
    expect(page.locator("#map-screen")).to_be_visible()
    page.go_forward()
    expect(page.locator("#analysis-screen")).to_be_visible()


def check_tools(page):
    page.locator(".analysis-picker").click()
    check_cover(page, ".analysis-controls")
    page.locator(".analysis-event-search").fill("сказка")
    page.locator("[data-analysis-event]:visible").first.click()
    expect(page.locator("[data-analysis-title]")).to_contain_text("Сказка")

    page.locator("#planner-tab").click()
    page.set_viewport_size({"width": 1366, "height": 860})
    check_guest_panel(page)
    page.set_viewport_size({"width": 375, "height": 812})
    page.locator("[data-planner-person]").first.check()
    page.locator(".planner-jumps button").first.click()
    page.locator(".planner-jumps button").last.click()
    expect(page.locator("[data-planner-report]")).to_be_in_viewport()
    page.locator(".planner-back button").click()

    page.locator("#conflict-tab").click()
    page.locator("[data-conflict-add-side=a]").click()
    page.locator("[data-conflict-person-search]").fill("мент")
    page.locator("[data-conflict-person-results] button").first.click()
    expect(page.locator(".conflict-side-a [data-conflict-person]")).to_have_count(1)
    page.locator(".conflict-perks-jump").click()
    page.locator("[data-conflict-perk-search]").fill("геймер")
    page.locator("[data-conflict-select-trait]").first.click()
    page.locator("[data-conflict-position-side=b]").click()
    expect(page.locator(".conflict-side-b .conflict-position-chip")).to_have_count(1)
    page.locator("[data-conflict-reset]").click()
    expect(page.locator(".conflict-rosters [data-conflict-person]")).to_have_count(0)


def check_night(page, url):
    page.set_viewport_size({"width": 1366, "height": 860})
    page.goto(url + "#night")
    page.reload()
    night = page.locator("#night-screen")
    expect(night).to_be_visible()
    expect(page.locator("#night-tab")).to_have_accessible_name("Вампиры против магов")
    expect(night.locator(".night-pair")).to_have_count(2)
    expect(night.locator(".night-edge.is-peak")).to_have_count(4)
    for side in ("vampires", "mages"):
        camp = night.locator(f'.night-camp[data-camp="{side}"]')
        expect(camp).to_be_visible()
        expect(camp.locator(".night-node")).to_have_count(32)
        assert camp.locator(".night-edge").count() > 0
    card = night.locator("dialog")
    # Check the actual paths, including segments in between control points.
    for graph in night.locator(".night-graph").all():
        assert graph.evaluate("""graph => {
          const points = [...graph.querySelectorAll('.night-node')].map(button => ({
            x: parseFloat(button.style.left) * 6.4, y: parseFloat(button.style.top) * 6.4
          }));
          const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
          return [...graph.querySelectorAll('.night-edge')].every(path => {
            const length = path.getTotalLength();
            const start = path.getPointAtLength(0), end = path.getPointAtLength(length);
            const others = points.filter(p => distance(start,p)>1 && distance(end,p)>1);
            for (let i=0; i<length; i+=4) {
              const p = path.getPointAtLength(i);
              if (others.some(other => distance(other,p)<28)) return false;
            }
            return true;
          });
        }""")
    night.locator('.night-node[data-night-id="24"]').click()
    expect(card.locator("h2")).to_have_text("Ешка Мутаборова")
    expect(card.locator(".night-profile")).to_contain_text("Маги · Вербена")
    expect(card.locator(".night-gift")).to_have_text("Сфера · Материя")
    expect(card.locator(".night-trial strong")).to_have_text("Искание")
    expect(card.locator('[data-night-id="4"]')).to_contain_text("→ +5 ← +5")
    card.locator("summary").first.click()
    expect(card.locator("details").first).to_contain_text("скалолазы")
    page.keyboard.press("Escape")
    expect(card).to_be_hidden()
    search = night.locator("input")
    search.fill("Black Chameleon")
    search.press("Enter")
    expect(card).to_be_visible()
    expect(card.locator("h2")).to_have_text("Вика Китай Город")
    card.locator(".night-close").click()
    for width in (320, 375, 430):
        page.set_viewport_size({"width": width, "height": 812})
        for side in ("vampires", "mages"):
            night.locator(f'.night-picker [data-camp="{side}"]').click()
            assert night.locator(".night-graph:visible").evaluate("""graph => {
              const nodes = [...graph.querySelectorAll('.night-node')];
              return nodes.every(a => {
                const label = a.querySelector('.night-label').getBoundingClientRect();
                return nodes.every(b => {
                  if (a === b) return true;
                  const p = b.querySelector('.night-portrait').getBoundingClientRect();
                  const x = p.x + p.width / 2, y = p.y + p.height / 2;
                  return Math.hypot(Math.max(label.left-x, x-label.right, 0),
                    Math.max(label.top-y, y-label.bottom, 0)) > p.width/2;
                });
              });
            }"""), (width, side)
    page.set_viewport_size({"width": 1440, "height": 900})
    night.locator('[data-night-view="list"]').click()
    summaries = night.locator(".night-family > h3 + .night-summary:visible")
    clans, schools = 7, 10
    expect(summaries).to_have_count(clans + schools)
    for summary in summaries.all():
        assert summary.inner_text().strip() and summary.bounding_box()["height"] > 20
    night.locator('[data-night-view="graph"]').click()
    page.set_viewport_size({"width": 375, "height": 812})
    night.locator('.night-picker [data-camp="mages"]').click()
    expect(night.locator('.night-camp[data-camp="vampires"]')).to_be_hidden()
    groups = night.locator(".night-groups button:visible")
    info = night.locator("#night-info-mages")
    groups.first.click()
    expect(night.locator(".night-node.is-lit:visible")).to_have_count(5)
    expect(info.locator("h3")).to_have_text("Культ Экстаза")
    expect(info.locator("p")).to_be_in_viewport()
    groups.nth(2).click()
    expect(info.locator("h3")).to_have_text("Вербена")
    expect(info.locator("p")).to_contain_text("смене сезонов")
    groups.nth(2).click()
    expect(info).to_be_empty()
    expect(night.locator(".night-node.is-lit:visible")).to_have_count(0)
    night.locator('.night-node[data-night-id="8"]').click()
    card.locator('[data-night-id="10"]').click()
    expect(card.locator("h2")).to_have_text("Дионис Кожин")
    expect(card.locator(".night-profile")).to_contain_text("Вампиры · Бруха")
    expect(card.locator(".night-trial strong")).to_have_text("Искушение")
    card.locator(".night-close").click()
    night.locator('.night-bridges [data-night-id="46"]').click()
    expect(card.locator(".night-profile")).to_contain_text("Маги · Общество Эфира")
    expect(card.locator('[data-night-id="55"]')).to_contain_text("→ +5 ← +5")
    card.locator(".night-close").click()
    night.locator('[data-night-view="list"]').click()
    expect(night.locator(".night-roster .night-row:visible")).to_have_count(32)
    expect(night.locator(".night-summary:visible")).to_have_count(schools)
    expect(night.locator(".night-family").filter(has_text="Пустые").locator(".night-summary")).to_contain_text("городской готики")
    night.locator('.night-picker [data-camp="vampires"]').click()
    expect(night.locator(".night-summary:visible")).to_have_count(clans)
    night.locator('.night-roster [data-night-id="18"]').click()
    expect(card.locator("h2")).to_have_text("Игорь Шаповалов")
    card.locator(".night-close").click()


def check_game(page, url):
    page.goto(url + "#game")
    game = page.locator("#game-screen")
    for hero in ("2", "35", "5"):
        game.locator(f'[data-hero="{hero}"]').click()
        game.locator('[data-move="0"]').click()
        scene = game.locator(".g-story").inner_text()
        page.locator("#map-tab").click()
        page.locator("#game-tab").click()
        expect(game.locator(".g-story")).to_have_text(scene, use_inner_text=True)
        page.reload()
        expect(game.locator(".g-menu")).to_be_visible()
        expect(game.locator("[data-hero]")).to_have_count(3)
        expect(game.locator("[data-back], .g-story, .g-end")).to_have_count(0)

    for hero, width, answer, ending in [
        ("2", 320, 0, "Ключи от всех квартир"),
        ("35", 1366, 1, "Старший по подходам"),
    ]:
        page.set_viewport_size({"width": width, "height": 768})
        game.locator(f'[data-hero="{hero}"]').click()
        for turn in range(9):
            expect(game.locator(".g-scene span")).to_have_text(f"Ход {turn + 1} из 9")
            if turn in (2, 6):
                expect(game.locator(".g-perk")).to_have_count(1 if turn == 2 else 2)
            assert game.evaluate("el => el.scrollWidth <= el.clientWidth")
            game.locator(f'[data-move="{answer}"]').click()
        expect(game.locator("h1")).to_have_text(ending)
        expect(game.locator("li")).to_have_count(9)
        assert game.evaluate("el => el.scrollWidth <= el.clientWidth")
        game.locator("[data-menu]").click()


def check_kings(page):
    game = page.locator("#game-screen")
    page.set_viewport_size({"width": 375, "height": 812})
    game.locator("[data-sk-open] img").evaluate("img => img.decode()")
    game.locator("[data-sk-open]").click()
    expect(game.locator("[data-sk-hero]")).to_have_count(3)
    game.locator("[data-sk-hero] img").evaluate_all("imgs => Promise.all(imgs.map(img => img.decode()))")
    expect(game.locator("h1")).to_have_text("Великий раскол славян")
    for hero in ("59", "7"):
        game.locator(f'[data-sk-hero="{hero}"]').click()
        game.locator("[data-sk-jump]").click()
        expect(game.locator(".sk-decisions")).to_be_focused()
        action = '[data-sk="petition"]' if hero == "59" else '[data-sk^="recruit-"]'
        game.locator(action).first.click()
        expect(game.locator(".sk-reply")).to_be_visible()
        game.locator(".sk-thread summary").click()
        expect(game.locator(".sk-message")).to_be_visible()
        game.locator("[data-menu]").click()
        expect(game.locator("[data-back]")).to_contain_text("Великий раскол славян")
        game.locator("[data-sk-open]").click()
    game.locator('[data-sk-hero="18"]').click()
    game.locator('[data-sk-panel="guests"]').click()
    expect(game.locator(".sk-guest")).to_have_count(11)
    game.locator(".sk-guest summary").first.click()
    game.locator('[data-sk-panel="plan"]').click()
    expect(game.locator("h1")).to_have_text("Четырнадцатый стул")
    game.locator('[data-sk-panel="log"]').click()
    expect(game.locator(".sk-poll b")).to_have_count(3)
    game.locator(".sk-votes summary").click()
    expect(game.locator(".sk-votes div")).to_have_count(11)
    expect(game.locator(".sk-votes")).to_contain_text("Воздержались")
    game.locator('[data-sk-panel="plan"]').click()
    game.locator('[data-sk="prepare"]').click()
    page.locator("#map-tab").click()
    page.locator("#game-tab").click()
    expect(game.locator(".sk-reply")).to_contain_text("Лина")
    for action in ["pay", "deal", "resolve"]:
        assert game.evaluate("el => el.scrollWidth <= el.clientWidth")
        game.locator(f'[data-sk="{action}"]').click()
    expect(game.locator("h1")).to_have_text("Подвиньтесь, он с нами")
    luck_title = None
    for week in range(2, 7):
        game.locator('[data-sk="next"]').click()
        expect(game.locator(".g-scene")).to_contain_text(f"Неделя {week} из 6")
        luck = game.locator(".sk-luck")
        if luck.count():
            assert luck_title is None and week <= 4
            expect(luck).to_be_visible()
            luck_title = luck.locator("strong").inner_text()
            stats = game.locator(".sk-stats").text_content()
            game.locator('[data-sk-panel="log"]').click()
            game.locator('[data-sk-panel="plan"]').click()
            game.locator("[data-menu]").click()
            game.locator("[data-back]").click()
            expect(luck.locator("strong")).to_have_text(luck_title)
            expect(game.locator(".sk-stats")).to_have_text(stats)
            assert game.evaluate("el => el.scrollWidth <= el.clientWidth")
        if week == 2:
            expect(game.locator("h1")).to_have_text("За минуту до бана")
            game.locator('[data-sk="pay"]').click()
            game.locator('[data-sk-panel="council"]').click()
            game.locator('[data-sk="role-ally"]').click()
            expect(game.locator('[data-sk="prepare"]')).to_have_count(0)
        else:
            game.locator('[data-sk="errand"]').click()
            game.locator('[data-sk="motion-1"]').click()
        game.locator('[data-sk="resolve"]').click()
    assert luck_title
    expect(game.locator(".sk-log li")).to_have_count(6)
    expect(game.locator(".sk-log .sk-luck-note")).to_contain_text(luck_title)
    game.locator(".sk-epilogue").evaluate("img => img.decode()")
    game.locator(".sk-log summary").first.click()
    expect(game.locator(".sk-log li").first).to_contain_text("Попросить Лину сверить")
    assert game.evaluate("el => el.scrollWidth <= el.clientWidth")
    game.locator("[data-sk-restart]").click()
    expect(game.locator(".sk-reply")).to_have_count(0)
    expect(game.locator(".sk-luck, .sk-luck-note")).to_have_count(0)
    page.reload()
    expect(game.locator(".g-menu")).to_be_visible()
    expect(game.locator("[data-back]")).to_have_count(0)


def check_goth_king(page):
    game = page.locator("#game-screen")
    for width, path, title in [
        (320, "00000101", "Теперь мы все шизы"),
        (1366, "00000202", "Король на безалкогольном"),
        (800, "0020101", "Удалить для всех"),
        (390, "20210010", "Последний указ"),
        (1024, "11200010", "Нашествие отбито"),
    ]:
        page.set_viewport_size({"width": width, "height": 800})
        game.locator('[data-hero="5"]').click()
        for turn, move in enumerate(path):
            expect(game.locator(".north-shot")).to_contain_text(f"Глава {turn + 1} из 8")
            assert game.locator(".g-chat li").count() >= 2
            if turn == 0:
                perks = game.locator("details").filter(has_text="Перки соратников")
                perks.locator("summary").click()
                for trait in ("Grim Party", "Козлобар", "Шиз"):
                    expect(perks).to_contain_text(trait)
                guests = game.locator("details").filter(has_text="За столом в Козлобаре")
                guests.locator("summary").click()
                expect(guests.locator(".north-guest img")).to_have_count(5)
                for guest in ("Игорь Шаповалов", "Эльвира", "Morrina Tenith"):
                    expect(guests).to_contain_text(guest)
                guests.locator("summary").click()
            if turn == 7 and path == "11200010":
                expect(game.locator(".g-player")).to_contain_text("Кружек пива: 3")
                expect(game.locator(".g-story")).to_contain_text("Голоса за меня посчитает Игорь")
            if turn == 7 and path == "20210010":
                expect(game.locator(".g-player")).to_contain_text("Кружек пива: 3")
                expect(game.locator('[data-move="0"]')).to_contain_text("Некому провести опрос")
            if turn == 5:
                game.locator(".north-history summary").click()
                expect(game.locator(".north-history li")).to_have_count(turn)
            assert game.evaluate("el => el.scrollWidth <= el.clientWidth")
            game.locator(f'[data-move="{move}"]').click()
        expect(game.locator("h1")).to_have_text(title)
        expect(game.locator(".north-log li")).to_have_count(len(path))
        assert game.evaluate("el => el.scrollWidth <= el.clientWidth")
        game.locator("[data-menu]").first.click()
    expect(game.locator("[data-back]")).to_be_visible()
    page.reload()
    expect(game.locator(".g-menu")).to_be_visible()
    expect(game.locator("[data-back]")).to_have_count(0)


def check_pages(page, url, touch):
    page.set_viewport_size({"width": 320, "height": 568})
    page.goto(url + "events/sober-movie-night/")
    if touch:
        frame = page.locator(".event-gallery-frame")
        expect(frame).to_be_visible()
        box = frame.bounding_box()
        swipe(page, box["x"] + box["width"] * .85, box["y"] + box["height"] / 2, -180, 0)
    else:
        page.locator(".event-gallery-controls button").last.click()
    expect(page.locator(".event-gallery-controls [role=status]")).to_have_text("2 / 2")
    page.goto(url + "events/technotatu/")
    page.locator(".timeline-people a").first.click()
    expect(page.locator("#character-profile h1")).to_be_visible()
    toggle = page.locator(".character-menu-toggle")
    toggle.click()
    page.locator("#character-search").fill("мент")
    page.keyboard.press("Escape")
    expect(toggle).to_be_focused()
    toggle.click()
    page.locator('.character-person[data-id="1"]').click()
    expect(page.locator("#character-profile h1")).to_have_text("Мент")
    svp = page.locator(".character-svp")
    expect(svp.locator("h2")).to_have_text("СВП типаж")
    expect(svp.locator(".character-chips span")).to_have_text(["говорительный", "айтишный", "звуковой"])
    svp.locator("summary").click()
    expect(svp.locator("details strong")).to_have_text(["говорительный", "айтишный", "звуковой"])
    expect(svp.locator("details strong").first).to_be_visible()
    assert page.locator(".character-content").evaluate("el => el.scrollWidth <= el.clientWidth + 1")


def run(engine, url):
    browser = engine.launch(timeout=30000)
    try:
        page = browser.new_page(viewport={"width": 375, "height": 812}, has_touch=True, reduced_motion="reduce")
        page.set_default_timeout(6000)
        page.set_default_navigation_timeout(30000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        page.goto(url)
        expect(page.locator("#load-state")).to_be_hidden()
        if engine.name == "chromium":
            overlay = page.locator(".proximity-overlay")
            before = overlay.evaluate("el => el.style.transform")
            swipe(page, 160, 570, 0, -250)
            page.wait_for_function(
                "before => document.querySelector('.proximity-overlay').style.transform !== before", arg=before
            )
        check_map(page)
        check_tools(page)
        expect(page.locator(".map-zoom, .graph-zoom, [data-zoom], #graph-reset")).to_have_count(0)
        check_layout(page)
        page.locator("#game-tab").press("ArrowRight")
        expect(page.locator("#tarot-screen")).to_be_visible()
        page.locator("#tarot-tab").press("ArrowRight")
        expect(page.locator("#night-screen")).to_be_visible()
        page.locator("#night-tab").press("ArrowRight")
        expect(page.locator("#map-screen")).to_be_visible()
        check_night(page, url)
        check_game(page, url)
        check_goth_king(page)
        check_kings(page)
        check_pages(page, url, engine.name == "chromium")
        assert not errors, errors
        print(f"{engine.name}: OK, {len(SIZES)} viewport sizes")
    finally:
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=["chromium", "firefox", "webkit"], default="chromium")
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=ROOT)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                run(getattr(pw, args.browser), f"http://127.0.0.1:{server.server_port}/")
        finally:
            server.shutdown()
