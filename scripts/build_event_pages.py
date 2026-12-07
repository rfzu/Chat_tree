"""Rebuild shareable event pages from data.json before publishing."""

import json
from html import escape
from pathlib import Path
from urllib.parse import quote


ROOT = Path(__file__).resolve().parents[1]
PUBLIC_BASE = "https://rfzu.github.io/Chat_tree/"



def render_timeline(event_id, data):
    materials = ROOT / "materials" / "events" / event_id
    timeline_path = materials / "timeline.json"
    if not timeline_path.exists():
        return ""

    timeline = json.loads(timeline_path.read_text(encoding="utf-8-sig"))
    media_path = materials / "media" / "index.json"
    media = json.loads(media_path.read_text(encoding="utf-8-sig")) if media_path.exists() else {}
    people = {str(person["id"]): person for person in data["people"]}
    steps = timeline["steps"]
    highlights = {"return", "concert"}
    shortcuts = "".join(
        f'<a href="#{escape(step["id"], quote=True)}">{escape(step["title"])}</a>'
        for step in steps if step["id"] in highlights
    )
    entries = []
    for step in steps:
        participants = []
        for participant in step.get("participants", []):
            person = people.get(str(participant.get("personId")), {})
            name = escape(participant["name"])
            action = escape(participant["action"])
            if person.get("photo"):
                portrait = f'<img src="../../{quote(person["photo"])}" alt="" loading="lazy">'
            else:
                initials = "".join(word[0] for word in participant["name"].split()[:2]).upper()
                portrait = f'<span class="timeline-initials" aria-hidden="true">{escape(initials)}</span>'
            participants.append(
                f'<li>{portrait}<span><strong>{name}</strong><br>{action}</span></li>'
            )
        image = ""
        if step.get("media"):
            item = media[step["media"]]
            caption = escape(item.get("caption", ""))
            path = quote(item["file"], safe="")
            image = (f'<figure class="timeline-media"><img src="../../materials/events/'
                     f'{quote(event_id)}/media/{path}" alt="{caption}" loading="lazy">'
                     f'<figcaption>{caption}</figcaption></figure>')
        kind = escape(step.get("kind", ""))
        date = escape(step.get("dateLabel", "Дата неизвестна"))
        title = escape(step["title"])
        note = escape(step.get("note", ""))
        step_id = escape(step["id"], quote=True)
        featured = " timeline-featured" if step["id"] in highlights else ""
        entries.append(
            f'<section class="timeline-entry{featured}" id="{step_id}">'
            f'{image}<div class="timeline-entry-content"><p class="timeline-date">{date} · {kind}</p>'
            f'<h3>{title}</h3><ul class="timeline-people">{"".join(participants)}</ul>'
            f'<p>{note}</p></div></section>'
        )
    return (f'<section class="event-timeline" aria-labelledby="timeline-heading">'
            f'<h2 id="timeline-heading">Хронология</h2>'
            f'<nav class="timeline-shortcuts" aria-label="Ключевые эпизоды">{shortcuts}</nav>'
            f'<div class="timeline-list">{"".join(entries)}</div></section>')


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
        timeline = render_timeline(event_id, data)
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
{("    " + timeline + chr(10)) if timeline else ""}    {participants}
    <button class="ghost" type="button" id="share-event" hidden>Скопировать ссылку</button>
    <span id="share-status" role="status"></span>
  </article>
</body>
</html>
"""
        (folder / "index.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    build(json.loads((ROOT / "data.json").read_text(encoding="utf-8-sig")))
