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
| Запуск и разделы | `index.html`, `src/app.mjs`, `src/core/navigation.mjs`, `src/core/workspace.mjs` |
| Направленные оценки | `src/relations/relations.mjs`, `src/relations/relation-labels.mjs`, [описание формул](docs/GRAPH.md) |
| Карта | `src/map/map-controller.mjs`, `src/graph/graph-view.mjs`, `src/map/map-edges.mjs`, модули раскладок |
| Панель карты | `src/map/map-catalog.mjs`, `src/map/map-cards.mjs`, `src/map/people-search.mjs`, `src/components/image-viewer.mjs` |
| Дополнительные режимы | `src/analysis/analysis.mjs`, `src/planner/planner.mjs`, `src/conflict/conflict.mjs` и их модели |
| Игра | `src/game/game.mjs`, `src/game/game-model.mjs`, `src/game/game-stories.mjs`, `styles/game.css` |
| Ночь и Таро | `src/night/`, `src/tarot/`, `docs/tarot/README.md` для загрузки колоды |
| Оформление | `styles/base.css` для общих элементов, `styles/workspace.css` для оболочки, `styles/` для экранов |
| Персонажи | `character.html?id=1`, `src/components/character.js`, `styles/character.css`, `characters/<id>.json` |
| События | `scripts/build_event_pages.py`, `src/components/event-gallery.js`, `events/share.js`, `materials/events/` |

Карта создаётся при запуске. Остальные экраны инициализируются при первом открытии и сохраняют состояние при переключении. На ширине до 800 px включительно навигация находится внизу. При изменении ширины панели перемещаются вместе с их полями и обработчиками.

## Изменения и проверки

- Данные хранятся в `data.json`. Для точечного просмотра и правок используйте `python scripts/data_tool.py --help`.
- После изменения событий, состава участников или материалов запустите `python scripts/build_event_pages.py`. Эта же команда нужна после изменения шаблона или галереи.
- После изменения графа, планировщика, анализа или конфликта выполните `npm run build` и включите полученные `dist/*.bundle.js` в коммит. Основной интерфейс загружает собственные ES-модули напрямую.
- `npm test` выполняет тесты Node и Python из `tests/`, затем проверяет данные. Для локального запуска сайта и модульных тестов Playwright не требуется.

### Браузерные проверки

```sh
python -m pip install playwright
python -m playwright install chromium
npm run test:ui
```

Проверка поднимает временный HTTP-сервер на свободном порту только для localhost. Она проходит поиск и карточки, раскладки, историю браузера, выбор события, планирование, конфликт, галерею и профиль. Интерфейс проверяется на семи размерах от 320×568 до 1366×860.

Дополнительные движки можно проверить отдельно.

```sh
python -m playwright install webkit firefox
npm run test:ui -- --browser webkit
npm run test:ui -- --browser firefox
```

## Документация

[Анализ](docs/ANALYSIS.md) · [Конфликт](docs/CONFLICT.md) · [Игра](docs/GAME.md) · [Ночь](docs/NIGHT.md) · [Таро](docs/tarot/README.md) · [Задачи](ROADMAP.md)
