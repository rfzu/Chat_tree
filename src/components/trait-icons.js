/* Hand-drawn 24px pictograms for the community's traits. No external assets. */
(function () {
  "use strict";
  var heart = '<path d="M12 20S3 14.5 3 8.5a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1C21 14.5 12 20 12 20Z"/>';
  var star = '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>';
  var crown = '<path d="m3 7 4 3 5-6 5 6 4-3-2 12H5Z M6 15h12"/>';
  var note = '<path d="M9 17V5l11-2v12 M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>';
  var leaf = '<path d="M5 19C-1 5 12 2 21 3c0 11-4 19-16 16Z M5 19 16 8 M9 15V9 M9 15h6"/>';
  var skull = '<path d="M8 20v-4c-6-3-4-13 4-13s10 10 4 13v4Z M10 17v3 M14 17v3"/><circle cx="9" cy="10" r="1.5"/><circle cx="15" cy="10" r="1.5"/><path d="m11 14 1-2 1 2"/>';
  var moon = '<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/>';
  var beer = '<path d="M5 8h12v12H5Z M17 10h2a3 3 0 0 1 0 6h-2 M8 11v6 M12 11v6 M5 8C1 5 6 1 9 4c3-4 9-1 8 4"/>';
  var flame = '<path d="M13 2c2 6-4 7-1 10 2 1 3-2 3-4 8 8 4 14-3 14S1 15 7 9c-1 5 2 5 3 2 1-3 0-5 3-9Z"/>';
  var shield = '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/>';
  var flag = '<path d="M5 22V3 M5 4c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>';
  var eye = '<path d="M2 12S6 5 12 5s10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>';
  var flower = '<path d="M12 9c-6-9 6-9 0 0 9-6 9 6 0 3 9 6-3 12-3 3-6 9-12-3-3-3-9-6 3-12 6-3Z"/><circle cx="12" cy="12" r="2"/>';
  var spark = '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z"/>';
  var mushroom = '<path d="M3 13a9 9 0 0 1 18 0Z M9 13l-1 8h8l-1-8"/><circle cx="8" cy="9" r="1"/><circle cx="14" cy="7" r="1"/><circle cx="17" cy="10" r="1"/>';
  var bottle = '<path d="M9 3h6 M10 3v5l-4 5v8h12v-8l-4-5V3 M6 14h12 M10 17h4"/>';
  var badgeHeart = '<path d="M17 22s-5-3-5-6a2.5 2.5 0 0 1 5-1 2.5 2.5 0 0 1 5 1c0 3-5 6-5 6Z" fill="var(--icon-bg)"/>';
  var slash = '<path d="m3 3 18 18"/>';
  var icons = {
    "dungeon-master": ["violet", '<path d="m12 2 10 7-4 12H6L2 9Z M12 2 6 21 M12 2l6 19 M2 9h20 M2 9l10 7 10-7 M6 21l6-5 6 5"/>'],
    "misha-tulpa": ["violet", '<path d="M9 22v-5c-5-2-6-10-1-13 6-4 13 1 11 7l3 4h-4v7 M9 9c-3-4-7 1 0 5 7-4 3-9 0-5Z"/>'],
    girl: ["rose", '<circle cx="12" cy="8" r="5"/><path d="M12 13v9 M8 18h8"/>'],
    man: ["blue", '<circle cx="9" cy="15" r="6"/><path d="m13 11 8-8 M15 3h6v6"/>'],
    fem: ["rose", '<circle cx="12" cy="8" r="5"/><path d="M12 13v9 M8 18h8 M10 6v3h4V6 M12 6V4"/>'],
    patriarch: ["gold", shield + '<path d="M12 7v9 M8 10h8 M9 14h6"/>'],
    lovelace: ["rose", heart + '<path d="m2 19 19-14 M17 4l4 1-1 4"/>'],
    metal: ["violet", '<path d="M5 12V5a1.5 1.5 0 0 1 3 0v6-2a1.5 1.5 0 0 1 3 0v2-1a1.5 1.5 0 0 1 3 0v1-6a1.5 1.5 0 0 1 3 0v9l2-2c2-1 3 1 1 3l-5 6H9l-4-5Z"/>'],
    trve: ["violet", '<path d="m3 7 4 3 5-6 5 6 4-3-2 12H5Z M8 14l3 3 5-6"/>'],
    aspid: ["mint", '<path d="M5 19c-6-8 11-2 11-8S5 10 6 5c1-3 8-3 12 0l3 3-4 2 M20 4l-3 3 M18 8h.1 M17 11l4 3 M14 17c3 2 0 5-4 4"/>'],
    "aspid-song": ["mint", note + '<path d="m3 5 2-2 2 2 M5 3v7"/>'],
    "aspid-fan": ["mint", '<path d="M4 13v-2a8 8 0 0 1 16 0v2 M4 11h3v8H4Z M17 11h3v8h-3Z M9 15l3 3 3-3"/>'],
    alt: ["rose", '<path d="M5 20V8l7-5 7 5v12 M8 8l4 3 4-3 M8 14h.1 M16 14h.1 M10 18h4 M3 11l4-1 M17 10l4 1"/>'],
    emo: ["violet", '<path d="M4 12C2 1 21-1 21 11L7 5v12 M5 12c0 12 14 12 14 0 M13 13h.1 M11 18h3 M18 15l2 3-2 2-2-2Z"/>'],
    anime: ["rose", '<path d="m3 11 2-8 5 4h4l5-4 2 8v3a9 9 0 0 1-18 0Z M7 12l2 1-2 1 M17 12l-2 1 2 1 M10 17h4"/>'],
    bdsm: ["rose", '<path d="M3 8c0-6 7-6 9-2 2-4 9-4 9 2l-2 11H5Z M9 6v13 M15 6v13 M9 10l6 3-6 3 6 3"/>'],
    "alt-fan": ["rose", flower + badgeHeart],
    goth: ["violet", '<path d="M3 10V4l5 4 4-5 4 5 5-4v6l-4 3-1 7-4-3-4 3-1-7Z M9 10h.1 M15 10h.1"/>'],
    fisher: ["blue", '<path d="M3 3h15v11a5 5 0 0 1-10 0v-3 M8 11l-2 3 M3 17l-2 3 2 3 M3 20c4-5 10-5 13 0-3 4-9 4-13 0Z M13 19h.1"/>'],
    "goth-king": ["violet", crown + '<path d="m9 12 3-3 3 3-3 3Z"/>'],
    "offline-goth": ["violet", '<path d="M2 8a17 17 0 0 1 20 0 M5 12a12 12 0 0 1 14 0 M8 16a7 7 0 0 1 8 0 M12 20h.1"/>' + slash],
    humor: ["gold", '<circle cx="12" cy="12" r="9"/><path d="M7 14s1 4 5 4 5-4 5-4 M7 9h.1 M16 9h.1"/>'],
    sd: ["blue", '<path d="m5 3 7 4 7-4v15l-7 4-7-4Z M8 8v7c4-2 4 5 0 3 M13 10h2a3 3 0 0 1 0 6h-2Z"/>'],
    joker: ["gold", '<path d="M5 12 3 5l6 3 3-6 3 6 6-3-2 7 M6 12h12v3a6 6 0 0 1-12 0Z M9 16c2 2 4 2 6 0"/><circle cx="3" cy="4" r="1"/><circle cx="21" cy="4" r="1"/>'],
    gym: ["mint", '<path d="M3 8v8 M6 5v14 M6 12h12 M18 5v14 M21 8v8"/>'],
    gamer: ["blue", '<path d="M8 8h8a5 5 0 0 1 5 5c0 2.2-1.4 3.6-3 4L16 20l-2.2-2.2h-3.6L8 20l-2-3c-1.6-.4-3-1.8-3-4a5 5 0 0 1 5-5Z M6.5 12.5h3 M8 11v3 M15.5 12h.1 M17.5 14h.1"/>'],
    "gym-boss": ["gold", '<path d="M3 13v7 M6 11v11 M6 16h12 M18 11v11 M21 13v7 M6 3l3 2 3-3 3 3 3-2-1 5H7Z"/>'],
    los: ["gold", '<path d="M8 10 5 6V2 M5 6 2 4 M16 10l3-4V2 M19 6l3-2 M8 10l-1 7 5 5 5-5-1-7Z M9 14h.1 M15 14h.1 M11 18h2"/>'],
    stalker: ["mint", '<path d="m3 5 3 2v10l-3 2 M21 5l-3 2v10l3 2 M6 7l6-3 6 3 M6 17l6 3 6-3 M12 8v7 M9 12l3 3 3-3"/>'],
    climber: ["blue", '<path d="m2 21 8-15 4 6 3-4 5 13Z M7 12l3 2 3-3 M15 16l2 2 2-2 M5 21h14"/>'],
    bulk: ["gold", '<path d="M3 7h18 M5 4v6 M19 4v6 M5 15h14l2 6H3Z M12 15v3"/><circle cx="12" cy="12" r="3"/>'],
    raver: ["violet", '<path d="m13 2-9 12h7l-1 8 10-12h-8Z M3 4l2 2 M19 18l2 2 M21 4l-2 2 M3 20l2-2"/>'],
    mustache: ["gold", '<path d="M12 13c-4-7-7 2-10-3-1 8 8 10 10 4 2 6 11 4 10-4-3 5-6-4-10 3Z"/>'],
    snow: ["blue", '<path d="m7 4 10 16c3 4 7 1 4-2L11 2C8-2 4 1 7 4Z M9 7l6-4 M14 16l6-4 M6 9l-3 3 M5 10l-2-2 M3 12l-2-2"/>'],
    philia: ["rose", heart + '<path d="M7 11h10 M12 7v9"/>'],
    cabbage: ["mint", '<circle cx="12" cy="12" r="9"/><path d="M12 21C1 13 11 3 12 10c1-7 11 3 0 11 M4 9c3-5 9 1 8 5 M20 9c-3-5-9 1-8 5 M7 4l5 6 5-6"/>'],
    twins: ["blue", '<circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><path d="M2 21v-4a5 5 0 0 1 10 0 5 5 0 0 1 10 0v4 M7 16v5 M17 16v5"/>'],
    kabinka: ["blue", '<path d="M3 3h18v18H3Z M8 3v18 M16 3v18 M5 8h.1 M12 8h.1 M19 8h.1 M5 12v5 M12 12v5 M19 12v5"/>'],
    boxer: ["rose", '<path d="M7 20v-4c-5-1-5-7-1-8V5c0-4 5-4 5 0V4c4-2 9 1 9 5v7l-3 4Z M7 16h13 M7 20h10v3H7Z"/>'],
    fencer: ["blue", '<path d="m5 19 14-14 3-3-1 4L7 20 M3 15l6 6 M2 22l4-4 M3 6l3-3 M4 2v5 M1 4h6"/>'],
    photographer: ["blue", '<path d="M3 7h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="14" r="4"/><path d="M18 10h.1"/>'],
    cook: ["gold", '<path d="M6 14c-7-1-4-10 1-9 1-5 9-5 10 0 6-1 8 8 1 9v7H6Z M6 17h12 M9 12v3 M15 12v3"/>'],
    censorship: ["rose", eye + '<path d="M2 10h20v4H2Z" fill="var(--icon-bg)"/>'],
    dacha: ["mint", '<path d="m2 11 10-8 10 8 M5 9v12h14V9 M10 21v-7h4v7 M18 3v4 M3 17h3 M18 17h3"/>'],
    sber: ["mint", '<circle cx="12" cy="12" r="9"/><path d="m6 11 5 5L22 5 M7 7l4 3 7-6"/>'],
    criminal: ["blue", '<path d="M2 12h20 M7 12v-3a5 5 0 0 1 10 0v3 M4 12v7h16v-7 M9 16h.1 M15 16h.1 M10 20v2h4v-2"/>'],
    snitch: ["blue", shield + '<path d="m12 7 1.4 3 3.3.4-2.4 2.3.6 3.3-2.9-1.6-2.9 1.6.6-3.3-2.4-2.3 3.3-.4Z"/>'],
    alcoholic: ["gold", beer],
    sober: ["mint", beer + slash],
    liberal: ["blue", '<path d="M3 18c7 3 17-2 17-9l2-3-4 1-4-3-1 5-9-5 4 9-5 5Z M7 21l5-3 M17 9h.1"/>'],
    patriot: ["rose", flag],
    orthodox: ["gold", '<path d="M12 2v20 M8 5h8 M5 10h14 M8 16l8 3"/>'],
    satanist: ["rose", '<circle cx="12" cy="12" r="10"/><path d="m12 20 5-15-13 9h16L7 5Z"/>'],
    cunni: ["rose", '<path d="M3 10c3-1 6-5 9-2 3-3 6 1 9 2-3 5-5 8-9 8S6 15 3 10Z M3 10h18 M10 10v9a2 2 0 0 0 4 0v-9"/>'],
    troll: ["mint", mushroom],
    "troll-hater": ["mint", mushroom + slash],
    "likes-plump": ["rose", '<path d="M7 4c-4 5 1 6-2 10-3 4 0 8 7 8s10-4 7-8c-3-4 2-5-2-10 M8 12c2 3 6 3 8 0 M9 18h6"/>' + '<path d="m10 4 2 2 2-2"/>'],
    airfryer: ["gold", '<rect x="5" y="3" width="14" height="18" rx="4"/><path d="M5 10h14 M10 6h4 M10 14h4 M12 14v4 M8 21v1 M16 21v1"/>'],
    unemployed: ["blue", '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V3h8v4 M3 12h18 M10 15h4"/>' + slash],
    italian: ["mint", '<path d="m3 20 7-17c5 1 9 4 11 9Z M9 6c4 1 7 3 9 6 M8 13h.1 M13 15h.1 M12 10h.1 M6 18h.1"/>'],
    astrologer: ["violet", moon + '<path d="m17 2 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>'],
    astronomer: ["blue", '<path d="m4 8 13-5 3 7-13 5Z M2 10l3-1 2 5-3 1 M12 13v4 M12 17l-5 5 M12 17l5 5 M21 2h.1"/>'],
    psychologist: ["violet", '<path d="M9 22v-5c-5-2-6-11-1-14 8-4 13 3 11 8l3 4h-4v7 M9 8c-3-3-5 3 0 6 5-3 3-9 0-6Z"/>'],
    "slav-core": ["gold", '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6 M12 15v6 M3 12h6 M15 12h6"/>'],
    "slav-founder": ["gold", '<path d="M12 22V7 M12 13C4 15 3 7 3 7s8-2 9 6 M12 18c8 2 9-6 9-6s-8-2-9 6 M8 3l4 2 4-2-1 5H9Z"/>'],
    "slav-expelled": ["gold", '<path d="M10 22V5 M10 12C3 13 2 6 2 6s7-2 8 6 M10 18c6 1 7-5 7-5 M16 3l6 6 M22 3l-6 6"/>'],
    "grim-founder": ["violet", '<path d="m4 7 4 2 4-6 4 6 4-2-1 5H5Z M6 12v3a6 6 0 0 0 12 0v-3 M9 15h.1 M15 15h.1 M10 20v2 M14 20v2"/>'],
    "grim-party": ["violet", skull],
    anarchist: ["rose", '<circle cx="12" cy="12" r="9"/><path d="m5 21 7-19 7 19 M4 15h16"/>'],
    "likes-dickpics": ["rose", '<rect x="3" y="3" width="14" height="17" rx="2"/><path d="m5 14 4-4 4 4 2-2 M7 6h.1"/>' + badgeHeart],
    "likes-lovelace": ["rose", '<path d="M12 21s-9-6-9-12c0-6 7-7 9-2 2-5 9-4 9 2 0 6-9 12-9 12Z M6 12l4 3 8-7 M14 8h4v4"/>'],
    "sends-dickpics": ["rose", '<rect x="3" y="7" width="14" height="14" rx="2"/><path d="m5 17 4-5 4 4 M7 10h.1 M13 4h8v8 M21 4l-9 9"/>'],
    merciless: ["rose", '<path d="m12 3 8 3v7c0 5-8 9-8 9s-8-4-8-9V6Z M7 8l10 9 M17 8 7 17 M7 8v4 M17 8v4"/>'],
    scooter: ["mint", '<circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/><path d="M5 19h8l4-15h-5 M17 4l2 15"/>'],
    driver: ["blue", '<path d="m3 11 3-7h12l3 7v8H3Z M3 11h18 M6 15h2 M16 15h2 M5 19v3 M19 19v3"/>'],
    unwashed: ["mint", '<path d="M7 9C-1 18 6 23 10 20 M7 9c2 3 4 5 4 7 M17 3c-6 7-2 11 1 10 M17 3c1 2 3 4 3 6"/>' + slash],
    perfumer: ["violet", '<rect x="6" y="10" width="12" height="12" rx="3"/><path d="M9 10V5h6v5 M9 3h6 M18 6l3-2 M19 9h3 M10 15h4v3h-4Z"/>'],
    "likes-stink": ["mint", '<path d="M5 14c-4-5 4-5 0-10 M11 12c-4-5 4-5 0-10 M17 10c-4-5 4-5 0-9"/>' + badgeHeart],
    belyashi: ["gold", '<path d="M12 2c5 0 9 5 9 10s-4 10-9 10S3 17 3 12 7 2 12 2Z M8 9l4-3 4 3-1 6-3 3-3-3Z M12 10v4 M6 12h.1 M18 12h.1"/>'],
    "rot-founder": ["mint", '<path d="m5 4 3 2 4-4 4 4 3-2-1 5H6Z M5 13c0-5 14-5 14 0v2c0 8-14 8-14 0Z M8 13v3 M12 11v7 M16 13v3"/>'],
    philosopher: ["violet", '<path d="M8 21H4V4h16v17h-4 M8 4v17 M16 4v17 M8 12c0-5 8-5 8 0s-8 5-8 0Z M12 2v20"/>'],
    kozlobar: ["gold", '<path d="M8 9C1 9 1 3 5 2 M16 9c7 0 7-6 3-7 M7 8l5-3 5 3-1 9-4 5-4-5Z M9 12h.1 M15 12h.1 M10 17h4 M12 18v4"/>']
  };

  window.TraitIcons = {
    has: function (id) { return Object.prototype.hasOwnProperty.call(icons, id); },
    create: function (id) {
      var definition = icons[id];
      var badge = document.createElement("span");
      badge.className = "trait-icon trait-icon--" + (definition ? definition[0] : "blue");
      badge.setAttribute("aria-hidden", "true");
      badge.setAttribute("data-trait-icon", id);
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.65");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      // Only the static, hand-authored paths above are inserted as SVG markup.
      svg.innerHTML = definition ? definition[1] : spark;
      badge.appendChild(svg);
      return badge;
    }
  };
}());
