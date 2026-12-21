"""CLI integration tests: use temporary data, never the project's data.json."""

from contextlib import redirect_stderr, redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest

from scripts import data_tool


class DataToolTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "data.json"
        self.data = {
            "actual_count": 2,
            "people": [
                {"id": "1", "name": "Первый", "traits": ["metal"], "events": []},
                {"id": "2", "name": "Второй", "traits": [], "events": ["party"]},
            ],
            "traits": [{"id": "metal", "label": "металлист"}],
            "events": [{"id": "party", "label": "Вечеринка"}],
            "traitRules": [{"from": "metal", "to": "metal", "score": 1}],
            "eventRules": [],
            "pairs": [],
            "bondPerks": [{"id": "dating", "score": 3}],
            "bonds": [{"a": "1", "b": "2", "perkId": "dating"}],
            "notes": [{"a": "1", "b": "2", "from": "2", "to": "1", "score": -1}],
        }
        self.write()

    def write(self):
        self.path.write_text(json.dumps(self.data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def call(self, *args):
        output, error = io.StringIO(), io.StringIO()
        with redirect_stdout(output), redirect_stderr(error):
            code = data_tool.main(["--file", str(self.path), *args])
        return code, output.getvalue(), error.getvalue()

    def read(self):
        return json.loads(self.path.read_text(encoding="utf-8-sig"))

    def test_inspection_does_not_write(self):
        original = self.path.read_bytes()
        self.assertEqual(self.call("validate")[0], 0)
        person = json.loads(self.call("person", "1")[1])
        self.assertEqual(person["person"]["name"], "Первый")
        self.assertEqual(len(person["bonds"]), 1)
        self.assertEqual(len(person["notes"]), 1)
        event = json.loads(self.call("event", "party")[1])
        self.assertEqual(event["people"], [{"id": "2", "name": "Второй"}])
        trait = json.loads(self.call("trait", "metal")[1])
        self.assertEqual(len(trait["rules"]), 1)
        self.assertEqual(self.path.read_bytes(), original)

    def test_assignments_are_idempotent(self):
        for command, target, field in (("add-trait", "metal", "traits"), ("add-event", "party", "events")):
            self.assertEqual(self.call(command, "2" if field == "traits" else "1", target)[0], 0)
            before = self.path.read_bytes()
            self.assertEqual(self.call(command, "2" if field == "traits" else "1", target)[0], 0)
            self.assertEqual(self.path.read_bytes(), before)
        self.assertEqual(self.read()["people"][1]["traits"], ["metal"])
        self.assertEqual(self.read()["people"][0]["events"], ["party"])

    def test_pair_is_directed_and_allows_multiple_reasons(self):
        args = ("add-pair", "1", "2", "-2", "Ссора", "--event", "party")
        self.assertEqual(self.call(*args)[0], 0)
        before = self.path.read_bytes()
        self.assertEqual(self.call(*args)[0], 0)
        self.assertEqual(self.path.read_bytes(), before)
        self.assertEqual(self.call("add-pair", "1", "2", "1", "Музыка", "--trait", "metal")[0], 0)
        pairs = self.read()["pairs"]
        self.assertEqual(len(pairs), 2)
        self.assertEqual(pairs[0], {"from": "1", "to": "2", "score": -2, "reason": "Ссора", "event": "party"})

    def test_bad_edits_leave_file_untouched(self):
        original = self.path.read_bytes()
        for args in (("add-event", "1", "missing"),
                     ("add-trait", "missing", "metal"),
                     ("add-pair", "1", "2", "1", "X", "--trait", "missing"),
                     ("add-pair", "1", "1", "1", "X"),
                     ("add-pair", "1", "2", "1", " ")):
            with self.subTest(args=args):
                self.assertEqual(self.call(*args)[0], 1)
                self.assertEqual(self.path.read_bytes(), original)

    def test_bom_crlf_and_unicode_survive_write(self):
        text = self.path.read_text(encoding="utf-8").replace("\n", "\r\n")
        self.path.write_bytes(b"\xef\xbb\xbf" + text.encode("utf-8"))
        self.assertEqual(self.call("add-trait", "2", "metal")[0], 0)
        raw = self.path.read_bytes()
        self.assertTrue(raw.startswith(b"\xef\xbb\xbf"))
        self.assertNotIn(b"\n", raw.replace(b"\r\n", b""))
        self.assertEqual(self.read()["people"][0]["name"], "Первый")

    def test_validation_finds_broken_references_duplicates_and_scores(self):
        self.data["people"][0]["traits"] += ["metal", "missing"]
        self.data["traits"].append(dict(self.data["traits"][0]))
        self.data["traitRules"][0]["alsoLacks"] = ["missing"]
        self.data["pairs"] = [{"from": "missing", "to": "2", "score": True}] * 2
        self.data["bonds"].append({"a": "2", "b": "1", "perkId": "dating"})
        self.data["actual_count"] = 3
        self.write()
        original = self.path.read_bytes()
        code, _, error = self.call("validate")
        self.assertEqual(code, 1)
        for fragment in ("actual_count", "повтор id", "повтор записи", "alsoLacks", "неизвестный ID", "конечное число"):
            self.assertIn(fragment, error)
        self.assertEqual(self.call("add-event", "1", "party")[0], 1)
        self.assertEqual(self.path.read_bytes(), original)

    def test_event_traits_must_reference_known_perks(self):
        self.data["events"][0]["traits"] = ["metal", "missing"]
        self.write()
        code, _, error = self.call("validate")
        self.assertEqual(code, 1)
        self.assertIn("events[party].traits", error)
        self.assertIn("missing", error)

    def test_malformed_documents_are_reported(self):
        for value in ([], {"people": "bad"}):
            self.path.write_text(json.dumps(value), encoding="utf-8")
            self.assertEqual(self.call("validate")[0], 1)
        self.path.write_text("{", encoding="utf-8")
        self.assertEqual(self.call("validate")[0], 1)

    def test_write_failure_keeps_original_and_cleans_tempfile(self):
        from unittest.mock import patch

        original = self.path.read_bytes()
        with patch.object(data_tool.os, "replace", side_effect=OSError("test write failure")):
            self.assertEqual(self.call("add-event", "1", "party")[0], 1)
        self.assertEqual(self.path.read_bytes(), original)
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])


if __name__ == "__main__":
    unittest.main()
