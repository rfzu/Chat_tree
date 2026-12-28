"""Rebuild shareable event pages from data.json before publishing."""

import json
from html import escape
from pathlib import Path
from urllib.parse import quote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
PUBLIC_BASE = "https://rfzu.github.io/Chat_tree/"


def profile_link(person, name):
    if not person.get("id"):
        return name
    person_id = quote(str(person["id"]), safe="")
    return f'<a href="../../character.html?id={person_id}">{name}</a>'


def load_timeline(event_id):
    materials = ROOT / "materials" / "events" / event_id
    timeline_path = materials / "timeline.json"
    if not timeline_path.exists():
        return None
    return json.loads(timeline_path.read_text(encoding="utf-8-sig"))


def participant_markup(participant, people):
    person = people.get(str(participant.get("personId")), {})
    name = profile_link(person, escape(participant["name"]))
    action = escape(participant["action"])
    if person.get("photo"):
        portrait = f'<img src="../../{quote(person["photo"])}" alt="" loading="lazy">'
    else:
        initials = "".join(word[0] for word in participant["name"].split()[:2]).upper()
        portrait = f'<span class="timeline-initials" aria-hidden="true">{escape(initials)}</span>'
    return f'<li>{portrait}<span><strong>{name}</strong><br>{action}</span></li>'


def render_poll_result(source):
    votes = source.get("votes", {})
    if not votes or any(type(count) is not int or count < 0 for count in votes.values()):
        raise ValueError("Poll votes must be non-negative integers")
    total = sum(votes.values())
    if source.get("total", total) != total:
        raise ValueError("Poll total does not match its results")
    if not total:
        return ""
    labels = {"Да": "за", "Нет": "против"}
    segments = "".join(
        f'<span style="width:{count / total * 100:.4f}%">{count} {escape(labels.get(label, label))}</span>'
        for label, count in votes.items() if count
    )
    description = ", ".join(f"{count} {labels.get(label, label)}" for label, count in votes.items())
    return (f'<div class="timeline-poll"><p class="timeline-poll-question">{escape(source["poll"])}</p>'
            f'<div class="timeline-poll-bar" role="img" aria-label="{escape(description, quote=True)}">{segments}</div>'
            f'<p class="timeline-poll-total">Всего голосов: {total}</p></div>')


def render_timeline(event_id, data, timeline=None):
    timeline = timeline if timeline is not None else load_timeline(event_id)
    if timeline is None:
        return ""
    materials = ROOT / "materials" / "events" / event_id
    media_path = materials / "media" / "index.json"
    media = json.loads(media_path.read_text(encoding="utf-8-sig")) if media_path.exists() else {}
    people = {str(person["id"]): person for person in data["people"]}
    steps = timeline["steps"]
    sources = {}
    if any(step.get("pollSource") for step in steps):
        sources = json.loads((materials / "sources.json").read_text(encoding="utf-8-sig"))
    highlights = set(timeline.get("highlights", ["return", "concert"]))
    shortcuts = "".join(
        f'<a href="#{escape(step["id"], quote=True)}">{escape(step["title"])}</a>'
        for step in steps if step["id"] in highlights
    )
    entries = []
    for step in steps:
        participants = [participant_markup(p, people) for p in step.get("participants", [])]
        image = ""
        if step.get("media"):
            item = media[step["media"]]
            caption = escape(item.get("caption", ""))
            path = quote(item["file"], safe="")
            size = ' class="full-frame"' if item.get("fullFrame") else ""
            image = (f'<figure class="timeline-media"><img{size} src="../../materials/events/'
                     f'{quote(event_id)}/media/{path}" alt="{caption}" loading="lazy">'
                     f'<figcaption>{caption}</figcaption></figure>')
        kind = escape(step.get("kind", ""))
        date = escape(step.get("dateLabel", "Дата неизвестна"))
        date_line = " · ".join(part for part in (date, kind) if part)
        title = escape(step["title"])
        note = escape(step.get("note", ""))
        if link := step.get("link"):
            url = urlsplit(link["url"])
            if url.scheme != "https" or not url.hostname:
                raise ValueError(f"Expected an HTTPS link in {event_id}/{step['id']}")
            note += f' <a href="{escape(link["url"], quote=True)}">{escape(link["label"])}</a>'
        poll = render_poll_result(sources[step["pollSource"]]) if step.get("pollSource") else ""
        step_id = escape(step["id"], quote=True)
        featured = " timeline-featured" if step["id"] in highlights else ""
        entries.append(
            f'<section class="timeline-entry{featured}" id="{step_id}">'
            f'{image}<div class="timeline-entry-content"><p class="timeline-date">{date_line}</p>'
            f'<h3>{title}</h3><ul class="timeline-people">{"".join(participants)}</ul>'
            f'<p>{note}</p>{poll}</div></section>'
        )
    heading = escape(timeline.get("heading", "Хронология"))
    navigation = (f'<nav class="timeline-shortcuts" aria-label="Ключевые эпизоды">{shortcuts}</nav>'
                  if timeline.get("presentation") != "story" else "")
    return (f'<section class="event-timeline" aria-labelledby="timeline-heading">'
            f'<h2 id="timeline-heading">{heading}</h2>'
            f'{navigation}'
            f'<div class="timeline-list">{"".join(entries)}</div></section>')


