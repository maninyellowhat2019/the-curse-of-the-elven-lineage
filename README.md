# Хроники стола

Веб-приложение для D&D кампании: аккаунты участников, персонажи, общий мир и предметы,
личные заметки, закрытый кабинет мастера и календарь игр.

Текущее состояние — **этап 0**: каркас, регистрация, вход, роли и разделы-заглушки.

## Стек

- Next.js 16 (App Router) + React 19 + TypeScript
- PostgreSQL + Drizzle ORM
- Tailwind CSS 4
- Собственная сессионная авторизация (httpOnly cookie, scrypt-хеши паролей)
- Деплой: Vercel + Supabase (или любой Postgres)

## Быстрый старт

### 1. База данных (Supabase)

1. Создайте проект на [supabase.com](https://supabase.com).
2. Откройте **Project Settings → Database → Connection string**.
3. Скопируйте `.env.example` в `.env` и подставьте строки подключения:
   - `DATABASE_URL` — pooler, порт `6543` (используется приложением);
   - `DIRECT_URL` — прямое подключение, порт `5432` (используется миграциями).

### 2. Установка и миграции

```bash
npm install
npm run db:migrate
npm run dev
```

Приложение: http://localhost:3000

### Локальный Postgres вместо Supabase

```bash
createdb dnd
```

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/dnd"
DIRECT_URL="postgresql://postgres:postgres@localhost:5432/dnd"
```

## Скрипты

| Команда | Что делает |
| --- | --- |
| `npm run dev` | dev-сервер |
| `npm run build` | production-сборка |
| `npm run start` | запуск собранного приложения |
| `npm run typecheck` | проверка типов |
| `npm run db:generate` | сгенерировать SQL-миграцию по схеме |
| `npm run db:migrate` | применить миграции |
| `npm run db:push` | синхронизировать схему без миграций (только для разработки) |
| `npm run db:studio` | Drizzle Studio |

### Диагностика

```bash
node scripts/check-db.mjs            # проверка подключения из .env
node scripts/check-db.mjs "<url>"    # проверка конкретной строки подключения
node scripts/db-info.mjs             # список таблиц и количество строк
```

## Роли

- **Первый зарегистрированный пользователь становится мастером (`DM`)**, все следующие — игроками (`PLAYER`).
- Роль хранится в `memberships` и проверяется на сервере (`src/lib/permissions.ts`).
- Кабинет мастера `/dm` недоступен игрокам (404), но настоящая защита данных появится
  вместе с самими данными: закрытые материалы не должны попадать в ответы API игрокам.

Сменить роль вручную:

```sql
UPDATE memberships SET role = 'DM' WHERE user_id = '<uuid пользователя>';
```

## Структура

```
src/
├── app/
│   ├── (auth)/            # login, register
│   ├── (app)/             # защищённая часть: дашборд и разделы
│   ├── globals.css
│   └── layout.tsx
├── components/
│   ├── app-shell.tsx      # сайдбар на десктопе, нижняя навигация на телефоне
│   ├── form.tsx
│   └── section-placeholder.tsx
├── db/
│   ├── schema.ts          # users, campaigns, memberships, sessions
│   └── index.ts           # ленивое подключение
└── lib/
    ├── actions/auth.ts    # server actions: регистрация, вход, выход
    ├── auth.ts            # сессии, хеширование паролей
    ├── permissions.ts     # единая точка проверки прав
    ├── sections.ts        # навигация и описание разделов
    └── validation.ts
```

## Безопасность (что уже сделано и что дальше)

Сделано:

- пароли — scrypt со случайной солью, сравнение через `timingSafeEqual`;
- в cookie лежит случайный токен, в базе — только его sha256;
- cookie `httpOnly`, `sameSite=lax`, `secure` в production;
- сессии истекают через 30 дней и удаляются при выходе;
- серверная проверка сессии в layout защищённой части.

Перед публичным доступом добавить:

- rate limit на вход и регистрацию;
- подтверждение email (если понадобится);
- проверку прав на каждом запросе к закрытым данным мастера;
- бэкапы базы.

## Дорожная карта

1. **Персонажи** — лист персонажа, лимит 5, вкладки «Личные» и «NPC».
2. **Предметы и Мир** — общие справочники, дерево разделов, поиск.
3. **Заметки** — личные и публичные.
4. **Кабинет мастера** — монстры, карты, сценарии, сюжет; изоляция данных.
5. **Календарь** — даты игр, итоги, запросы мастеру.
6. **Полировка** — мобильный опыт, экспорт, бэкапы.
