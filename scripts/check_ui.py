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
        for screen in ("map", "analysis", "planner", "conflict", "game", "investigation"):
            tab = page.locator(f"#{screen}-tab")
            tab.click()
            expect(tab).to_have_attribute("aria-selected", "true")
            expect(page.locator(f"#{screen}-screen")).to_be_visible()
            bounds = tab.bounding_box()
            assert 0 <= bounds["y"] <= height - 40, (width, height, screen, bounds)
            if width <= 800:
                assert bounds["y"] >= height - 65, bounds
            if screen == "investigation":
                expect(page.locator(".case-board")).to_be_visible()
                expect(page.locator(".case-board svg path")).to_have_count(2)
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


def check_investigation(page, url):
    page.set_viewport_size({"width": 375, "height": 812})
    page.locator("#analysis-tab").click()
    expect(page.locator(".case-start")).to_have_count(0)
    page.locator(".analysis-picker").click()
    page.locator(".analysis-event-search").fill("")
    page.locator('[data-analysis-event="sober-movie-night"]').click()
    page.locator(".case-start").click()
    expect(page).to_have_url(url + "#investigation/sober-movie-night")
    reveal = page.locator("[data-reveal]")
    expect(reveal).to_be_disabled()
    expect(page.locator(".case-outcome")).to_have_count(0)
    page.locator(".case-paper summary").first.click()
    expect(page.locator(".case-paper details").first).to_have_attribute("open", "")
    first, second = page.locator(".case-question").first, page.locator(".case-question").last
    first.locator("button").first.press("Enter")
    expect(reveal).to_be_disabled()
    second.locator("button").last.click()
    reveal.click()
    expect(page.locator(".case-intro h1")).to_contain_text("2 из 2")
    expect(page.locator(".case-outcome a").first).to_have_attribute("href", "events/sober-movie-night/#new-year")
    page.locator(".case-related a").first.click()
    expect(page.locator("[data-fact=presence]")).to_be_visible()
    page.go_back()
    expect(page.locator("[data-restart]")).to_be_visible()
    page.locator("[data-level=expert]").click()
    for card in (first, second):
        card.locator("[data-field=choice]").first.click()
        card.locator("select").select_option("rule")
    expect(page.locator(".case-board path[stroke-dasharray]")).to_have_count(0)
    expect(reveal).to_be_disabled()
    first.locator('[data-value="90"]').click()
    page.reload()
    expect(first.locator('[data-value="90"]')).to_have_attribute("aria-pressed", "true")
    expect(reveal).to_be_disabled()
    second.locator('[data-value="70"]').click()
    reveal.click()
    expect(page.locator(".case-intro")).to_contain_text("Оценка вероятностей")
    page.locator("[data-restart]").click()
    expect(reveal).to_be_disabled()
    page.locator("[data-level=basic]").click()
    expect(page.locator("[data-restart]")).to_be_visible()
    page.locator("[data-case]").select_option("technotatu")
    expect(page.locator("[data-fact=deposit]")).to_be_visible()
    page.locator("#investigation-tab").press("ArrowRight")
    expect(page.locator("#map-screen")).to_be_visible()


def check_game(page, url):
    page.goto(url + "#game")
    game = page.locator("#game-screen")
    for hero, width, answer, ending in [
        ("2", 320, 0, "Ключи от всех квартир"),
        ("35", 1366, 1, "Старший по подходам"),
    ]:
        page.set_viewport_size({"width": width, "height": 768})
        game.locator(f'[data-hero="{hero}"]').click()
        for turn in range(7):
            expect(game.locator(".g-scene span")).to_have_text(f"Ход {turn + 1} из 7")
            if turn == 2:
                scene = game.locator(".g-story").inner_text()
                page.reload()
                expect(game.locator(".g-story")).to_be_visible()
                assert scene == game.locator(".g-story").inner_text()
            assert game.evaluate("el => el.scrollWidth <= el.clientWidth")
            game.locator(f'[data-move="{answer}"]').click()
        expect(game.locator("h1")).to_have_text(ending)
        expect(game.locator("li")).to_have_count(7)
        assert game.evaluate("el => el.scrollWidth <= el.clientWidth")
        game.locator("[data-menu]").click()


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
        check_investigation(page, url)
        check_game(page, url)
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
