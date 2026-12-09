"""Targeted inspection and validated edits of data.json; no dependencies."""

import argparse
import json
import math
import os
from pathlib import Path
import sys
import tempfile

DEFAULT_FILE = Path(__file__).resolve().parents[1] / "data.json"
CATALOGS = ("people", "traits", "events", "bondPerks")
COLLECTIONS = CATALOGS + ("traitRules", "eventRules", "pairs", "bonds", "notes")


def validate(data):
    errors = []
    if not isinstance(data, dict):
        return ["Корень JSON должен быть объектом"]
    for key in COLLECTIONS:
        if not isinstance(data.get(key), list):
            errors.append(f"{key}: ожидается массив")
        elif any(not isinstance(item, dict) for item in data[key]):
            errors.append(f"{key}: записи должны быть объектами")
    if errors:
        return errors
    ids = {}
    for key in CATALOGS:
        ids[key] = set()
        for i, item in enumerate(data[key]):
            ident = item.get("id")
            if not isinstance(ident, str) or not ident:
                errors.append(f"{key}[{i}]: нужен непустой строковый id")
            elif ident in ids[key]:
                errors.append(f"{key}: повтор id {ident}")
            else:
                ids[key].add(ident)
    if type(data.get("actual_count")) is not int or data["actual_count"] != len(data["people"]):
        errors.append("actual_count не совпадает с количеством people")

    def ref(value, catalog, location):
        if not isinstance(value, str) or value not in ids[catalog]:
            errors.append(f"{location}: неизвестный ID {value!r} в {catalog}")

    def score(item, location):
        value = item.get("score")
        if type(value) not in (int, float) or not math.isfinite(value):
            errors.append(f"{location}.score: ожидается конечное число")

    for person in data["people"]:
        for key in ("traits", "events"):
            values = person.get(key, [])
            location = f"people[{person.get('id')}].{key}"
            if not isinstance(values, list):
                errors.append(f"{location}: ожидается массив ID")
                continue
            seen = set()
            for value in values:
                ref(value, key, location)
                encoded = json.dumps(value, sort_keys=True)
                if encoded in seen:
                    errors.append(f"{location}: повтор {value!r}")
                seen.add(encoded)

    for event in data["events"]:
        if "traits" not in event:
            continue
        values = event["traits"]
        location = f"events[{event.get('id')}].traits"
        if not isinstance(values, list):
            errors.append(f"{location}: ожидается массив ID")
            continue
        seen = set()
        for value in values:
            ref(value, "traits", location)
            encoded = json.dumps(value, sort_keys=True)
            if encoded in seen:
                errors.append(f"{location}: повтор {value!r}")
            seen.add(encoded)

    for key, catalog in (("traitRules", "traits"), ("eventRules", "events")):
        seen = set()
        for i, rule in enumerate(data[key]):
            location = f"{key}[{i}]"
            encoded = json.dumps(rule, sort_keys=True, ensure_ascii=False)
            if encoded in seen:
                errors.append(f"{location}: повтор записи")
            seen.add(encoded)
            score(rule, location)
            if not rule.get("fromAll") or "from" in rule:
                ref(rule.get("from"), catalog, location + ".from")
            if not (rule.get("toAll") or rule.get("toWord")) or "to" in rule:
                ref(rule.get("to"), catalog, location + ".to")
            for field in ("fromAlso", "fromAlsoLacks", "alsoHas", "alsoLacks"):
                if field in rule:
                    values = rule[field] if isinstance(rule[field], list) else [rule[field]]
                    for value in values:
                        ref(value, catalog, location + "." + field)

    for key in ("pairs", "notes", "bonds"):
        seen = set()
        for i, item in enumerate(data[key]):
            location = f"{key}[{i}]"
            encoded = json.dumps(item, sort_keys=True, ensure_ascii=False)
            # Bonds are undirected, even if a/b are reversed.
            if key == "bonds":
                encoded = json.dumps([sorted([str(item.get('a')), str(item.get('b'))]), item.get('perkId')])
            if encoded in seen:
                errors.append(f"{location}: повтор записи")
            seen.add(encoded)
            if key == "bonds":
                fields = ("a", "b")
                ref(item.get("perkId"), "bondPerks", location + ".perkId")
            elif key == "pairs" or "from" in item or "to" in item:
                fields = ("from", "to")
            elif "a" in item or "b" in item:
                fields = ("a", "b")
            else:
                fields = ("person",)
            for field in fields:
                ref(item.get(field), "people", location + "." + field)
            # Legacy notes may contain both a/b and from/to.
            for field in ("a", "b", "person"):
                if field in item and field not in fields:
                    ref(item[field], "people", location + "." + field)
            if len(fields) == 2 and item.get(fields[0]) == item.get(fields[1]):
                errors.append(f"{location}: связь с самим собой")
            if key == "pairs" or "score" in item:
                score(item, location)
            for field, catalog in (("trait", "traits"), ("event", "events")):
                if field in item:
                    ref(item[field], catalog, location + "." + field)
    for i, item in enumerate(data["bondPerks"]):
        score(item, f"bondPerks[{i}]")
    return errors


