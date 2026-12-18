# Hosting tracker

I look after websites, domains and servers for my clients. Some I invoice, some the client pays directly, some I pay up front and charge later, and it is easy to lose track of which is which. I built this app to keep it all in one place: what to invoice now, what is about to expire and who pays for it, how many hours are left in the packages I sold.

This repository is the public version: the app I use, with an invented agency inside instead of my clients.

The interface, the code and its comments are in Italian, because the app is for an Italian user: me.

![Overview: what to invoice now and which renewals are coming](docs/panoramica.png)

## Try it

There is no online demo: it runs on your machine. You need Node 20.19 or later, and no account, database or configuration.

```
npm install
npm run dev
```

Open http://localhost:3000. You can change anything: the data lives in memory and comes back as it was when you restart. A good place to start is **Fatture → Aggiorna da Fatture in Cloud**, which brings in two new invoices: one moves a due date forward, the other creates a new client and a service to check.

```
npm test             # rules, import and demo, on a real Postgres in memory
npm run lint
npm run typecheck
npm run build
```

## How it works

Next.js (App Router, server components and server actions), Postgres with Drizzle, plain CSS with a little Tailwind.

- `src/lib` has the rules for dates, deadlines, amounts and hours, as plain functions that never touch the database. The login is there too.
- `src/lib/fic` imports clients and invoices and works out the recurring services from the invoice lines.
- `src/db` has the schema and the queries, `src/actions` the writes, `src/app` the pages.
- `src/demo` has the invented agency.

![The review queue: the app proposes, I confirm](docs/da-verificare.png)

## Choices worth explaining

**Deadlines are worked out, not stored.** The database keeps a date and whether the service renews by itself. "Expired" and "due soon" follow from those and from today, in [`scadenze.ts`](src/lib/scadenze.ts). If a service renews by itself, a past date means it has already renewed, so the date moves forward one cycle at a time. If it does not, it has expired. A stored status would need a nightly job, and would be wrong the day the job fails. Dates are `YYYY-MM-DD` text, and "today" is today in Rome even when the server runs in UTC.

**Imported data is a proposal.** Invoices say what I charge, not where a site is hosted or who pays the registrar. Services found in the invoices go into a queue, with a suggested answer and the reason for it. Until I confirm one, each import can rewrite it. After that, an import can only move its dates forward and fill in answers I left empty.

**Migrations refuse to delete data.** They are meant to run by themselves before each release, with nobody watching, all in one transaction. If one drops a table or a column, or deletes rows, [the script](scripts/migra.mjs) stops with an error until I allow it by hand.

**No passwords in the database.** For each server or service the app keeps only the name of the entry in my password manager, and the field rejects text that looks like a key. My own login is a scrypt hash in an environment variable.

**The demo is the app, not a copy of it.** In development, without `DATABASE_URL`, the app starts [PGlite](https://pglite.dev) (Postgres compiled to WebAssembly) inside its own process, runs the same migrations and fills it through the same import, reading from [an invented source](src/demo/fonte.ts) that replaces the real one behind a [two-method interface](src/lib/fic/fonte.ts). Every invented date is a number of days from today, so there is always something due next week.

**The demo cannot end up on a real server.** It has no login, so it starts only in development and only without `DATABASE_URL`: [one function](src/lib/modalita.ts) decides. A production server where that variable is missing shows a login that lets nobody in. Without this rule it would look fine, accept my data and lose it at the first restart.

![An hours package: what was sold, what was done, what is left](docs/pacchetto-ore.png)

## Use it with a real database

Copy `.env.example` to `.env.local` and set `DATABASE_URL` (any Postgres, or Neon). `npm run password` gives you the value for `APP_PASSWORD_HASH`. `APP_SECRET` is any long random text. Then run `npm run db:migrate`, `npm run build` and `npm start`: the demo data is gone and the login is on. You would have to write your own source for the invoices: my real one reads from another private service of mine, and is not here.

## Limits

- It has one user. There are no roles and no accounts.
- On Neon queries go over HTTP, one at a time, without transactions. An import that stops halfway is fixed by running it again, which adds no duplicates, but it is not all or nothing.
- The migration check looks for `DROP`, `TRUNCATE` and `DELETE` in the SQL. It does not understand an `UPDATE` that overwrites a column: I still have to read what I run.
- The demo keeps a whole Postgres in memory: after opening every page, `npm run dev` was using about 1.2 GB on my machine.
- Reading services from invoice lines relies on the words I use in my invoices. Yours would need other rules, in [`ricava.ts`](src/lib/fic/ricava.ts).

## License

MIT. Made by [Ennio Cecco](https://www.enniocecco.it).
