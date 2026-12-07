"""Rebuild shareable event pages from data.json before publishing."""

import json
from html import escape
from pathlib import Path
from urllib.parse import quote


ROOT = Path(__file__).resolve().parents[1]
PUBLIC_BASE = "https://rfzu.github.io/Chat_tree/"


def build(data):
    for event in data["events"]:
        event_id = event["id"]
        if not event_id.isascii() or not event_id.replace("-", "").replace("_", "").isalnum():
            raise ValueError(f"Invalid event ID: {event_id}")
        folder = ROOT / "events" / event_id
        folder.mkdir(parents=True, exist_ok=True)
        title = escape(event["label"])
        description = escape(event.get("text", ""))
        preview = escape(" ".join(event.get("text", "").split())[:200])
        image = quote(event.get("image") or "images/slowiany-logo.png")
        illustration = ""
        if event.get("image"):
            alt = escape(event.get("imageAlt") or event["label"])
            illustration = f'<img class="event-cover" src="../../{image}" alt="{alt}">'
        names = [escape(p["name"]) for p in data["people"] if event_id in p.get("events", [])]
        participants = ""
        if names:
            participants = "<h2>Участники</h2><p>" + ", ".join(names) + "</p>"
        page = f"""<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} — Słowiańy</title>
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Słowiańy">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{preview}">
  <meta property="og:image" content="{PUBLIC_BASE}{image}">
  <meta property="og:url" content="{PUBLIC_BASE}events/{event_id}/">
  <link rel="stylesheet" href="../../styles.css">
  <script src="../share.js" defer></script>
</head>
<body>
  <article class="event-page">
    <a href="../../">Карта Słowiańy</a>
    <h1>{title}</h1>
    {illustration}
    <p>{description}</p>
    {participants}
    <button class="ghost" type="button" id="share-event" hidden>Скопировать ссылку</button>
    <span id="share-status" role="status"></span>
  </article>
</body>
</html>
"""
        (folder / "index.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    build(json.loads((ROOT / "data.json").read_text(encoding="utf-8-sig")))
