import { assets, breakingPoint, endings, gothKing, oaths, paths } from './game-goths.mjs';

// Четыре панорамы в одном файле, сверху вниз.
export function panorama(frame) {
  return `<span aria-hidden="true" class="north-art" style="--frame:${frame}"></span>`;
}

function journal(s) {
  return `<ol class="north-log">${s.log.map(q => `<li>
    ${panorama(q.art)}
    <div><small>${q.time} · ${q.title}</small><h3>${q.label}</h3>
    <p>${q.consequence}</p></div></li>`).join('')}</ol>`;
}

function epilogue(s, portrait, crown) {
  const [result, title, body] = endings[s.end];
  const victory = ['power', 'friends', 'secret'].includes(s.end);
  const coda = [];
  if (s.truth === 'blame') coda.push('Моё последнее сообщение Скаю так и осталось с одной галочкой.');
  else if (s.end !== 'stress' && s.chair === 'sky') coda.push('Под утро Скай прислал мне запись моего последнего выхода. Он оставил в песне целый куплет для меня.');
  if (s.kept === false && s.end !== 'stress') coda.push('В телефоне до сих пор хранится снимок двух моих сообщений. Клятва и приказ.');
  else if (s.end === 'power' && s.tape === 'whole') coda.push('Ешка обещала дать послушать плёнку, когда соберутся все семеро.');
  return `<main class="g-end north">
    <header>${panorama(victory ? 3 : s.end === 'stress' ? 1 : 0)}
    ${victory ? crown : portrait('5')}<div>${result} · Андрей Киселев</div>
    <h1 tabindex="-1">${title}</h1><p>${body}</p>
    ${coda.length ? `<p><i>${coda.join(' ')}</i></p>` : ''}</header>
    <button data-menu>Сыграть снова</button>
    <h2>Путь Короля</h2>${journal(s)}<button data-menu>Выбор героя</button>
  </main>`;
}

function court(s, portrait, score) {
  return `<section class="north-court" aria-label="Совет">
    ${Object.entries(gothKing.council).map(([name, [id, label]]) => {
      const lost = name === 'sky' && s.truth === 'blame';
      return `<div>${portrait(id)}<span>${label}<b class="${!lost && s.trust[name] >= 2 ? 'loyal' : ''}">${lost ? 'Ушёл' : score(s.trust[name])}</b></span></div>`;
    }).join('')}
    <div>Стресс <b>${s.stress} / ${breakingPoint}</b>
      <progress aria-label="Стресс" value="${s.stress}" max="${breakingPoint}"></progress>
    </div></section>`;
}

function ledger(s) {
  const p = paths(s);
  function route(label, missing) {
    return `<p><b>${label}</b> · ${missing.length ? missing.join(', ') : 'есть поддержка'}</p>`;
  }
  const promise = s.kept == null ? 'Клятва' : s.kept ? 'Слово сдержано' : 'Клятва нарушена';
  return `<section class="north-ledger">
    ${s.vow ? `<h3>${promise}</h3><p>${oaths[s.vow]}</p>` : ''}
    ${[...new Set([s.asset, s.extra].filter(Boolean))].map(a => `<p>✦ ${assets[a]}</p>`).join('')}
    <h3>К полуночи</h3>
    ${route('Отпор', p.power)}${route('Мир', p.friends)}
    <details><summary>Как получить поддержку</summary>
      <p>При доверии от +2 соратник поддержит вас. Для выборов в зале нужны Джиза и ещё один голос совета. Чтобы объединить города, нужны Ешка, Скай и звук во дворе.</p>
      <p>Нарушение клятвы отнимает доверие и повышает стресс. При ${breakingPoint} Король потеряет рассудок и удалит чат.</p>
    </details>
  </section>`;
}

export function renderGoths(s, { portrait, score, crown }) {
  if (s.end) return epilogue(s, portrait, crown);
  const q = s.current;
  const previous = s.log.at(-1);
  return `<div class="g-board north">
    <main>
      <div class="north-shot">${panorama(q.art)}<span>${q.time} · Глава ${s.log.length + 1} из ${s.rounds}</span></div>
      <div class="g-story">
        <h1 tabindex="-1">${q.title}</h1>
        <p>${q.narration}</p>
        <ol class="g-chat" aria-label="Готочат">${q.lines.map(([name, line]) =>
          `<li><b>${name}</b> ${line}</li>`).join('')}</ol>
        ${q.choices.map((c,i) => `<button data-move="${i}" class="${c.danger ? 'north-risk' : ''}">
          <span>${c.label}</span><small>${c.hint}
          ${c.effects ? `<em>${c.effects}</em>` : ''}
          ${c.warning ? `<strong>${c.warning}</strong>` : ''}</small></button>`).join('')}
      </div>
    </main>
    <aside>
      <div class="g-player">${portrait(s.id)}<div><h2>Андрей Киселев</h2><i>${gothKing.title}</i></div></div>
      ${court(s, portrait, score)}
      ${previous ? `<p class="north-memory">${previous.consequence}</p>` : ''}
      ${ledger(s)}
      ${s.log.length ? `<details class="north-history"><summary>Путь Короля · ${s.log.length}</summary>${journal(s)}</details>` : ''}
      <button data-menu>Выбор героя</button>
    </aside>
  </div>`;
}
