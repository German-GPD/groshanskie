# Аккаунты «Грошанские»

## Добавить или изменить аккаунт
Редактируй `data/accounts.json` в ветке `main`. В массив `accounts` добавляется объект с полями `username`, `password`, `profile`. Логин при входе нечувствителен к регистру.

Пример нового игрока:
```json
{"username":"player-01","password":"pass","profile":{"nickname":"Player","coins":500,"stars":0,"wins":0,"kills":0,"cratesOpened":0,"claimedMissions":[],"difficulty":"normal","map":"quarantine","pathProgress":0,"campaignCompleted":0,"campaignLevel":1,"ownedWeapons":["ak"],"weapon":"ak","ownedFighters":["klimov"],"fighter":"klimov","freeCrates":0,"fullControlUnlocked":false}}
```

ID оружия: `ak`, `m4`, `shotgun`, `rifle`, `molotov`, `minigun`.
ID бойцов: `klimov`, `tretyak`, `shitikov`, `smolyakov`, `felix`, `boris`, `timofey`, `german`.

Чтобы выдать аккаунт: добавь объект в JSON, закоммить в `main`, затем отправь игроку логин и пароль в Telegram. Регистрация в интерфейсе направляет игроков к `@german_gpd`.

## Что сохраняется
Каждый входящий аккаунт получает отдельный ключ браузера `groshanskie_account_save_<username>`. В JSON `profile` лежит стартовый профиль: монеты, звёзды, победы, убийства, ящики, миссии, сложность, карта, путь славы, прогресс кампании учебного года (`campaignCompleted`, `campaignLevel`), оружие, бойцы и флаги. Гость использует ключ `groshanskie_survival_save_v2`.

## Важно: JSON не обновляется автоматически
GitHub Pages — статический хостинг. Браузерная игра не может перезаписать `data/accounts.json` после покупки, боя или изменения инвентаря. Игровой прогресс сохраняется в localStorage конкретного браузера. Чтобы изменить стартовый профиль для всех устройств, вручную отредактируй JSON и создай commit в `main`. Локальный прогресс между устройствами не синхронизируется.

## Безопасность
Это упрощённая тестовая авторизация. Пароли в публичном JSON видны всем посетителям репозитория и сайта. Не использовать реальные или повторно используемые пароли.

## Кампания 2026—2027
Прогресс карты учебного года также хранится в локальном профиле. `campaignCompleted` — количество открытых уровней, `campaignLevel` — выбранный уровень. Кампания включает календарные уровни с 1 сентября 2026 по 31 мая 2027, сезонных боссов и мини-боссов.
