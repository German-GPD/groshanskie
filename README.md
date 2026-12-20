# Грошанские — Дожить до утра

Браузерная 3D survival-игра на Three.js. Проект собран как статический сайт: без сервера, сборщика и обязательной установки зависимостей.

## Запуск локально

ES-модули браузера нельзя надёжно запускать через `file://`. Подними локальный HTTP-сервер из корня проекта:

```bash
python -m http.server 8000
```

Открой http://localhost:8000.

## Управление

- **WASD / стрелки** — движение.
- **Мышь** — направление прицеливания.
- **ЛКМ / Space** — стрельба.
- **Shift** — короткий ускоренный рывок (перезарядка).
- **Esc** — пауза.

## Структура

```text
.
├── .github/workflows/pages.yml
├── src/
│   ├── main.js       # интерфейс, прогрессия и игровой цикл
│   └── styles.css   # оформление и адаптивная раскладка
├── index.html       # точка входа
├── favicon.svg
└── README.md
```

## GitHub Pages

В репозитории открой **Settings → Pages → Build and deployment**, выбери **GitHub Actions**. Workflow `.github/workflows/pages.yml` публикует содержимое репозитория при push в `main`.

Three.js загружается с jsDelivr через import map. Для первого запуска нужен интернет. Сохранение прогресса хранится локально в браузере.

## Технологии

- HTML, CSS, JavaScript ES modules
- Three.js 0.170
- WebGL renderer
- localStorage
