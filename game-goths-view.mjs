import { assets, breakingPoint, endings, failedConcert, gothKing, oaths, paths } from './game-goths.mjs';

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
  const cause = s.end === 'leave' ? failedConcert(s) + ' ' : '';
  const victory = ['power', 'friends', 'secret'].includes(s.end);
  const coda = [];
  if (s.truth === 'blame') coda.push('Моё последнее сообщение Скаю так и осталось с одной галочкой.');
  else if (s.end !== 'stress' && s.chair === 'sky') coda.push('После концерта Скай вернул мне гитару. «За те десять минут спасибо. Я знаю, как ты хотел сыграть сам».');
  if (s.kept === false && s.end !== 'stress') coda.push('Я перечитал своё первое сообщение за вечер. ' + oaths[s.vow] + '. Этого обещания я не сдержал.');
  else if (s.end === 'power' && s.tape === 'whole') coda.push('Ешка сохранила оригинал. Мы договорились вернуть голоса девушек в переиздание альбома.');
  return `<main class="g-end north">
    <header>${panorama(victory ? 3 : s.end === 'stress' ? 1 : 0)}
    ${victory ? crown : portrait('5')}<div>${result} · Андрей Киселев</div>
    <h1 tabindex="-1">${title}</h1><p>${cause}${body}</p>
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

function ledger(s, data, escape) {
  const p = paths(s);
  const skills = Object.entries(gothKing.council).map(([key, [id, name]]) => {
    const trait = gothKing.traits[key];
    const person = data.people.find(p => p.id === id);
    if (!person?.traits.includes(trait)) return '';
    const label = data.traits.find(t => t.id === trait)?.label;
    const role = {
      esha: 'Знает участников первой вечеринки. Может собрать подписи или позвать певиц на репетицию.',
      dj: 'Играет в группе и представляет интересы московских музыкантов.',
      sky: 'Обследовал «Север», пока кинотеатр стоял заброшенным. Знает, где хранится запасной усилитель.'
    };
    return label ? `<p><b>${name} · ${escape(label)}</b><br>${role[key]}</p>` : '';
  }).join('');
  function route(label, missing) {
    return `<p><b>${label}</b> · ${missing.length ? missing.join('. ') : 'есть поддержка'}</p>`;
  }
  const promise = s.kept == null ? 'Моё обещание' : s.kept ? 'Слово сдержано' : 'Обещание нарушено';
  return `<section class="north-ledger">
    ${s.vow ? `<h3>${promise}</h3><p>${oaths[s.vow]}</p>` : ''}
    ${[...new Set([s.asset, s.extra].filter(Boolean))].map(a => `<p>✦ ${assets[a]}</p>`).join('')}
    <h3>К полуночи</h3>
    ${route('Выборы', p.power)}${route('Союз', p.friends)}
    <details><summary>Как получить поддержку</summary>
      <p>Соратник с доверием +2 и выше на вашей стороне. Для победы на выборах нужны звук в зале, поддержка Ешки или Ская и голоса, которые подтвердит Джиза. Вместо него можно предъявить подписи.</p>
      <p>Для союза нужны звук во дворе, согласие Ешки и помощь Ская. Если хор уже репетировал вместе, он справится без Ская.</p>
      <p>Нарушенное обещание снижает доверие и повышает стресс. При ${breakingPoint} Король потеряет рассудок и удалит чат.</p>
    </details>
    <details><summary>Перки соратников</summary>${skills}</details>
  </section>`;
}

export function renderGoths(s, { portrait, score, crown, data, escape }) {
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
      ${ledger(s, data, escape)}
      ${s.log.length ? `<details class="north-history"><summary>Путь Короля · ${s.log.length}</summary>${journal(s)}</details>` : ''}
      <button data-menu>Выбор героя</button>
    </aside>
  </div>`;
}
