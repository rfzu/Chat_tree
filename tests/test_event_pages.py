"""Check event generation, story metadata, portraits and source references."""

import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts import build_event_pages as pages


class EventPageTests(unittest.TestCase):
    def test_new_year_illustrations_and_game_link(self):
        data = json.loads((pages.ROOT / "data.json").read_text(encoding="utf-8"))
        html = (pages.ROOT / "events/voeslav-new-year/index.html").read_text(encoding="utf-8")
        self.assertIn(pages.render_timeline("voeslav-new-year", data), html)
        parts = ["images/events/voeslav-new-year.png", "10 за, 5 против",
                 "media/democracy.png", "media/grinch.png", 'href="https://rfzu.github.io/kapusta3d/"']
        positions = [html.index(part, html.index("<article")) for part in parts]
        self.assertEqual(positions, sorted(positions))

    def test_timeline_link_escapes_text_and_rejects_non_https_urls(self):
        link = {"url": "https://example.org/?x=1&y=2", "label": "Игра <3"}
        timeline = {"steps": [{"id": "game", "title": "Игра", "link": link}]}
        html = pages.render_timeline("sample", {"people": []}, timeline)
        self.assertIn('<a href="https://example.org/?x=1&amp;y=2">Игра &lt;3</a>', html)
        link["url"] = "javascript:alert(1)"
        with self.assertRaises(ValueError):
            pages.render_timeline("sample", {"people": []}, timeline)

    def test_movie_chronicle_references_both_chats_and_keeps_readable_text(self):
        data = json.loads((pages.ROOT / "data.json").read_text(encoding="utf-8"))
        timeline = pages.load_timeline("sober-movie-night")
        folder = pages.ROOT / "materials/events/sober-movie-night"
        sources = json.loads((folder / "sources.json").read_text(encoding="utf-8"))
        self.assertEqual(len({step["id"] for step in timeline["steps"]}), len(timeline["steps"]))
        self.assertEqual({ref.split('/')[0] for step in timeline["steps"] for ref in step["sources"]}, {"2639253722", "5487228091"})
        for step in timeline["steps"]:
            for ref in step["sources"] + step["dateSources"]:
                self.assertIn(ref, sources)
                self.assertTrue(sources[ref]["sentAt"].endswith('+03:00'))
        html = pages.render_timeline("sober-movie-night", data, timeline)
        self.assertIn('id="tired-discussion"', html)
        self.assertIn("Утомили обсуждать", html)
        self.assertIn('src="../../photos/4.jpg"', html)
        self.assertIn('src="../../photos/24.jpg"', html)
        self.assertIn('id="verdict"', html)
        self.assertIn('src="../../photos/2.png"', html)
        self.assertIn('src="../../photos/18.jpg"', html)
        self.assertNotIn("выгрузк", html)
        self.assertNotIn('class="timeline-poll-bar"', html)

    def test_all_event_pages_have_the_site_favicon(self):
        data = json.loads((pages.ROOT / "data.json").read_text(encoding="utf-8"))
        for event in data["events"]:
            with self.subTest(event=event["id"]):
                folder = pages.ROOT / "events" / event["id"]
                html = (folder / "index.html").read_text(encoding="utf-8")
                self.assertIn('<link rel="icon" type="image/png" href="../../images/slowiany-logo.png">', html)
                self.assertTrue((folder / "../../images/slowiany-logo.png").resolve().is_file())

    def test_profile_link_escapes_id_and_handles_unknown_participants(self):
        link = pages.profile_link({"id": "a/b&c"}, "Имя")
        self.assertIn('href="../../character.html?id=a%2Fb%26c"', link)
        self.assertEqual(pages.profile_link({}, "Имя"), "Имя")

    def test_movie_gallery_keeps_old_cover_and_both_images_exist(self):
        data = json.loads((pages.ROOT / "data.json").read_text(encoding="utf-8"))
        event = next(e for e in data["events"] if e["id"] == "sober-movie-night")
        self.assertEqual(event["image"], "images/events/sober-movie-night-afterparty.png")
        self.assertEqual(event["images"][0]["src"], event["image"])
        self.assertEqual(len({image["src"] for image in event["images"]}), 2)
        self.assertEqual(event["images"][1]["src"], "images/events/sober-movie-night.png")
        for image in event["images"]:
            self.assertTrue((pages.ROOT / image["src"]).is_file())
        html = (pages.ROOT / "events/sober-movie-night/index.html").read_text(encoding="utf-8")
        self.assertIn('data-event-gallery', html)
        self.assertIn('event-gallery.js', html)
        self.assertIn('images/events/sober-movie-night-afterparty.png', html)

    def test_poll_uses_original_results_and_escapes_question(self):
        html = pages.render_poll_result({"poll": "Вернуть <участника>?", "votes": {"Да": 24, "Нет": 13}, "total": 37})
        self.assertIn("Вернуть &lt;участника&gt;?", html)
        self.assertIn("24 за", html)
        self.assertIn("13 против", html)
        self.assertIn("Всего голосов: 37", html)
        self.assertIn('width:64.8649%', html)
        self.assertIn('width:35.1351%', html)
        self.assertEqual(pages.render_poll_result({"poll": "?", "votes": {"Да": 0, "Нет": 0}}), "")
        with self.assertRaises(ValueError):
            pages.render_poll_result({"poll": "?", "votes": {"Да": 24, "Нет": 13}, "total": 40})

    def test_cormentor_narrative_and_poll(self):
        data = json.loads((pages.ROOT / "data.json").read_text(encoding="utf-8"))
        html = pages.render_timeline("petersburg-goth-invasion", data)
        self.assertIn('class="timeline-poll-bar"', html)
        self.assertIn("24 за", html)
        self.assertIn("13 против", html)
        for wording in ["выгрузк", "по уточнению пользователя", "не установлены", "Часы самого визита", "незаконченный пункт"]:
            self.assertNotIn(wording, html)

    def test_existing_page_is_unchanged(self):
        data = json.loads((pages.ROOT / "data.json").read_text(encoding="utf-8-sig"))
        chronology = pages.render_timeline("petersburg-goth-invasion", data)
        existing = (pages.ROOT / "events/petersburg-goth-invasion/index.html").read_text(encoding="utf-8")
        self.assertIn(chronology, existing)
        self.assertIn('id="timeline-heading">Хронология</h2>', chronology)

    def test_technotatu_references_and_portraits(self):
        data = json.loads((pages.ROOT / "data.json").read_text(encoding="utf-8-sig"))
        timeline = pages.load_timeline("technotatu")
        sources = json.loads((pages.ROOT / "materials/events/technotatu/sources.json").read_text(encoding="utf-8"))
        people = {p["id"]: p for p in data["people"]}
        self.assertEqual(len({s["id"] for s in timeline["steps"]}), len(timeline["steps"]))
        for step in timeline["steps"]:
            self.assertIsNone(step["occurred"])
            for source in step["sources"]:
                self.assertIn(source, sources)
            for participant in step["participants"]:
                person = people[participant["personId"]]
                self.assertTrue((pages.ROOT / person["photo"]).is_file())
        html = pages.render_timeline("technotatu", data, timeline)
        self.assertEqual(html.count('<section class="timeline-entry'), len(timeline["steps"]))
        self.assertIn('id="deposit"', html)
        self.assertIn('src="../../photos/12.png"', html)
        self.assertIn('src="../../photos/57.png"', html)
        self.assertIn('src="../../photos/4.jpg"', html)
        self.assertNotIn("datetime=", html)
        self.assertNotIn("timeline-shortcuts", html)

    def test_story_build_escapes_text_and_supports_missing_photo(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            materials = root / "materials/events/sample"
            materials.mkdir(parents=True)
            timeline = {
                "presentation": "story", "subtitle": "<script>unsafe</script>",
                "intro": "Dates unknown", "highlights": ["offer"],
                "steps": [{"id": "offer", "title": "<offer>", "note": "A & B",
                           "participants": [{"personId": "1", "name": "<Name>", "action": "<action>"}]}]
            }
            (materials / "timeline.json").write_text(json.dumps(timeline), encoding="utf-8")
            data = {"people": [{"id": "1", "name": "<Name>"}],
                    "events": [{"id": "sample", "label": "<Story>", "text": "A & B"}]}
            with patch.object(pages, "ROOT", root):
                pages.build(data)
            html = (root / "events/sample/index.html").read_text(encoding="utf-8")
            self.assertIn('class="event-page event-page--story"', html)
            self.assertEqual(html.count('id="share-event"'), 1)
            self.assertIn("&lt;script&gt;unsafe&lt;/script&gt;", html)
            self.assertIn("&lt;action&gt;", html)
            self.assertIn("timeline-initials", html)
            self.assertNotIn("<script>unsafe</script>", html)
            self.assertNotIn('class="event-traits"', html)

    def test_traits_appear_with_the_description_and_on_a_story_page(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            materials = root / "materials/events/sample"
            materials.mkdir(parents=True)
            timeline = {
                "presentation": "story", "intro": "Вступление",
                "steps": [{"id": "offer", "title": "Начало", "note": "Текст",
                           "participants": [{"personId": "1", "name": "Имя", "action": "смотрит"}]}]
            }
            (materials / "timeline.json").write_text(json.dumps(timeline), encoding="utf-8")
            data = {
                "people": [{"id": "1", "name": "Имя"}],
                "traits": [{"id": "hiker", "label": "походник"}, {"id": "raver", "label": "<рейвер>"}],
                "events": [
                    {"id": "skazka", "label": "Сказка", "text": "Дождь и грязь", "traits": ["hiker", "raver"]},
                    {"id": "sample", "label": "История", "text": "Коротко", "traits": ["hiker"]},
                    {"id": "plain", "label": "Спор", "text": "Разговор"},
                ],
            }
            with patch.object(pages, "ROOT", root):
                pages.build(data)
            page = (root / "events/skazka/index.html").read_text(encoding="utf-8")
            self.assertLess(page.index("Дождь и грязь"), page.index('class="event-traits"'))
            self.assertIn(">Особенности</h2>", page)
            self.assertIn("походник", page)
            self.assertIn("&lt;рейвер&gt;", page)
            self.assertIn("trait-icons.js", page)
            self.assertIn("DOMContentLoaded", page)
            story = (root / "events/sample/index.html").read_text(encoding="utf-8")
            self.assertLess(story.index("Вступление"), story.index('class="event-traits"'))
            self.assertIn("походник", story)
            plain = (root / "events/plain/index.html").read_text(encoding="utf-8")
            self.assertNotIn('class="event-traits"', plain)
            self.assertNotIn("trait-icons.js", plain)
            data["events"][2]["traits"] = ["missing"]
            with patch.object(pages, "ROOT", root):
                with self.assertRaises(ValueError):
                    pages.build(data)


if __name__ == "__main__":
    unittest.main()
