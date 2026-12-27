# Романтический Telegram Mini App

## Что это
Бот отправляет кнопку `❤️ Открыть секрет`. Нажатие запускает мини-приложение прямо внутри Telegram, без перехода в Safari/Chrome.

## Что понадобится
- Telegram-бот, созданный через [@BotFather](https://t.me/BotFather)
- Публичный HTTPS-адрес для приложения (например, Render)
- Node.js 18+

## 1. Создать бота
1. Открой @BotFather в Telegram.
2. Отправь `/newbot`.
3. Укажи имя и username бота.
4. Скопируй токен. Не публикуй его и не отправляй в чат.

## 2. Разместить проект
Загрузи содержимое этой папки в новый GitHub-репозиторий.
На Render создай новый **Web Service** из этого репозитория:
- Build Command: `npm install`
- Start Command: `npm start`
- Environment: `Node`
- Environment Variables:
  - `BOT_TOKEN` = токен от BotFather
  - `WEBAPP_URL` = HTTPS-адрес сервиса, например `https://your-app.onrender.com`

После деплоя проверь, что `https://ТВОЙ-ДОМЕН/health` показывает `ok`.

## 3. Привязать домен в Telegram
1. Открой @BotFather.
2. Отправь `/setdomain`.
3. Выбери своего бота.
4. Введи домен без пути, например `your-app.onrender.com`.

## 4. Запустить
Открой своего бота, нажми Start или отправь `/start`, затем нажми `❤️ Открыть секрет`.

## Настройка текста
Измени фразы в `public/app.js` (массив `phrases`) и тексты в `public/index.html`.

## Важно
- Токен бота — секрет. Храни его только в переменной окружения `BOT_TOKEN`.
- Бот работает в режиме long polling; для небольшого личного проекта этого достаточно.
- Если меняешь `WEBAPP_URL`, обнови переменную окружения и при необходимости домен через BotFather.