def find(data, catalog, ident):
    for item in data[catalog]:
        if item.get("id") == ident:
            return item
    raise ValueError(f"Неизвестный ID {ident!r} в {catalog}")


def rule_mentions(rule, ident, trait=None):
    for field in ("from", "to", "fromAlso", "fromAlsoLacks", "alsoHas", "alsoLacks"):
        value = rule.get(field, [])
        if ident in (value if isinstance(value, list) else [value]):
            return True
    return bool(trait and rule.get("toWord") and
                str(rule["toWord"]).lower() in trait.get("label", "").lower())


def save(path, data, original):
    """Replace atomically, preserving BOM and line endings of the source."""
    newline = "\r\n" if b"\r\n" in original else "\n"
    content = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").replace("\n", newline)
    payload = content.encode("utf-8")
    if original.startswith(b"\xef\xbb\xbf"):
        payload = b"\xef\xbb\xbf" + payload
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as handle:
        temp = Path(handle.name)
        handle.write(payload)
    try:
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def parser():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--file", type=Path, default=DEFAULT_FILE, help="JSON file (default: project data.json)")
    commands = cli.add_subparsers(dest="command", required=True)
    commands.add_parser("validate", help="Check IDs, references, scores, duplicates and count")
    for command in ("person", "event", "trait"):
        sub = commands.add_parser(command, help=f"Show {command} and related records")
        sub.add_argument("id")
    for command, target in (("add-trait", "trait"), ("add-event", "event")):
        sub = commands.add_parser(command, help=f"Assign {target} to person (idempotent)")
        sub.add_argument("person")
        sub.add_argument(target)
    sub = commands.add_parser("add-pair", help="Add one directed contribution (idempotent)")
    sub.add_argument("from_id")
    sub.add_argument("to_id")
    sub.add_argument("score", type=int, choices=range(-5, 6))
    sub.add_argument("reason")
    scope = sub.add_mutually_exclusive_group()
    scope.add_argument("--event")
    scope.add_argument("--trait")
    return cli


def run(args):
    original = args.file.read_bytes()
    data = json.loads(original.decode("utf-8-sig"))
    errors = validate(data)
    if errors:
        raise ValueError("Ошибки данных:\n" + "\n".join(errors))
    command = args.command
    if command == "validate":
        print("OK: " + ", ".join(f"{key}={len(data[key])}" for key in COLLECTIONS))
        return
    if command in ("person", "event", "trait"):
        catalog = {"person": "people", "event": "events", "trait": "traits"}[command]
        item = find(data, catalog, args.id)
        result = {command: item}
        if command == "person":
            for key in ("traits", "events"):
                result[key] = [find(data, key, ident) for ident in item.get(key, [])]
            for key in ("pairs", "bonds", "notes"):
                result[key] = [record for record in data[key] if any(record.get(field) == args.id for field in ("from", "to", "a", "b", "person"))]
        else:
            result["people"] = [{"id": p["id"], "name": p["name"]} for p in data["people"] if args.id in p.get(catalog, [])]
            result["pairs"] = [p for p in data["pairs"] if p.get(command) == args.id]
            result["notes"] = [p for p in data["notes"] if p.get(command) == args.id]
            rule_key = "eventRules" if command == "event" else "traitRules"
            result["rules"] = [r for r in data[rule_key]
                               if rule_mentions(r, args.id, item if command == "trait" else None)]
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return
    if command in ("add-trait", "add-event"):
        key = "traits" if command == "add-trait" else "events"
        ident = args.trait if command == "add-trait" else args.event
        person = find(data, "people", args.person)
        find(data, key, ident)
        target = person.setdefault(key, [])
        entry = ident
    else:
        find(data, "people", args.from_id)
        find(data, "people", args.to_id)
        if not args.reason.strip():
            raise ValueError("Причина не должна быть пустой")
        entry = {"from": args.from_id, "to": args.to_id, "score": args.score, "reason": args.reason}
        for field, catalog in (("event", "events"), ("trait", "traits")):
            ident = getattr(args, field)
            if ident is not None:
                find(data, catalog, ident)
                entry[field] = ident
        target = data["pairs"]
    if entry in target:
        print("Без изменений: запись уже существует")
        return
    target.append(entry)
    errors = validate(data)
    if errors:
        raise ValueError("Запись отменена:\n" + "\n".join(errors))
    save(args.file, data, original)
    print("Сохранено: " + json.dumps(entry, ensure_ascii=False))
    if command == "add-event":
        print("Обновите страницы: python scripts/build_event_pages.py")


def main(argv=None):
    args = parser().parse_args(argv)
    try:
        run(args)
        return 0
    except (OSError, ValueError, KeyError) as error:
        print(str(error), file=sys.stderr)
        return 1


if __name__ == "__main__":
    # Windows pipes may default to a code page without Unicode punctuation.
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main())
