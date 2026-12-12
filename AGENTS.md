# AGENTS.md — 33Navesa (Astro 4.16 + TS + Tailwind 3.4)

## Стек / деплой
- Статический каталог + лидогенерация: навесы/беседки/заборы, блог, калькулятор цен, формы.
- Деплой: push → `main` → GitHub Actions (`deploy-ihc.yml`) → сборка → FTP в `/www/33navesa.ru` (IHC, `p1086552.ftp.ihc.ru`, секреты `IHC_FTP_*`).
- Команды: `npm run dev` · `npm run build` (~40 c) · `npm run preview`.
- Проверки вручную: `node scripts/check-links.cjs`, `node scripts/check-redirects.cjs`. Тестов/линта нет — не запускать.

## Структура
- `src/pages/` — роуты: `index`, `katalog/` (navesy, besedki, zabory, materialy, gorodakh), `blog/`, `cena/`, `uslugi/`, `kontakty/`, `zakazat-naves-iz-polikarbonata/`, `kak-zakazat/`, `nashi-raboty/`, `404`, `offline`.
- `src/components/` — Header, Footer, Sidebar, Hero, PriceCalc, Redirect.
- `src/styles/base.css` — глобальные стили (25 КБ, `!important` против темы). **Единственное место для стилей.**
- `public/js/` — lead.js, sidebar.js, price-calc.js, related-slider.js.
- `public/wp-content/themes/naves/` — наследие WordPress-темы (не трогать, только переопределять в base.css).
- `public/_redirects`, `public/.htaccess` — статические редиректы.
- `functions/` — edge-функции (send-lead, send-sms).
- `scripts/`, `reports/`, `research/`, `agent/` — служебное/архив.

## Правила
- Стили — только в `src/styles/base.css`, осторожно с каскадом и `!important`.
- Новые страницы — по образцу существующих в `src/pages/`.
- Редиректы в ТРЁХ местах: `public/_redirects`, `public/.htaccess` + массивы в `astro.config.mjs` (и страницы Redirect.astro). Всегда синхронизировать.
- Контент статей — строками `set:html` внутри `.astro`; править аккуратно (экранирование).
- НЕ трогать: `dist/` (сборка), `public/wp-content/` (тема), `.env` (секреты), `reports/`, `research/`, `.astro/`.

## Коммиты
- Conventional Commits: `feat:` / `fix:` / `style:` / `chore:`.
- Перед коммитом обновлять `HANDOFF.md` и `TODO.md`, включать их в `git add`.
- Коммит/пуш — только по явной просьбе («пуш»). После пуша напоминать: ждать 2–3 мин + жёсткое обновление.
- Ответы — короткие, по-русски, без воды.
