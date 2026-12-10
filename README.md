# Task Management System

Express + Sequelize (Postgres) API with JWT auth, modeled on the `nit` tutorial project.

## Setup

```bash
npm install
# create the database named in .env (DB_NAME)
createdb task_management_system   # or use pgAdmin / psql
npm run dev
```

The server syncs the `Users` and `tasks` tables on boot (`sequelize.sync({ alter: true })`).

## Project structure

```
index.js            # app setup, middleware, mounts the routers
routes/             # URL wiring only: paths -> middlewares -> controller
controllers/        # request handlers: validation + response shaping
models/             # Sequelize models and associations
middlewares/        # authenticate / authorize (JWT + admin check)
utils/              # shared helpers (routeHelpers, authHelpers)
config/ migrations/ seeders/ scripts/ test/
```

## Environment

Copy `.env.example` to `.env` and fill in your values. `JWT_SECRET` is required at startup for login and protected routes.

## Auth

- `POST /api/users` — register (`name`, `email`, `password`)
- `POST /api/login` — returns `{ token, user }`
- Send `Authorization: Bearer <token>` on protected routes.

Admin-only routes use the `authorize` middleware. Promote a user with:

```bash
node scripts/make-admin.js someone@example.com
```

Mint a test token with:

```bash
node scripts/generate-token.js '{"id":1,"email":"student@example.com"}' 2h
```

## Tasks

`POST` and `PATCH` require `Authorization: Bearer <token>` (`PATCH` is restricted to the task owner or an admin, and only admins can set `assigneeId` to another user); `DELETE` requires an admin; the two `GET` routes are public.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/tasks` | Get all tasks |
| `GET` | `/api/tasks/:id` (alias `/api/task/:id`) | Get one task |
| `POST` | `/api/tasks` | Add a task (`title`, `description`, `status`, `assigneeId`, `dueDate`) |
| `PATCH` | `/api/tasks/:id` (alias `/api/task/:id`) | Update/edit a task |
| `DELETE` | `/api/tasks/:id` (alias `/api/task/:id`) | Delete a task (admin) |

`status` is one of `todo`, `in_progress`, `done`, `cancelled`.

## Users (admin)

- `GET /api/users`
- `GET /api/users/:id` (alias `/api/user/:id`)
- `PATCH /api/users/:id/role` with `{ "role": "user" | "admin" }`

## Tests

```bash
npm test
```

## Migrations

`.sequelizerc` points `npx sequelize-cli` at `config/config.js` and the `migrations/` / `seeders/` folders:

```bash
npx sequelize-cli migration:generate --name create-tasks
npx sequelize-cli db:migrate
```

For production, prefer migrations over `sync({ alter: true })`.
