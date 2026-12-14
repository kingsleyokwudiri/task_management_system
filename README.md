# Task Management System

A REST API for managing users and tasks, built with **Express 5**, **Sequelize 6**, **PostgreSQL**, and **JWT authentication**.

It includes user registration and login, role-based access (user / admin), task assignment, and a test suite that runs without touching your database.

---

## Table of contents

- [What you need before you start](#what-you-need-before-you-start)
- [Setup in 6 steps](#setup-in-6-steps)
- [Environment variables](#environment-variables)
- [Create your first user and admin](#create-your-first-user-and-admin)
- [Run the app](#run-the-app)
- [Run the tests](#run-the-tests)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Database migrations](#database-migrations)
- [Troubleshooting](#troubleshooting)

---

## What you need before you start

You only need four things. Install them in this order if you are starting from scratch.

| # | Tool | Version | Why it is needed | Download |
|---|---|---|---|---|
| 1 | **Node.js** (includes `npm`) | 20 or newer (22 LTS recommended) | Runs the server and installs the project's libraries | <https://nodejs.org> — pick the **LTS** installer |
| 2 | **PostgreSQL** (includes `psql` and `pgAdmin`) | 14 or newer | The database the API stores data in | <https://www.postgresql.org/download/> |
| 3 | **Git** | Any recent version | Downloads the project and tracks changes | <https://git-scm.com/downloads> |
| 4 | A **code editor** | Any | Edit the code and `.env` file | [VS Code](https://code.visualstudio.com) is a good default |

Optional but handy:

- **Postman** or **Insomnia** — to try the endpoints without typing `curl` commands. Download Postman [here](https://www.postman.com/downloads/).
- A terminal. On Windows, **PowerShell** or **Git Bash** both work.

### Check that everything installed correctly

Open a terminal and run:

```bash
node --version     # should print v20.x or higher
npm --version      # should print a version number
psql --version     # should print psql (PostgreSQL) 14 or higher
git --version
```

If a command is "not recognized" or "command not found", the tool either is not installed or is not on your `PATH`. Reinstall it and restart your terminal.

> **Windows tip:** if `psql` is not found, add PostgreSQL's `bin` folder to your PATH, typically
> `C:\Program Files\PostgreSQL\<version>\bin`. You can also use **pgAdmin** (installed with PostgreSQL)
> instead of the `psql` command for every database step below.

---

## Setup in 6 steps

### Step 1 — Get the code

```bash
git clone <repository-url>
cd task_managemet_system
```

No Git? Download the repository as a ZIP and extract it, then open a terminal in that folder.

### Step 2 — Install the project's dependencies

```bash
npm install
```

This downloads everything listed in `package.json` into a local `node_modules/` folder. It can take a minute or two the first time and only needs to be re-run after dependencies change.

### Step 3 — Create the database

The API needs an **empty database** to connect to. It creates the tables itself on startup, so you do not need to write any SQL.

Using `psql`:

```bash
createdb -U postgres task_management_system
```

If `createdb` is unavailable, this is equivalent:

```bash
psql -U postgres -c "CREATE DATABASE task_management_system;"
```

Or with **pgAdmin**: right-click *Databases* → *Create* → *Database…* → name it `task_management_system` → *Save*.

You will be asked for the password you chose for the `postgres` user during PostgreSQL installation — keep it nearby, you need it in the next step.

### Step 4 — Create your `.env` file

The app reads its configuration from a `.env` file in the project root. A template is included:

```bash
cp .env.example .env        # macOS / Linux / Git Bash
copy .env.example .env      # Windows PowerShell or CMD
```

Now open `.env` in your editor and fill in your own values. At minimum, set `DB_PASSWORD` and a real `JWT_SECRET`. See [Environment variables](#environment-variables) for what each one does.

> `.env` is git-ignored on purpose. Never commit real passwords or secrets.

### Step 5 — Start the server

```bash
npm run dev
```

You should see:

```
Database connection established successfully
Server is running on port 5000
```

`npm run dev` restarts the server automatically when you change a file. Use `npm start` for a plain run without auto-restart.

### Step 6 — Confirm it works

With the server running, open another terminal and call the public endpoint:

```bash
curl http://localhost:5000/api/tasks
```

You should get a JSON response like `{ "message": "Tasks retrieved successfully", "tasks": [] }`. That means the API and the database are talking to each other. 🎉

---

## Environment variables

These live in `.env`. The values below come from `.env.example`.

| Variable | Required | Default | Example | Notes |
|---|---|---|---|---|
| `DB_NAME` | Yes | — | `task_management_system` | Must match the database you created in Step 3 |
| `DB_USER` | Yes | — | `postgres` | Your PostgreSQL username |
| `DB_PASSWORD` | Yes | — | `my-secret-password` | Your PostgreSQL password. Quote it if it contains `#` or spaces |
| `DB_HOST` | Yes | — | `localhost` | `localhost` for a local database |
| `DB_DIALECT` | No | `postgres` | `postgres` | Sequelize dialect. Keep `postgres` unless you intentionally changed database engines |
| `DB_PORT` | No | `5432` | `5432` | PostgreSQL's default port |
| `PORT` | No | `5000` | `5000` | Port the API listens on |
| `JWT_SECRET` | Yes | — | a long random string | **The server refuses to start without it.** Used to sign login tokens |

Generate a strong `JWT_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Paste the output into `.env`. Changing this value later invalidates all existing tokens, so everyone simply logs in again.

> **Tests use a separate database name.** `config/config.js` derives `test` and `production` database names
> from `DB_NAME` by appending `_test` and `_prod`. The bundled test suite mocks the models, so it does not
> require those databases to exist.

---

## Create your first user and admin

1. **Register a user** (this is the only open account-creation route):

   ```bash
   curl -X POST http://localhost:5000/api/users \
     -H "Content-Type: application/json" \
     -d '{"name":"Alice","email":"alice@example.com","password":"password123"}'
   ```

   Passwords must be at least 6 characters. New accounts get the `user` role.

2. **Log in** to receive a token:

   ```bash
   curl -X POST http://localhost:5000/api/login \
     -H "Content-Type: application/json" \
     -d '{"email":"alice@example.com","password":"password123"}'
   ```

   The response contains `{ "token": "...", "user": { ... } }`.

3. **Send the token** on protected routes:

   ```bash
   curl http://localhost:5000/api/tasks \
     -H "Authorization: Bearer <paste-token-here>"
   ```

4. **Promote someone to admin.** Deletion and user-management routes require the `admin` role, and there is
   deliberately no API to grant it. Run the helper script instead:

   ```bash
   node scripts/make-admin.js alice@example.com
   ```

   Log in again afterwards so your token reflects the new role.

For quick experiments you can also mint a token directly without logging in:

```bash
node scripts/generate-token.js '{"id":1,"email":"alice@example.com","role":"admin"}' 2h
```

---

## Run the app

| Command | What it does |
|---|---|
| `npm run dev` | Start the server with auto-restart on file changes (development) |
| `npm start` | Start the server once, no auto-restart |
| `npm test` | Run the full test suite |

On every startup the server connects to PostgreSQL and runs `sequelize.sync({ alter: true })`, which creates
or updates the `Users` and `tasks` tables to match the models. No manual schema setup is required.

---

## Run the tests

```bash
npm test
```

The suite uses Node's built-in test runner and mocks the database models, so **no database, `.env` file, or
running server is needed**. It covers authentication, permissions, validation, task CRUD, and error handling.

---

## API reference

All routes are prefixed with `/api`.

### Auth

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/users` | Public | Register a user (`name`, `email`, `password`) |
| `POST` | `/api/login` | Public | Log in, returns `{ token, user }` |

Send the token on protected routes as `Authorization: Bearer <token>`.

### Tasks

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/tasks` | Public | List all tasks |
| `GET` | `/api/tasks/:id` (alias `/api/task/:id`) | Public | Get one task |
| `POST` | `/api/tasks` | Bearer token | Create a task (`title`, `description`, `status`, `assigneeId`, `dueDate`) |
| `PATCH` | `/api/tasks/:id` (alias `/api/task/:id`) | Owner or admin | Update a task |
| `DELETE` | `/api/tasks/:id` (alias `/api/task/:id`) | Admin only | Delete a task |

- `status` must be one of `todo`, `in_progress`, `done`, `cancelled` (defaults to `todo`).
- `userId` is taken from your token, not from the request body.
- Only admins may set `assigneeId` to a different user; everyone else may only assign themselves.

### Users (admin only)

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/users` | List all users |
| `GET` | `/api/users/:id` (alias `/api/user/:id`) | Get one user |
| `PATCH` | `/api/users/:id/role` | Set role: `{ "role": "user" \| "admin" }` |

---

## Project structure

```
index.js            # App setup, middleware, router mounting, startup checks
routes/             # URL wiring only: paths -> middlewares -> controllers
controllers/        # Request handlers: validation + response shaping
models/             # Sequelize models and associations
middlewares/        # authenticate / authorize (JWT + admin check)
utils/              # Shared helpers (routeHelpers, authHelpers)
config/             # Sequelize setup and CLI configuration
scripts/            # make-admin, generate-token
test/               # API tests (node:test)
migrations/ seeders/  # Sequelize CLI folders, ready for production use
```

---

## Database migrations

`.sequelizerc` points `sequelize-cli` at `config/config.js` and the `migrations/` / `seeders/` folders.

```bash
npx sequelize-cli migration:generate --name create-tasks
npx sequelize-cli db:migrate
```

For local development `sync({ alter: true })` is convenient. For production, prefer committed migrations over
schema auto-sync, since `alter: true` can make destructive changes without a review step.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `JWT_SECRET is not set -- cannot start server.` or `Missing required environment variables: ...` | `.env` is missing or incomplete | Copy `.env.example` to `.env` and fill in every value |
| `Dialect needs to be explicitly supplied as of v4.0.0` | No `.env` file, or `DB_DIALECT` is missing/blank | Create `.env` from `.env.example`. On success this now falls back to `postgres`, but a missing `.env` still stops startup |
| `.env` exists but the app still says variables are missing | Windows saved the file as `.env.txt` (Explorer hides known extensions) | Enable *View → File name extensions*, then rename it to exactly `.env` |
| `There was an error connecting to the database` | PostgreSQL not running, wrong credentials, or database not created | Start PostgreSQL, re-check `DB_*` values in `.env`, and run Step 3 |
| `ECONNREFUSED 127.0.0.1:5432` | PostgreSQL service is stopped or uses another port | Start the service, or set `DB_PORT` to the correct port |
| `password authentication failed for user "postgres"` | `DB_PASSWORD` does not match your PostgreSQL password | Update `DB_PASSWORD` in `.env` |
| `database "task_management_system" does not exist` | The database was never created | Run the `createdb` command from Step 3 |
| `EADDRINUSE: address already in use :::5000` | Port 5000 is taken by another process | Stop that process or set a different `PORT` |
| `psql` / `createdb` not recognized | PostgreSQL's `bin` folder is not on your `PATH` | Add it to `PATH`, or use pgAdmin instead |
| `npm install` fails behind a corporate network | Proxy or registry restrictions | Configure `npm config set proxy ...` or ask your network admin |
| `403 Forbidden` on an admin route | Your account is not an admin, or your token predates the promotion | Run `node scripts/make-admin.js <email>` and log in again |
| `401 Unauthorized` on a protected route | Missing, expired, or wrongly signed token | Log in again; make sure `.env` `JWT_SECRET` has not changed |
