import { readDeck, spheres } from './tarot-model.mjs';

// ViewBox positions on the inverted triangle of each triad. The last circle
// (Da'at) sits on the central axis without adding a connection.
const locations = [
  [300, 65], [511, 177], [89, 177], [511, 383], [89, 383],
  [300, 475], [511, 621], [89, 621], [300, 710], [300, 864], [300, 266]
];
const portraits = [
  [510,204], [826,343], [191,344], [827,649], [190,650],
  [511,760], [831,947], null, [498,1056], [511,1330], [511,464]
];
const cardArt = card => 'images/tarot/' + String(card.index).padStart(2, '0') + '.jpg';
const label = card => card.numeral + ' · ' + card.title;

function button(text, className, action) {
  const item = document.createElement('button');
  item.type = 'button';
  item.className = className;
  item.textContent = text;
  item.onclick = action;
  return item;
}

function treeView(tree, deck, showCard, showSphere, people) {
  const svg = tree.querySelector('svg');
  function place(item, x, y) {
    item.style.left = x / 6 + '%';
    item.style.top = y / 9.4 + '%';
    tree.append(item);
  }
  const paths = deck.map(card => {
    const [[x,y],[u,v]] = card.path.map(s => locations[s.number - 1]);
    const line = document.createElementNS(svg.namespaceURI, 'path');
    line.setAttribute('d', 'M' + x + ' ' + y + 'L' + u + ' ' + v);
    const select = () => showCard(card);
    const marker = button(card.numeral, 'tr-path', select);
    marker.title = label(card) + ' · ' + card.path.map(s => s.name).join(' — ');
    marker.setAttribute('aria-label', marker.title);
    line.onclick = select;
    svg.append(line);
    // Keep markers clear of the horizontal paths and of Da'at.
    const t = ({2: .76, 3: .29, 8: .33, 14: .37, 16: .29})[card.index] ?? .5;
    place(marker, x+(u-x)*t, y+(v-y)*t);
    return { line, marker, card };
  });
  const nodes = spheres.map((s, i) => {
    const item = button('', 'tr-sphere', () => showSphere(s));
    if (portraits[i]) {
      const [x,y] = portraits[i];
      // Sample the painted medallions on the existing 1024 × 1536 tree.
      item.style.backgroundPosition = (x-82)/860*100 + '% ' + (y-82)/1372*100 + '%';
    } else {
      const photo = people.find(p => p.id === s.person).photo;
      item.style.background = `url("${photo}") center / cover`;
    }
    item.append(document.createElement('span'));
    item.firstChild.textContent = s.name;
    item.title = s.name + ' · ' + s.meaning;
    place(item, ...locations[i]);
    return item;
  });
  return (selected, sphere) => {
    paths.forEach(({line,marker,card}) => {
      const active = sphere ? card.path.includes(sphere) || (sphere.number === 11 && card.index === 2) : selected === card;
      line.classList.toggle('lit', active);
      marker.setAttribute('aria-pressed', String(active));
    });
    nodes.forEach((item, i) => {
      item.classList.toggle('lit', sphere ? sphere === spheres[i] : selected.path.includes(spheres[i]));
      item.setAttribute('aria-pressed', String(sphere === spheres[i]));
    });
  };
}