def render_traits(event, traits):
    ids = event.get("traits") or []
    if not ids:
        return ""
    chips = []
    for trait_id in ids:
        trait = traits.get(trait_id)
        if trait is None:
            raise ValueError(f"{event['id']}: unknown trait {trait_id}")
        chips.append(
            f'<span class="chip" data-trait="{escape(trait_id, quote=True)}">'
            f'<span>{escape(trait["label"])}</span></span>'
        )
    return ('<section class="event-traits" aria-label="Особенности"><h2>Особенности</h2>'
            f'<div class="chips">{"".join(chips)}</div></section>')


def render_story(event, data, timeline, chronology, illustration, traits_html=""):
    people = {str(person["id"]): person for person in data["people"]}
    cast = {}
    for step in timeline["steps"]:
        for participant in step.get("participants", []):
            cast.setdefault(participant["personId"], participant)
    portraits = "".join(participant_markup(p, people) for p in cast.values())
    title = escape(event["label"])
    return f"""  <article class="event-page event-page--story">
    <p class="story-breadcrumb">События / {title}</p>
    <h1>{title}</h1>
    <p class="story-subtitle">{escape(timeline.get('subtitle', ''))}</p>
    <p class="story-intro">{escape(timeline.get('intro', ''))}</p>
    {traits_html}
    <section class="story-cast" aria-labelledby="cast-heading">
      <h2 id="cast-heading">В этой истории</h2>
      <ul class="timeline-people">{portraits}</ul>
    </section>
    <button class="ghost" type="button" id="share-event" hidden>Поделиться</button>
    <span id="share-status" role="status"></span>
    {chronology}
    <p class="story-footer">{escape(timeline.get('footer', ''))}</p>
    <details class="story-illustration"><summary>Иллюстрация события</summary>{illustration}</details>
  </article>"""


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
        gallery = len(event.get("images", [])) > 1
        if gallery:
            items = [{"src": "../../" + quote(item["src"]), "alt": item.get("alt", event["label"])} for item in event["images"]]
            encoded = escape(json.dumps(items, ensure_ascii=False), quote=True)
            illustration = (f'<figure data-event-gallery data-label="{title}" data-images="{encoded}">'
                            f'<img class="event-cover" src="{items[0]["src"]}" alt="{escape(items[0]["alt"])}"></figure>')
        traits = {trait["id"]: trait for trait in data.get("traits", [])}
        traits_html = render_traits(event, traits)
        trait_script = """  <script src="../../src/components/trait-icons.js" defer></script>
  <script>
    document.addEventListener("DOMContentLoaded", function () {
      document.querySelectorAll(".event-traits [data-trait]").forEach(function (chip) {
        chip.prepend(TraitIcons.create(chip.getAttribute("data-trait")));
      });
    });
  </script>
""" if traits_html else ""
        names = [
            profile_link(p, escape(p["name"])) for p in data["people"] if event_id in p.get("events", [])
        ]
        participants = ""
        if names:
            participants = '<h2>Участники</h2><ul class="event-people">' + "".join(
                f"<li>{name}</li>" for name in names
            ) + "</ul>"
        timeline_data = load_timeline(event_id)
        timeline = render_timeline(event_id, data, timeline_data)
        story = timeline_data is not None and timeline_data.get("presentation") == "story"
        page = f"""<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{title} — Słowiańy</title>
  <link rel="icon" type="image/png" href="../../images/slowiany-logo.png">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Słowiańy">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{preview}">
  <meta property="og:image" content="{PUBLIC_BASE}{image}">
  <meta property="og:url" content="{PUBLIC_BASE}events/{event_id}/">
  <link rel="stylesheet" href="../../styles/base.css?v=20261212-refactor">
  <link rel="stylesheet" href="../../styles/events.css?v=20261212-refactor">
  <script src="../share.js" defer></script>
{('  <script src="../../src/components/event-gallery.js?v=20261209-gallery" defer></script>' + chr(10)) if gallery else ''}{trait_script}</head>
<body>
  <header class="story-top">
    <a class="story-brand" href="../../"><img src="../../images/slowiany-logo.png" alt=""> Słowiańy</a>
    <a href="../../#map">К карте</a>
  </header>
  <article class="event-page">
    <h1>{title}</h1>
    {illustration}
    <p>{description}</p>
    {traits_html}
{("    " + timeline + chr(10)) if timeline else ""}    {participants}
    <button class="ghost" type="button" id="share-event" hidden>Скопировать ссылку</button>
    <span id="share-status" role="status"></span>
  </article>
</body>
</html>
"""
        if story:
            start = page.index('  <article class="event-page">')
            end = page.index("  </article>", start) + len("  </article>")
            page = page[:start] + render_story(event, data, timeline_data, timeline, illustration, traits_html) + page[end:]
        (folder / "index.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    build(json.loads((ROOT / "data.json").read_text(encoding="utf-8-sig")))
