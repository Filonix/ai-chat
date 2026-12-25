# AI Chat — современный AI-чат для GitHub Pages

Одностраничное приложение (SPA) для общения с LLM через [OpenRouter](https://openrouter.ai).
Работает полностью в браузере: статический хостинг (GitHub Pages), без собственного сервера и без секретов в репозитории.
API-ключ OpenRouter пользователь вводит сам (подход **BYOK** — Bring Your Own Key), он хранится только в браузере.

> Проект вырос из старого чата на Google Apps Script + OpenRouter. Оригинальные файлы остались в папке [`legacy/`](legacy/) для справки и в сборке не участвуют.

## Возможности

- **Стриминг ответов** прямо из OpenRouter (`stream: true`), кнопка «Стоп» (`AbortController`).
- **Markdown + GFM**: таблицы, списки задач, зачёркивание, переносы строк, **формулы KaTeX** (`$...$`, `$$...$$`).
- **Блоки кода**: подсветка синтаксиса (highlight.js), копирование, перенос длинных строк, язык и имя файла.
- **Размышления модели** (reasoning) в сворачиваемом блоке; для моделей с поддержкой reasoning можно выбрать глубину (`reasoning.effort`).
- **Редактирование, регенерация, удаление и копирование** сообщений; удаление пары «вопрос + ответ».
- **Несколько чатов** с историей в IndexedDB: поиск, закрепление, переименование, группировка по дате, автоназвание из первого сообщения.
- **Каталог моделей OpenRouter**: поиск, избранное, недавние, бесплатные и платные (опционально), бейджи `vision` / `reasoning`, контекст и цены. Кэш каталога — 6 часов, при недоступности API — запасной список бесплатных моделей.
- **Автофолбэк**: если выбранная модель недоступна (404 / «No endpoints found» и т. п.), запрос повторяется через `openrouter/free`.
- **Вложения**: изображения (для vision-моделей), текстовые файлы и PDF (текст извлекается через `pdfjs-dist`).
- **Параметры генерации**: системный промпт, температура, top-p, лимит токенов, обрезка длинного контекста по окну модели.
- **Экспорт и импорт**: резервная копия всех чатов в JSON и экспорт отдельного чата в Markdown.
- **Темы**: светлая, тёмная, системная; адаптивная вёрстка с мобильным drawer.
- **PWA**: установка как приложение, офлайн-оболочка (service worker), уведомление о новой версии.
- **Горячие клавиши**: `Ctrl+Shift+O` — новый чат, `Ctrl+B` — сайдбар, `Ctrl+,` — настройки, `Esc` в поле ввода — остановить генерацию.
- **Безопасность**: строгий CSP в продакшене (`vite.config.ts`), markdown без `rehype-raw` (сырой HTML не исполняется), внешние ссылки с `noopener noreferrer nofollow`, удалённые изображения в ответах не загружаются, ключ не попадает в экспорт и логи.

## Приватность и API-ключ

- Ключ OpenRouter создаётся на [openrouter.ai/keys](https://openrouter.ai/keys).
- Ключ хранится в `localStorage` (или в `sessionStorage`, если снять галочку «Запомнить на этом устройстве») и отправляется **только** на `https://openrouter.ai/api/v1/*`.
- В репозитории нет и не должно быть ключей, токенов и бэкенда. Не публикуйте свой ключ в коде и скриншотах.
- Запросы идут напрямую из браузера: на бесплатных моделях действуют лимиты OpenRouter (например, 20 запросов/мин и 50/день), платные модели расходуют баланс вашего аккаунта.

## Стек

- [React 19](https://react.dev) + [TypeScript](https://www.typescriptlang.org) + [Vite 8](https://vite.dev)
- [Tailwind CSS 4](https://tailwindcss.com)
- [Zustand](https://zustand.docs.pmnd.rs) — настройки, чаты, UI-состояние
- [idb](https://github.com/jakearchibald/idb) — IndexedDB для истории чатов
- [react-markdown](https://github.com/remarkjs/react-markdown) + `remark-gfm` + `remark-math` + `rehype-katex` + `remark-breaks`
- [highlight.js](https://highlightjs.org), [KaTeX](https://katex.org), [pdfjs-dist](https://mozilla.github.io/pdf.js/)
- [Radix Dialog](https://www.radix-ui.com/primitives/docs/components/dialog) — доступные модальные окна
- [lucide-react](https://lucide.dev) — иконки
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app) — манифест и service worker
- [Vitest](https://vitest.dev) + `fake-indexeddb` — unit-тесты
- [ESLint](https://eslint.org) + [Prettier](https://prettier.io)

## Быстрый старт

Нужен [Node.js](https://nodejs.org) 22 или новее (проверялось на Node 26) и npm.

```bash
npm install
npm run dev
```

Откройте адрес из терминала (обычно `http://localhost:5173`), введите ключ OpenRouter в появившемся окне — и можно общаться.
Без ключа доступен только просмотр интерфейса; каталог моделей подгружается с публичного `GET /models`.

### Скрипты

| Команда | Что делает |
| --- | --- |
| `npm run dev` | dev-сервер Vite с горячей перезагрузкой |
| `npm run build` | проверка типов (`tsc --noEmit`) и production-сборка в `dist/` |
| `npm run preview` | локальный просмотр собранного `dist/` |
| `npm run typecheck` | только проверка типов |
| `npm run lint` | ESLint по всему проекту |
| `npm run test` | unit-тесты Vitest (однократный прогон) |
| `npm run test:watch` | тесты в watch-режиме |

### Что проверяют тесты

`src/api/sse.test.ts`, `src/api/openrouter.test.ts`, `src/api/openrouter.errors.test.ts`, `src/lib/context.test.ts`, `src/lib/models.test.ts`, `src/lib/fence.test.ts`, `src/lib/export.test.ts`, `src/lib/format.test.ts`, `src/db/db.test.ts` — SSE-парсер, клиент OpenRouter и классификация ошибок, сборка сообщений с вложениями и обрезка контекста, каталоги моделей, автозакрытие блоков кода при стриминге, резервные копии и экспорт, форматирование, IndexedDB-хранилище.

## Структура проекта

```
.github/workflows/deploy.yml   CI/CD: lint + test + build и публикация на GitHub Pages
public/                        статические файлы (иконки, favicon, .nojekyll)
scripts/                       вспомогательные скрипты (генерация иконок)
src/
  api/                         SSE-парсер и клиент OpenRouter
  components/                  общие компоненты (Sidebar, PWA-баннеры, ErrorBoundary)
    ui/                        Modal, ConfirmDialog, Toaster, Switch
  db/                          IndexedDB-обёртка (idb)
  features/
    chat/                      чат: сообщения, markdown, код, композер, выбор модели, сервис генерации
    settings/                  настройки: ключ, генерация, оформление, данные
  hooks/                       useTheme
  lib/                         утилиты: контекст, модели, файлы, экспорт, форматирование, хранение ключа
  pages/                       ChatPage
  store/                       Zustand-сторы
  types.ts                     общие типы
legacy/                        старые index.gas.html и code.gs (не используется в сборке)
```

## Деплой на GitHub Pages

Сборка использует `base: './'` и `HashRouter`, поэтому сайт работает и по адресу `https://<username>.github.io/<repo>/`, и в корне домена — отдельная настройка путей не нужна.

1. Создайте **публичный** репозиторий на GitHub (например, `ai-chat`). Приватные репозитории на бесплатном тарифе не публикуют GitHub Pages.
2. Загрузите в ветку `main` файлы проекта **без** `node_modules/`, `dist/` и `.vite/` (они в `.gitignore`). Обязательно должны попасть `package.json`, `package-lock.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js`, папки `src/`, `public/`, `scripts/`, `.github/workflows/deploy.yml` и `README.md`.

   Через терминал:

   ```bash
   git init
   git add .
   git commit -m "AI Chat: React + Vite + OpenRouter"
   git branch -M main
   git remote add origin https://github.com/<username>/<repo>.git
   git push -u origin main
   ```

   Если Git не установлен, можно установить [Git](https://git-scm.com/downloads) или [GitHub Desktop](https://desktop.github.com), либо загрузить файлы через веб-интерфейс GitHub («Add file → Upload files»). В последнем случае `.github/workflows/deploy.yml` создайте через «Add file → Create new file», указав имя `.github/workflows/deploy.yml` и вставив содержимое файла из репозитория (веб-интерфейс не даёт загрузить файлы из скрытой папки `.github` простым перетаскиванием).

3. В репозитории откройте **Settings → Pages**. В блоке **Build and deployment** выберите **Source: GitHub Actions** (не «Deploy from a branch»). Если используется окружение `github-pages`, убедитесь, что оно разрешает деплой из ветки `main` (по умолчанию так и есть).
4. Сделайте push в `main` (или запустите workflow вручную: **Actions → Deploy to GitHub Pages → Run workflow**). Workflow выполнит `npm ci`, `npm run lint`, `npm run test`, `npm run build` и опубликует `dist/`.
5. Через 1–2 минуты сайт будет доступен по адресу `https://<username>.github.io/<repo>/`. Ссылку также можно увидеть в логе job `deploy` и в **Settings → Pages**.

> Если деплой упал на шаге `configure-pages`, проверьте, что в **Settings → Pages** выбран источник **GitHub Actions**. Если упал `npm ci` — убедитесь, что в репозиторий попал `package-lock.json`.

После обновления кода запушьте изменения в `main` — workflow пересоберёт и переопубликует сайт. При открытии установленного PWA появится баннер «Доступна новая версия» с кнопкой обновления.

## Лицензия и ограничения

Проект учебный/личный. Использование OpenRouter регулируется его [условиями](https://openrouter.ai/terms); стоимость платных моделей и лимиты бесплатных моделей зависят от вашего аккаунта OpenRouter.
