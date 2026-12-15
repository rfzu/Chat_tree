# Вампиры против магов

Вкладка `#night` в отдельной ветке от исходного состояния сайта. На сайте остаются портреты и реальные расчёты связей из `data.json`. Кланы, школы и личные сюжеты принадлежат вымышленной хронике.

- [x] Сверить всех 64 героев с их перками, событиями и личными связями. Дать каждому одну сторону, группу, обоснование и персональную развилку. В каждой стороне ровно 32 человека.
- [x] Сделать отдельные графы, выбор клана и школы, поиск по именам, список и карточки. Подготовить новые иллюстрации для двух сторон.
- [x] Проверить расчёты, графы, короткие и полные подписи, перекрёстные связи, экранные размеры и доступ с клавиатуры. Закрепить этапы отдельными коммитами.

## Критерии распределения

Для каждого героя рассматриваем две возможности. Что захотел бы сохранить в нём вампирский двор на века? Какая привычная практика могла бы изменить реальность в руках Пробуждённого? Основные аргументы берём из историй и направленных оценок. Если остаётся только один слабый признак, роль явно помечаем как условную. Число мест в каждой группе свободно. Связи между героями не меняют знак из-за их принадлежности.

## Композиция

Два соседних круга с портретами, на узком экране доступные по очереди. Слева багряный город, справа фиолетовая обсерватория. Золотые линии показывают взаимные +5, в том числе за одни лишь перки. Переход на другую сторону доступен в карточке. Фильтр подсвечивает участников клана или школы на их собственном круге.

```
Поиск             Значения линий         Графы / Состав
         Вампиры        против       Маги
     Кровавая луна                 Астролябия
          Кланы                       Школы
```

Палитра — ночные чернила #0b0d13, розовый кварц #ffb6ac, аметист #d9c2ff и золото #ecd1a3. Georgia для заголовков и рассказов, системный шрифт для подписей и управления.

## Проверено

- Состав — 32 вампира, 32 мага. Повторов и пропусков нет. 18 назначений помечены как условные.
- Проверены все 64 карточки, в том числе отсутствие горизонтальной прокрутки при ширине 320 пикселей. Подписи проверены на 13 ширинах от 320 до 1920 пикселей.
- Взаимные +5 между сторонами — Кожин и Колос, Гриша и Anna Saturn. Внутри графа магов ещё четыре пары, включая ТЕХа и Ешку.
- Прошли `npm run build`, `npm test` (109 тестов Node.js, 19 Python, валидация данных), `npm run test:ui` (Chromium, 7 размеров окна).

## Иллюстрации

Созданы встроенным ImageGen и сохранены в WebP. Запросы для воспроизведения оформления приведены ниже.

<details>
<summary>Печати — images/night/ascension.webp</summary>

Ultra wide 2:1 illustrated gothic diptych, two equal SQUARE panels touching exactly at the middle. Art for a pair of opposed medallions. LEFT square: regal black vampire bat snarling head with raised outstretched angular bat wings like an ornate crown, crimson edge light and two red eyes, against a huge luminous dark red blood moon. Right square: close-up of enigmatic HUMAN ARCHMAGE in a deep indigo hooded cloak, facing forward, face lost in shadow of the hood, only two tiny glowing eyes visible, hands casting a glowing golden-white eight pointed magical star in front of their chest. Behind the magician's head a huge luminous sapphire violet halo of engraved orbital astrolabe arcs, concentric gold magic circles, stars, violet light. Intense symmetry and mystical atmosphere. Each iconic figure is alone and centered in a separate square exactly at x=25% and x=75%, y=50%, composition designed to crop into 2 circles, very clear at small 160px thumbnail size. Black ink shadows, fine engraved scratchboard hatching with elegant metallic highlights, richly painted sophisticated Victorian gothic dark fantasy covers. Left in black and crimson. Right in deep violet, lilac and warm gold. Completely full bleed. No text, letters, labels, logo or visible seam, no framing borders. No other animals.

</details>

<details>
<summary>Панорама — images/night/observatory.webp</summary>

Ultra wide 2:1 full bleed cinematic landscape background, brooding sophisticated illustrated panoramic night, a single continuous vista, two worlds gradually blending in center through a narrow misty ravine. On far LEFT edge tall spires of a gothic vampire cathedral and old European city, tiny ruby windows, a few bats wheeling in top-left wine red clouded sky. Cold, dark claret mist curls behind the rooftops. At far RIGHT edge a tall and mysterious tower of an arcane observatory with a glowing antique armillary sphere on the roof, domes, floating rocky spires, a night sky strewn with subtle traces of stardust behind, rich amethyst and purple fog. Dramatic, finely engraved dark fantasy etching in the style of a 19th-century gothic book frontispiece, restrained and beautiful, fine black detail at edges. Leave the two broad central fields on either side calm, desaturated and VERY DARK to layer interface on top, gently illuminated deep red on the left, gently illuminated midnight violet on the right, with a large amount of dark negative space. Buildings concentrated on far left and right sides and bottom. Delicate fine snowy ash motes, deep ink shadows. Landscape only. No animals except tiny bats, no people, no faces, no lettering or type, no borders, no interface, NO moons or suns, no sharp vertical division.

</details>
