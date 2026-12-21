# Работа с проектом

- Статический сайт без серверной БД. Основные данные — `data.json`.
- Начинай с точечного поиска; не читай весь JSON, bundle, планы и архивы без необходимости.
- Для данных используй `python scripts/data_tool.py --help`: `person ID`, `event ID`,
  `trait ID`, `add-trait PERSON TRAIT`, `add-event PERSON EVENT`,
  `add-pair FROM TO SCORE REASON [--event ID | --trait ID]`, `validate`.
- `person` показывает запись и явные связи, а не рассчитанный граф.
- Правки через CLI проверяют данные перед записью; повторное добавление ничего не меняет.
- Люди ссылаются на перки и события по строковым ID. Оценки `pairs` направленные;
  `bonds` симметричные. Несколько разных причин для одной пары допустимы.
- Формула отношений: `contributions`, `applyRules`, `relation`, `clamp` в `src/relations/relations.mjs`.
  Итог считается в браузере и ограничивается диапазоном −5…+5. Детали — `docs/GRAPH.md`.
- Запуск — `src/app.mjs`, навигация — `src/core/navigation.mjs`, адаптивные панели — `src/core/workspace.mjs`.
- Карта — `src/map/map-controller.mjs`, рёбра — `src/map/map-edges.mjs`, карточки — `src/map/map-cards.mjs`, каталог — `src/map/map-catalog.mjs`,
  подписи — `src/relations/relation-labels.mjs`, поиск — `src/map/people-search.mjs`.
- Разметка — `index.html`, общие стили — `styles/base.css`, `styles/workspace.css`, разделы — `styles/`.
- Граф — `src/graph/graph-view.mjs`, `src/graph/euler-layout.mjs`, `src/graph/proximity-layout.mjs`, `src/graph/pyramid-layout.mjs`.
  Иконки — `src/components/trait-icons.js`.
- После изменения модулей графа выполняй `npm run build`; файлы dist/ вручную не редактируй.
- Мобильные сектора «Близости» — `src/graph/mobile-proximity-layout.mjs`;
  проверка: `node --test tests/test_proximity_mobile.mjs`.
- Способы кластеризации «Близости» — `src/graph/proximity-clustering.mjs`;
  проверка: `node --test tests/test_proximity_clustering.mjs`.
- Планировщик: `src/planner/planner.mjs`, `src/planner/planner-model.mjs`, `src/planner/planner-layout.mjs`,
  `src/planner/planner-report.mjs`, `src/planner/planner-view.mjs`, `src/planner/planner-graph.mjs`, `src/components/portrait.mjs`;
  проверка: `node --test tests/test_planner.mjs`, затем `npm run build`.
- Фото — `photos/`, иллюстрации — `images/events/`; пути хранятся в JSON.
- Галерея события — `src/components/event-gallery.js`; массив `images: [{src, alt}]` в событии,
  `image` остаётся обложкой. После изменения галереи пересобери страницы событий.
- Материалы событий — `materials/events/<id>/`: хронология, источники, медиа.
- После изменения данных событий, их участников или материалов выполни
  `python scripts/build_event_pages.py`: `events/<id>/index.html` генерируются.
- После правок данных запускай `python scripts/data_tool.py validate`.
  После правок CLI — `python -m unittest discover -s tests -p "test_*.py"`.
- Общая проверка моделей, генератора и данных — `npm test`.
- UI проверяй по затронутому сценарию через `npm start` или `npm run test:ui`
  (Python Playwright и Chromium, дополнительные движки описаны в `README.md`).
- `.evil_ex-sync/` — отдельная копия проекта; не включай в обычный поиск и правки.
- Сохраняй посторонние изменения. В ответе кратко сообщай результат и проверки.
