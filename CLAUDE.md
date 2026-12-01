# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev            # nodemon + ts-node (transpile-only) on src/server.ts, debugger on port 9229
npm run build          # tsc -> dist/ (includes dist/server.js)
npm start              # node dist/server.js (run build first)
npm run typecheck      # tsc --noEmit
npm run lint           # eslint src (typescript-eslint; `any` is a warning, unused vars are errors)
npm run format         # prettier --write . (4 spaces, single quotes, printWidth 250 — same config as festanabApp)
npm run normalize-aux  # one-off data script, see "The transport allowance" below
```

Node 22.12+ (`.nvmrc`, `engines.node`). There are no tests — `npm test` just exits 1. Pre-commit check is `npm run lint` + `npm run build` (`strict` + `noImplicitAny` + `noUnusedLocals` + `noUnusedParameters`).

Env vars live in `.env.local` (git-ignored; `.env.example` lists the names): `DATABASE_URL`, `PORT`, `SUPABSE_API_URL`, `SUPABSE_PUBLIC_API_KEY`, `SUPABSE_SERVICE_ROLE_KEY` (receipts only), `SUPABASE_RECEIPTS_BUCKET` (optional), `CORS_ORIGINS` (comma-separated allowlist; empty = any origin). The `SUPABSE_` names are misspelled on purpose — that is how they are set in Vercel. `dotenv` is loaded only by `src/server.ts` and the commands, never by `src/app.ts`.

**Never commit without the user reviewing the diff first** — see `.claude/skills/commit/SKILL.md`.

## Architecture

Express + TypeScript REST API for an events/catering business: quoting events, tracking employee hours under Colombian labor rules, and settling billing. MongoDB via Mongoose; Supabase only as the auth token issuer. Deployed to Vercel.

**Two entry points, one app.** `src/server.ts` (local: `await connectDB()` then `listen`) and `src/api/index.ts` (Vercel serverless, per `vercel.json`). Both import `src/app.ts`, where all middleware lives. Anything global (helmet, CORS, body parsing, 404, error handler) belongs in `src/app.ts`.

**Database connection.** `src/config/database.ts` caches one `mongoose.connect` promise on `global` so warm serverless invocations reuse it, uses `maxPoolSize: 10` and `bufferCommands: false`, and **throws** instead of calling `process.exit` (only `src/server.ts` and the commands exit the process). `src/app.ts` mounts an `ensureDb` middleware in front of `/api`, so no route runs a query before the connection is ready.

**Routing.** `src/app.ts` mounts `src/routes.ts` at `/api`, which mounts one router per component. Full paths look like `/api/event/get-hours-by-event-id/:eventId`. Endpoint names are verb-ish kebab-case (`add-edit-event`, `delete-hour/:id`), and a single `add-edit-*` POST handles both create and update, branching on whether `_id` is present in the body. `GET /api/util/version` is a public healthcheck that does not touch Mongo.

**Component layering** — `src/components/<domain>/`:

- `<domain>.router.ts` — paths + per-route `verifyToken`
- `controller/*.ts` — manual validation, orchestration, HTTP shaping
- `service/*.ts` — all Mongoose queries and aggregation pipelines
- `model/*.ts` — schema + exported `I<Name>` interface

Controllers and services are written as `const` arrow functions with one `export { ... }` block at the bottom. Controllers never touch models directly; services never touch `req`/`res`.

**Conventions that look like bugs but are load-bearing** (an Angular client depends on them):

- Every success response is wrapped as `{ data: ... }`.
- Most handlers return **201 even for GETs** (47 occurrences). Don't normalize these without checking the client.
- The hour field is `auxiliaryTrasport` (misspelled) across model, utils, and API.

**Errors.** Every handler is `try { ... } catch (error) { next(error) }`; `src/middleware/errorHandler.ts` is the only place that formats errors, always as `{ error: { message, details } }`. It maps Mongoose `ValidationError`/`CastError` and `BSONError` to 400, duplicate key (`E11000`) to 409, `express.json` failures to 413/400, and anything else to a 500 with a generic message (the real error goes to `console.error`). Throw an `HttpError` from `src/shared/http/http-error.ts` (`badRequest`, `notFound`, `conflict`…) to pick the status yourself. Unmatched routes get a JSON 404 from `notFoundHandler`. Some controllers still return 400 inline as `res.status(400).json({ message }); return;` — note the `return` after `res`, not `return res`, which is the pattern that keeps the `void` handler signature valid. `zod` is in `package.json` but not yet used; validation is hand-written.

**Auth.** `verifyToken` (`src/middleware/verifyToken.ts`) pulls the Bearer token, calls `supabase.auth.getUser(token)`, and sets `req.user` (typed as supabase-js `User` on `AuthenticatedRequest`). Valid tokens are cached in memory for 60 s keyed by SHA-256 of the token, so a burst of requests with one token costs one Supabase round trip per instance. 401s use the same `{ error: { message } }` envelope as everything else. It is applied **per route, not globally**, and several routes are deliberately public — `add-hour`, `delete-hour/:id`, `get-employee-events-by-cc/:cc`, `event-detail/:eventId`, `event-detail/update-status`, `get-totals-by-event`, `get-customer-quote/:id`, `get-employee-billing/...`, `debug-classify-hours`, `util/version`. These back an employee-facing flow with no login (commits "make add-hour endpoint public", "make delete-hour endpoint public"). Check git history before adding `verifyToken` to an unprotected route.

**Hardening in `src/app.ts`.** `helmet`, `x-powered-by` disabled, CORS allowlist from `CORS_ORIGINS`, `express.json` limited to 100 kB globally and 6 MB only under `/api/event/payment-receipt` (the base64 receipt upload). User-supplied search strings go through `src/util/escape-regex.util.ts` (`containsRegex`, `exactRegex`) before becoming a `$regex`.

## The hours/payroll pipeline

This is the core domain logic. An `Hour` record stores both the hour count and the money per Colombian labor category: ordinary day/night, overtime day/night, Sunday-or-holiday day/night, and overtime Sunday-or-holiday day/night, plus `total`.

`addNewHour` / `editHour` in `hour.controller.ts` run the same chain:

1. `checkOverlap` → `findOverlappingHour` — rejects with **409** if the range overlaps another record for the same `(eventId, employeeId)`. Only records with a non-null `endTime` are considered.
2. `getSetting()` — the `Setting` collection is a **singleton**; the service creates it with defaults if missing. Its fields are percentage surcharges (e.g. `25` meaning +25%).
3. `buildWorkParams(settings)` (`src/util/build-work-params.util.ts`) — turns those percentages into multipliers (`1 + pct/100`). Shift shape is hard-coded here: `maxDailyHours: 7`, `dayShift` 06:00–19:00, and `workingDays: [0..6]` (all seven, so the "non-working day" branch in the classifier never fires).
4. `classifyWorkedHoursV2` (`src/util/classify-worked-hours-v2.util.ts`) — walks the interval in **15-minute ticks**, resolving each tick's Bogota date/weekday/hour through `src/util/bogota-time.util.ts` (one module-level `Intl.DateTimeFormat`; also exports `BOGOTA_UTC_OFFSET`, `bogotaDayString`, `bogotaDayStart`). This is what makes overnight and multi-day shifts classify correctly; it is why timestamps must be passed as real `Date`s and not local-time hour numbers. `maxOrdinaryHoursPerShift` is consumed across the whole range, so everything past hour 7 of a shift is overtime regardless of calendar day.
5. `getHolidaysInRange` (`src/util/get-holidays-in-range.util.ts`) — Colombian holidays come first from the committed list `src/data/co-holidays.data.ts` (2025–2027, downloaded from Nager.Date); only a year missing there triggers a `fetch` to `date.nager.at`, with a 3 s timeout. **Add the next year to that file before it starts** so hour creation never depends on the external API.
6. `buildRates` (`src/util/build-rates.util.ts`) — multiplies each bucket by `hourPrice × multiplier` and **rounds every value to the nearest 1000** COP. It prices worked hours only; `auxiliaryTrasport` is forced to `0` on the record.

`POST /api/event/debug-classify-hours` runs steps 2–6 on an arbitrary `{startTime, endTime, hourPrice}` without persisting — use it to verify classification changes.

Editing an hour clears approval (`approved`, `approvedBy`, `approvedAt`, `observations`); `PATCH /set-hour-approval/:id` sets it from `req.user.id`.

### The transport allowance is not part of an `Hour`

`auxiliaryTrasport` is owed **once per employee per Bogota calendar day, across events**. It lives in `src/util/transport-allowance.util.ts` (pure, no Mongo): `coveredBogotaDays`, `resolveDayOwnership` (a shared day belongs to the event holding the employee's earliest record that day), `computeEmployeeAllowance` → `{ transportDays, transportAllowance, legacyDays }`. A day whose records already carry an embedded `auxiliaryTrasport > 0` (pre-change data) pays nothing more and counts as `legacyDays`. `hour.service.ts` applies it in `attachTransportAllowance` / `getEventTransportAllowance`, and `getTotalsByEvent` folds it into `totalHourCost`. `npm run normalize-aux` (`src/commands/normalize-transport-allowance.ts`) strips the embedded allowance from events that are not `completed`; dry run by default, `-- --apply` writes and leaves a JSON backup in the cwd.

## Event data model

`Event` is a thin header (customer, owner, description, location, nit, date, time, `status`: `inQuote | approved | pending | completed`). Everything else hangs off `eventId` in sibling collections:

- **`EventDetail`** — one document per event holding embedded `section[] → items[]` (the quote line items, with `rentalPrice` vs `costPrice` and `owner: Propio | Tercero`). `getEventDetailByEventId` **auto-creates and saves** a seeded default (Spanish "Logistica" and "Administración, Imprevistos y Utilidad" sections) when none exists — so `GET /event-detail/:eventId` has a write side effect. Item edits use positional/`arrayFilters` updates, not read-modify-write.
- **`Hour`**, **`EmployeeService`**, **`Bill`** — per-event cost rows.
- **`EventEmployee`** — assignment join table. Deleting an assignment also deletes that employee's `Hour` records for the event.
- **`CustomerQuote`** — an immutable snapshot of totals + the whole `EventDetail` at one moment, with `utility = totalRentalPrice - totalHourCost - totalBillValue`.
- **`EventBilling`** — an immutable settlement snapshot. `setEventBilling` (exposed as a **GET** that writes) deletes the prior snapshot and rebuilds it from `getEmployeeWithRecords`, a `$unionWith` aggregation that merges employees who have hours with employees who only have services, then totals both per employee.
- **`PaymentReceipt`** — one per `(eventId, employeeId)`, Supabase Storage metadata of the transfer receipt, joined in JS by both billing reads so it survives a re-settlement.

`getTotalsByEvent` is the live (non-snapshot) rollup: rental/cost from `EventDetail` items, `value` from `Bill`, `total` from `Hour` plus the transport allowance.

**Cascading deletes are manual.** `deleteEventById` in `event.controller.ts` sequentially deletes the event, hours, detail, customer quotes, employee services and payment receipts — no transaction, no Mongoose hooks. `EventBilling` and `EventEmployee` are not cleaned up. Any new collection keyed by `eventId` has to be added to that controller by hand.

**Aggregations hard-code collection names.** `$lookup`/`$unionWith` stages reference `"events"`, `"hours"`, `"employeeservices"`, `"eventemployees"` as literals, so renaming a Mongoose model silently breaks dashboard and billing queries.

## Other gotchas

- **`cc` type mismatch.** `Employee.cc` is a `Number`; `Hour.cc` and `EmployeeService.cc` are `String`. `getEmployeeEventsByCc` coerces with `Number(cc)` before matching employees.
- **Only one index exists** (`PaymentReceipt` `{eventId, employeeId}` unique). Every other query is a collection scan; adding indexes is planned work.
- **Language.** Domain vocabulary, inline comments, and all client-facing messages are Spanish; identifiers are English (with Spanish abbreviations like `hrsExtDomNoc`). Follow the surrounding file.
