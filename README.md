# CHEF NETWORK

Бір **`index.html`** + vanilla JavaScript. Барлық беттер (`/chefs`, `/shop`, `/rules`, `/cabinet`) сол файл арқылы жүктеледі.

## Запуск

```bash
# js/config.js — Supabase URL және anon key
npm run dev
```

http://localhost:5173

## Файлдар

| Файл | Роль |
|------|------|
| `index.html` | Жалғыз HTML |
| `js/app.js` | Маршрутизация (URL → бет) |
| `js/pages.js` | HTML-шаблондар |
| `js/core.js` | API, auth, cart |
| `js/shell.js` | Header, footer, модалдар |
| `js/home.js`, `chefs.js`, `shop.js`, `cabinet.js` | Бет логикасы |
| `css/site.css`, `css/cabinet.css` | Стильдер |

## Конфиг

`js/config.js`:

```js
window.CHEFNET_CONFIG = {
  SUPABASE_URL: "https://ваш-проект.supabase.co",
  SUPABASE_ANON_KEY: "ваш_anon_key",
};
```

## Деплой

Vercel: `vercel.json` ішінде rewrite бар — `/chefs` т.б. → `index.html`.

Лokal: `serve -s` (package.json-да `-s` флагы қосылған).








