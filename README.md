# Słowiańy

Статическая карта сообщества с каталогом, анализом событий, планировщиком встреч, моделированием конфликта и игрой. Для запуска нужны Node.js, npm и Python 3. Проверено на Node.js 24 и Python 3.14.

## Локальный запуск

```sh
npm ci
npm run build
npm start
```

Откройте [локальную карту](http://127.0.0.1:8765/). Загрузка данных и модулей требует HTTP. Для публикации подойдёт статический хостинг с поддержкой JavaScript в файлах `.mjs`. Сохраняйте относительную структуру файлов.

## Устройство

| Область | Файлы |
| --- | --- |
| Запуск и разделы | `index.html`, `app.js`, `navigation.mjs`, `workspace.js` |
| Направленные оценки | `relations.mjs`, `relation-labels.mjs`, [описание формул](docs/GRAPH.md) |
| Карта | `map-controller.mjs`, `graph-view.js`, модули раскладок |
| Панель карты | `map-catalog.mjs`, `map-cards.mjs`, `people-search.mjs`, `image-viewer.mjs` |
| Дополнительные режимы | `analysis.js`, `planner.js`, `conflict.js` и их модели |
| Игра | `game.mjs`, `game-model.mjs`, `game-stories.mjs`, `styles/game.css` |
| Оформление | `styles.css` для общих элементов, `workspace.css` для оболочки, `styles/` для экранов |
| Персонажи | `character.html?id=1`, `character.js`, `character.css`, `characters/<id>.json` |
| События | `scripts/build_event_pages.py`, `event-gallery.js`, `events/share.js`, `materials/events/` |

Карта создаётся при запуске. Остальные экраны инициализируются при первом открытии и сохраняют состояние при переключении. На ширине до 800 px включительно навигация находится внизу. При изменении ширины панели перемещаются вместе с их полями и обработчиками.

## Изменения и проверки

- Данные хранятся в `data.json`. Для точечного просмотра и правок используйте `python scripts/data_tool.py --help`.
- После изменения событий, состава участников или материалов запустите `python scripts/build_event_pages.py`. Эта же команда нужна после изменения шаблона или галереи.
- После изменения графа, планировщика, анализа или конфликта выполните `npm run build` и включите полученные `*.bundle.js` в коммит. Основной интерфейс загружает собственные ES-модули напрямую.
- `npm test` выполняет тесты Node и Python, затем проверяет данные. Для локального запуска сайта и модульных тестов Playwright не требуется.

### Браузерные проверки

```sh
python -m pip install playwright
python -m playwright install chromium
npm run test:ui
```

Проверка поднимает временный HTTP-сервер на свободном порту только для localhost. Она проходит поиск и карточки, раскладки, историю браузера, выбор события, планирование, конфликт, галерею и профиль. Все четыре раздела проверяются на семи размерах от 320×568 до 1366×860.

Дополнительные движки можно проверить отдельно.

```sh
python -m playwright install webkit firefox
npm run test:ui -- --browser webkit
npm run test:ui -- --browser firefox
```

## Документация

[Анализ](docs/ANALYSIS.md) · [Конфликт](docs/CONFLICT.md) · [Игра](docs/GAME.md) · [Ночь](docs/NIGHT.md) · [Таро](docs/tarot/README.md) · [Задачи](ROADMAP.md)
