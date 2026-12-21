import { assets, breakingPoint, drinkLimit, endings, failedTruce, gothKing, oaths, paths } from './game-goths.mjs';

// Два листа по четыре сцены.
export function panorama(frame) {
  return `<span aria-hidden="true" class="north-art${frame >= 4 ? ' bar-night' : ''}" style="--frame:${frame % 4}"></span>`;
}

function journal(s) {
  return `<ol class="north-log">${s.log.map(q => `<li>
    ${panorama(q.art)}
    <div><small>${q.time} · ${q.title} · Кружек пива: ${q.beers}</small><h3>${q.label}</h3>
    <p>${q.consequence}</p></div></li>`).join('')}</ol>`;
}

function epilogue(s, portrait, crown) {
  const [result, title, body] = endings[s.end];
  const cause = s.end === 'leave' ? failedTruce(s) + ' ' : '';
  const victory = ['power', 'friends', 'secret'].includes(s.end);
  const coda = [];
  if (s.truth === 'blame') coda.push('Моё последнее сообщение Скаю так и осталось с одной галочкой.');
  else if (s.end !== 'stress' && s.chair === 'sky') coda.push('По дороге домой Скай прислал мне голосовое. «Андрюх, спасибо, что дал договорить. Обычно все ждут, что я сейчас опять что-нибудь выкину».');
  if (s.kept === false && s.end !== 'stress') coda.push('Я перечитал своё первое сообщение за вечер. ' + oaths[s.vow] + '. Этого обещания я не сдержал.');
  if (s.beers >= drinkLimit && s.end === 'power') coda.push('Под протоколом стоит подпись ' + (s.asset === 'deputy' ? 'Игоря' : 'Ешки') + '. После третьей кружки я уже не мог вести голосование.');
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

function ledger(s, data, escape, portrait) {
  const p = paths(s);
  const skills = Object.entries(gothKing.council).map(([key, [id, name]]) => {
    const trait = gothKing.traits[key];
    const person = data.people.find(p => p.id === id);
    if (!person?.traits.includes(trait)) return '';
    const label = data.traits.find(t => t.id === trait)?.label;
    const role = {
      esha: 'Умеет мирить гостей ещё со времён Grim Party. Может договориться с ними и провести опрос.',
      dj: 'Завсегдатай Козлобара. Может подтвердить, что происходило за столом.',
      sky: 'Питерские шизы считают его своим. Может примирить оба чата.'
    };
    return label ? `<p><b>${name} · ${escape(label)}</b><br>${role[key]}</p>` : '';
  }).join('');
  function route(label, missing) {
    return `<p><b>${label}</b> · ${missing.length ? missing.join('. ') : 'есть поддержка'}</p>`;
  }
  const promise = s.kept == null ? 'Моё обещание' : s.kept ? 'Слово сдержано' : 'Обещание нарушено';
  return `<section class="north-ledger">
    <p>${s.beers < drinkLimit ? 'После третьей кружки я не смогу сам провести опрос.'
      : s.asset === 'deputy' ? 'Я уже не могу вести опрос. Меня подменит Игорь.'
      : 'Я не могу вести опрос. Для замены нужна Ешка с доверием от +2 и правом голоса.'}</p>
    ${s.vow ? `<h3>${promise}</h3><p>${oaths[s.vow]}</p>` : ''}
    ${[...new Set([s.asset, s.extra].filter(Boolean))].map(a => `<p>✦ ${assets[a]}</p>`).join('')}
    <h3>К закрытию бара</h3>
    ${route('Оставить бан', p.power)}${route('Снять бан', p.friends)}
    <details><summary>Как получить поддержку</summary>
      <p>При доверии +2 соратник поддержит вас. Чтобы оставить бан, подготовьте опрос, заручитесь поддержкой Ешки или Ская и получите показания Джизы либо переписку.</p>
      <p>Для перемирия нужны переговоры, согласие Ешки и посредник от Питера — Скай или Кай.</p>
      <p>Нарушенное обещание снижает доверие и повышает стресс. При ${breakingPoint} Король потеряет рассудок и удалит чат.</p>
    </details>
    <details><summary>Перки соратников</summary>${skills}</details>
    <details><summary>За столом в Козлобаре</summary>
      ${Object.entries(gothKing.guests).map(([id, role]) => {
        const person = data.people.find(p => p.id === id);
        return person ? `<p class="north-guest">${portrait(id)}<span><b>${escape(person.name)}</b><br>${role}</span></p>` : '';
      }).join('')}
    </details>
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
      <div class="g-player">${portrait(s.id)}<div><h2>Андрей Киселев</h2><i>${gothKing.title} · Кружек пива: ${s.beers}</i></div></div>
      ${court(s, portrait, score)}
      ${previous ? `<p class="north-memory">${previous.consequence}</p>` : ''}
      ${ledger(s, data, escape, portrait)}
      ${s.log.length ? `<details class="north-history"><summary>Путь Короля · ${s.log.length}</summary>${journal(s)}</details>` : ''}
      <button data-menu>Выбор героя</button>
    </aside>
  </div>`;
}