function render(root, deck, data, relation) {
  const find = sel => root.querySelector(sel);
  const narrow = matchMedia('(max-width: 800px)');
  const names = new Map(data.people.map(p => [p.id, p.name]));
  root.innerHTML = `
    <div class="tr-toolbar">
      <h1>Таро «Славян»</h1>
      <div role="group" aria-label="Вид Таро">
        <button data-tree aria-pressed="true">Древо сфирот</button>
        <button data-all aria-pressed="false">Все карты</button>
      </div>
    </div>
    <div class="tr-work">
      <div class="tr-figure">
        <div class="tr-tree" role="group" aria-label="Десять сфирот, Даат и 22 пути">
          <svg viewBox="0 0 600 940" aria-hidden="true">
            <g fill="none" stroke="#ad8b54" opacity=".23">
              <ellipse cx="300" cy="470" rx="283" ry="421"/>
              <ellipse cx="300" cy="470" rx="278" ry="413" stroke-dasharray="2 6"/>
              <circle cx="300" cy="475" r="248"/><circle cx="300" cy="475" r="253"/>
              <circle cx="300" cy="475" r="165" stroke-dasharray="5 9"/>
            </g>
          </svg>
        </div>
        <p>Портрет открывает сфиру, число — аркан пути.</p>
      </div>
      <div class="tr-dock"></div>
    </div>
    <div class="tr-gallery" hidden></div>
    <dialog class="tr-modal" aria-label="Толкование"><button class="tr-close" aria-label="Закрыть">×</button></dialog>
    <dialog class="tr-zoom" aria-label="Иллюстрация карты"><button class="tr-close" aria-label="Закрыть">×</button><img alt=""></dialog>`;
  const reader = document.createElement('article');
  reader.className = 'tr-reader';
  reader.setAttribute('aria-live', 'polite');
  const modal = find('.tr-modal'), zoom = find('.tr-zoom'), dock = find('.tr-dock');
  const gallery = find('.tr-gallery'), work = find('.tr-work');
  let current = deck[0], sphere = null;
  const highlight = treeView(find('.tr-tree'), deck, showCard, showSphere, data.people);

  function display(open = true) {
    const popup = narrow.matches || !gallery.hidden;
    (popup ? modal : dock).append(reader);
    if (popup && open && !modal.open) modal.showModal();
    if (!popup && modal.open) modal.close();
    reader.scrollTop = modal.scrollTop = 0;
    highlight(current, sphere);
  }

  function step(delta) {
    showCard(deck[(current.index + delta + deck.length) % deck.length]);
    reader.querySelector(delta < 0 ? '[data-prev]' : '[data-next]').focus({ preventScroll: true });
  }

  function showCard(card, open = true) {
    current = card;
    sphere = null;
    reader.innerHTML = `
      <div class="tr-plate"><button class="tr-art" aria-label="Увеличить иллюстрацию"><img alt=""></button>
        <div class="tr-pager"><button data-prev aria-label="Предыдущий аркан">←</button>
          <span>Старшие арканы</span><button data-next aria-label="Следующий аркан">→</button></div>
      </div>
      <div class="tr-copy">
        <div class="tr-links"></div><h2></h2><h3></h3><blockquote></blockquote>
        <div class="tr-story"></div>
      </div>`;
    const art = reader.querySelector('img');
    art.src = cardArt(card);
    art.alt = label(card) + ' — ' + card.hero;
    reader.querySelector('.tr-art').onclick = () => {
      zoom.querySelector('img').src = art.src;
      zoom.querySelector('img').alt = art.alt;
      zoom.showModal();
    };
    const [a,b] = card.path;
    reader.querySelector('.tr-links').append(
      button(a.name, '', () => showSphere(a)), ' — ' + card.letter + ' — ',
      button(b.name, '', () => showSphere(b)));
    reader.querySelector('h2').textContent = label(card);
    reader.querySelector('h3').textContent = card.hero;
    reader.querySelector('blockquote').textContent = card.motto;
    card.paragraphs.forEach(text => {
      const p = document.createElement('p');
      p.textContent = text;
      reader.querySelector('.tr-story').append(p);
    });
    reader.querySelector('[data-prev]').onclick = () => step(-1);
    reader.querySelector('[data-next]').onclick = () => step(1);
    display(open);
  }

  function showSphere(s) {
    sphere = s;
    reader.innerHTML = `<div class="tr-copy tr-info">
      <h2></h2><h3></h3><blockquote></blockquote><p></p><h4></h4><div class="tr-routes"></div>
      <small></small></div>`;
    reader.querySelector('h2').textContent = s.name;
    reader.querySelector('h3').textContent = names.get(s.person);
    reader.querySelector('blockquote').textContent = s.meaning;
    reader.querySelector('p').textContent = s.text;
    const hidden = s.number === 11;
    reader.querySelector('h4').textContent = hidden ? 'Аркан Ешки' : 'Пути сфиры';
    const score = (a,b) => {
      const {parts,level} = relation(a,b);
      return !parts.length ? '?' : level > 0 ? '+' + level : String(level).replace('-', '−');
    };
    for (const card of deck.filter(c => hidden ? c.person === s.person : c.path.includes(s))) {
      const other = card.path.find(x => x !== s);
      const row = button(label(card), '', () => showCard(card));
      const sub = document.createElement('span');
      sub.textContent = hidden ? card.path.map(x => x.name).join(' — ') :
        other.name + ' · ' + score(s.person,other.person) + ' / ' + score(other.person,s.person);
      row.append(sub);
      reader.querySelector('.tr-routes').append(row);
    }
    reader.querySelector('small').textContent = hidden ? 'Даат лежит на пути Верховной Жрицы.' :
      'Сначала оценка хранителя этой сфиры, затем ответ хранителя соседней. «?» означает, что данных нет. Пути Древа символические.';
    display();
  }

  for (const dialog of [modal,zoom]) {
    dialog.querySelector('.tr-close').onclick = () => dialog.close();
    dialog.addEventListener('click', e => {
      if (e.target === dialog) dialog.close();
    });
  }
  zoom.querySelector('img').onclick = () => zoom.close();
  function view(all) {
    work.hidden = all;
    gallery.hidden = !all;
    find('[data-tree]').setAttribute('aria-pressed', String(!all));
    find('[data-all]').setAttribute('aria-pressed', String(all));
    if (all && !gallery.children.length) {
      deck.forEach(card => {
        const entry = button(label(card), '', () => showCard(card));
        const art = new Image();
        art.alt = '';
        art.loading = 'lazy';
        art.src = cardArt(card);
        const name = document.createElement('span');
        name.textContent = card.hero;
        entry.prepend(art);
        entry.append(name);
        gallery.append(entry);
      });
    }
    if (!all) display(false);
    root.scrollTop = 0;
  }
  find('[data-tree]').onclick = () => view(false);
  find('[data-all]').onclick = () => view(true);
  narrow.addEventListener('change', () => {
    if (!root.hidden) display(false);
  });
  root.addEventListener('keydown', e => {
    if (!reader.contains(e.target) || sphere || zoom.open) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  showCard(current, false);
}

export async function mount({root, data, relation}) {
  root.textContent = 'Открываем колоду…';
  try {
    const result = await fetch('docs/tarot/README.md', { cache: 'no-cache' });
    if (!result.ok) throw new Error('Tarot: ' + result.status);
    render(root, readDeck(await result.text()), data, relation);
  } catch (error) {
    console.error(error);
    root.replaceChildren('Не удалось открыть колоду. ', button('Повторить', 'ghost', () => mount({root,data,relation})));
  }
}
