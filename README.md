# Kroma 0.3.5

Локальный редактор векторных макетов и фотографий. Модель документа, история, компоновка и оптика работают на **Rust / WebAssembly**. Веб-интерфейс использует JavaScript и Canvas 2D. Проекты хранятся в браузере и не отправляются на сервер.

## Запуск

- **Без установки:** скачай и открой [`dist/Kroma.html`](dist/Kroma.html) в браузере. Это автономная сборка с WASM, шрифтами и иконками внутри. Для запуска не нужен GitHub Pages или интернет.
- **Через локальный сервер:** из корня репозитория запусти `python -m http.server 8000 --directory dist --bind 127.0.0.1`, затем открой `http://127.0.0.1:8000/`.
- Чтобы попробовать связанный компонент, открой [`examples/Northline.kroma`](examples/Northline.kroma) через **Kroma → Открыть .kroma**. Измени заливку оригинальной звезды «Пристань»: два экземпляра поменяются вместе с ней.

## Возможности

- Фреймы и слои, направляющие, перо Безье, текст, Auto Layout, цветовые стили, связанные экземпляры, интерактивные переходы и Liquid Glass.
- **Обработка фото** в инспекторе выбранного изображения: прямоугольник или свободное лассо, обратимая маска, кисть, ластик и штамп, экспозиция/контраст/насыщенность, общая RGB и отдельные кривые каналов, четыре фильтра.
- `.kroma` сохраняет редактируемый документ и исходник маски. PNG, SVG и интерактивный HTML не включают скрытые маской пиксели исходного изображения. В SVG фигуры и текст остаются векторами, а фотографии и оптический эффект — растром.
- Три темы, готовые иконки Tabler, короткие переходы с поддержкой системного уменьшения движения.
- **Ctrl+K** — команды и слои; **Ctrl+S** — скачать `.kroma`; **Ctrl+Z / Ctrl+Shift+Z** — отмена / повтор; **Ctrl+Shift+E** — экспорт. На macOS вместо Ctrl используется ⌘.

Автосохранение привязано к адресу и профилю браузера; перед переходом на другой компьютер или адрес скачай `.kroma`. Поддержки .fig/.psd и совместного редактирования нет. Мазки и корректировки после применения запекаются в фото; их можно отменить, но это не отдельные слои Photoshop.

## Пересборка

Нужны Rust с целью `wasm32-unknown-unknown`, Python 3.10+ и Node.js 18+. Для запуска готового редактора они не нужны.

```sh
rustup target add wasm32-unknown-unknown
cargo test --locked --manifest-path engine/Cargo.toml
cargo build --locked --release --target wasm32-unknown-unknown --manifest-path engine/Cargo.toml
python -c "from shutil import copyfile; copyfile('engine/target/wasm32-unknown-unknown/release/kroma.wasm','dist/kroma.wasm')"
python tools/icons.py
python tools/portable.py
node qa/engine.mjs
```

Для браузерных тестов дополнительно нужны Node-пакет Playwright и Chromium. Установи их в отдельный каталог или в локальный `node_modules`; они не участвуют в сборке и не нужны приложению. Укажи путь к браузеру в `CHROME_BIN` (по умолчанию Linux `/usr/bin/chromium`), а при отдельной установке Playwright — путь к модулю в `PLAYWRIGHT_MODULE`.

```sh
node qa/night-original.cjs
node qa/night-ui.cjs
node qa/photo-mask.cjs
node qa/photo-brush.cjs
node qa/photo-tone.cjs
```

## Сторонние компоненты

- [Tabler Icons 3.35.0](https://github.com/tabler/tabler-icons/tree/v3.35.0/icons/outline) — MIT. Готовые SVG и контрольные суммы сохранены в `vendor/tabler`.
- [Inter](https://github.com/rsms/inter) — SIL Open Font License 1.1.
- [Liquid Glass 0.1.3](https://github.com/dazecoop/liquid-glass/tree/dd81c286b8c3dbf254bd7773463490bc3c4de521) — MIT, David Cooper. Часть математических идей адаптирована в Rust.
- Лицензии Rust и зависимостей включены в [`dist/licenses/rust.txt`](dist/licenses/rust.txt). Полный список: [`dist/licenses/NOTICE.txt`](dist/licenses/NOTICE.txt).

Указанные лицензии относятся к соответствующим сторонним материалам. Отдельная лицензия на собственный код, оформление и демонстрационные макеты Kroma в репозитории не задана.
