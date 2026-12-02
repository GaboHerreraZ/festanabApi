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
npm run normalize-aux    # one-off data script, see "The transport allowance" below
npm run find-duplicates  # read-only: documents that would violate the unique indexes
npm run list-indexes     # waits for Mongoose to build the declared indexes and lists them
npm run compare-rollups  # read-only: canonical JSON of settlement roll-ups + totals (add --open for unsettled events) — diff it across versions
npm run compare-dashboard -- 2026   # read-only: the four dashboard payloads of a year + per-event reconciliation — diff it across versions
```

Node 22.12+ (`.nvmrc`, `engines.node`). There are no tests — `npm test` just exits 1. Pre-commit check is `npm run lint` + `npm run build` (`strict` + `noImplicitAny` + `noUnusedLocals` + `noUnusedParameters`).

Env vars live in `.env.local` (git-ignored; `.env.example` lists the names): `DATABASE_URL`, `PORT`, `SUPABSE_API_URL`, `SUPABSE_PUBLIC_API_KEY`, `SUPABSE_SERVICE_ROLE_KEY` (receipts only), `SUPABASE_RECEIPTS_BUCKET` (optional), `CORS_ORIGINS` (comma-separated allowlist; empty = any origin). The `SUPABSE_` names are misspelled on purpose — that is how they are set in Vercel. `dotenv` is loaded only by `src/server.ts` and the commands, never by `src/app.ts`.

**Never commit without the user reviewing the diff first** — see `.claude/skills/commit/SKILL.md`.

## Architecture

Express + TypeScript REST API for an events/catering business: quoting events, tracking employee hours under Colombian labor rules, and settling billing. MongoDB via Mongoose; Supabase only as the auth token issuer. Deployed to Vercel.

**Two entry points, one app.** `src/server.ts` (local: `await connectDB()` then `listen`) and `src/api/index.ts` (Vercel serverless, per `vercel.json`). Both import `src/app.ts`, where all middleware lives. Anything global (helmet, CORS, body parsing, 404, error handler) belongs in `src/app.ts`.

**Database connection.** `src/config/database.ts` caches one `mongoose.connect` promise on `global` so warm serverless invocations reuse it, uses `maxPoolSize: 10` and `bufferCommands: false`, and **throws** instead of calling `process.exit` (only `src/server.ts` and the commands exit the process). `src/app.ts` mounts an `ensureDb` middleware in front of `/api`, so no route runs a query before the connection is ready.

**Routing.** `src/app.ts` mounts `src/routes.ts` at `/api`, which mounts one router per component. Full paths look like `/api/event/get-hours-by-event-id/:eventId`. Endpoint names are verb-ish kebab-case (`add-edit-event`, `delete-hour/:id`), and a single `add-edit-*` POST handles both create and update, branching on whether `_id` is present in the body. `GET /api/util/version` is a public healthcheck that does not touch Mongo. The dashboard's `month` query param is **1-12** on the wire and `dashboardQuery` converts it to the zero-based index `getMonthRange` and `MONTH_LABELS` expect; only `dashboard/cards` takes it. The three chart routes declare `dashboardYearQuery` (year only) because they are 12-month series, so the `month` the client still sends is dropped by zod instead of being validated and then ignored in the controller. Writes use POST: `POST /event-billing/:id` (settle) and `POST /clone-event/:eventId` keep a `GET` alias only until the deployed client uses POST — delete the alias then.

**Component layering** — `src/components/<domain>/`:

- `<domain>.router.ts` — paths, per-route `verifyToken` and `validate({ params, query, body })`
- `<domain>.schema.ts` — the zod schemas for that router's bodies/params/queries (+ their inferred types)
- `controller/*.ts` — `asyncHandler` handlers that read the validated request, call one service and answer with `ok` / `created` / `noContent`. No business rules here.
- `service/*.ts` — all Mongoose queries, aggregation pipelines and business rules
- `model/*.ts` — schema (+ indexes, `timestamps: true`) and exported `I<Name>` interface

**Reuse instead of copies.** `src/shared/base.service.ts` → `createBaseService(Model)` gives `findAll` (lean), `findById` (lean), `create`, `update` (runValidators) and `remove`; every catalogue service is one line (`const customers = createBaseService(Customer)`), and `events`, `bills`, `employeeServices`, `settings` are built the same way. `src/shared/http/crud-controller.ts` → `crudController(service, notFoundMessage)` returns the `list` / `addEdit` / `remove` handlers that the five catalogue controllers destructure. A new catalogue (model + schema + two lines of service/controller + router) should be under 40 lines in total. Business rules that span models live in dedicated services: `hour-calculation.service.ts` (overlap 409, pricing, approval reset, debug classification), `event-settlement.service.ts` (`settleEvent`, `cloneEvent`), `customer-quote.service.ts` (quote snapshots), `event-cascade.service.ts` (delete).

Controllers and services are written as `const` arrow functions with one `export { ... }` block at the bottom (the new services use named `export const`). Controllers never touch models directly; services never touch `req`/`res`.

**Wire contract** (the Angular client depends on it):

- Every success response is wrapped as `{ data: ... }` through `ok` / `created` / `noContent` in `src/shared/http/respond.ts`: reads and updates 200, creates 201, deletes **204 with no body**. `add-edit-*` is 201 when it creates and 200 when it updates. A missing resource is a 404 (`throw notFound(...)`), never `data: null` — except `get-event-billing`, where `null` means "not settled yet".
- The hour field is `auxiliaryTrasport` (misspelled) across model, utils, and API.

**Controllers** are `asyncHandler(async (req, res) => { ... })` (`src/shared/http/async-handler.ts`): no try/catch, any throw reaches `errorHandler`. To answer an error, throw an `HttpError` from `src/shared/http/http-error.ts` (`badRequest`, `unauthorized`, `notFound`, `conflict`). Read the request through `req.body as XxxBody` / `req.params as XxxParams` — the types come from the zod schemas.

**Validation** is a `validate({ params?, query?, body? })` middleware per route (`src/shared/http/validate.ts`), with the schemas next to each router (`<domain>.schema.ts`; shared pieces such as `objectId`, `optionalObjectId`, `idParams`, `eventIdParams`, `money`, `dateInput`, `eventStatus` in `src/shared/schemas/common.schema.ts`). It replaces `req.body`/`params`/`query` with the parsed value: unknown fields are stripped (no mass assignment), numbers and dates are coerced. Failures are 400 `{ error: { message: "Datos inválidos en 'x': …", details: [{ path, message }] } }`. A new route **must** declare its schemas; a service must never see an unvalidated body.

**Errors.** `src/middleware/errorHandler.ts` is the only place that formats errors, always as `{ error: { message, details } }`. It maps `HttpError` to its status, Mongoose `ValidationError`/`CastError` and `BSONError` to 400, duplicate key (`E11000`) to 409, `express.json` failures to 413/400, and anything else to a 500 with a generic message (the real error goes to `console.error`). Unmatched routes get a JSON 404 from `notFoundHandler`.

**Auth.** `verifyToken` (`src/middleware/verifyToken.ts`) pulls the Bearer token, calls `supabase.auth.getUser(token)`, and sets `req.user` (typed as supabase-js `User` on `AuthenticatedRequest`). Valid tokens are cached in memory for 60 s keyed by SHA-256 of the token, so a burst of requests with one token costs one Supabase round trip per instance. 401s use the same `{ error: { message } }` envelope as everything else. It is applied **per route, not globally**, and several routes are deliberately public — `add-hour`, `delete-hour/:id`, `get-employee-events-by-cc/:cc`, `event-detail/:eventId`, `event-detail/update-status`, `get-totals-by-event`, `get-customer-quote/:id`, `get-employee-billing/...`, `debug-classify-hours`, `util/version`. These back an employee-facing flow with no login (commits "make add-hour endpoint public", "make delete-hour endpoint public"). Check git history before adding `verifyToken` to an unprotected route.

**Hardening in `src/app.ts`.** `helmet`, `x-powered-by` disabled, CORS allowlist from `CORS_ORIGINS`, `express.json` limited to 100 kB globally and 6 MB only under `/api/event/payment-receipt` (the base64 receipt upload). User-supplied search strings go through `src/util/escape-regex.util.ts` (`containsRegex`, `exactRegex`) before becoming a `$regex`.

## The hours/payroll pipeline

This is the core domain logic. An `Hour` record stores both the hour count and the money per Colombian labor category: ordinary day/night, overtime day/night, Sunday-or-holiday day/night, and overtime Sunday-or-holiday day/night, plus `total`.

`addNewHour` / `editHour` in `hour.controller.ts` run the same chain through `hour-calculation.service.ts` (`assertNoOverlap`, `loadWorkParams`, `priceHour`, `clearApproval`; `classifyRange` is the debug variant):

1. `assertNoOverlap` → `findOverlappingHour` — throws a **409** (`{ error: { message, details: <conflicting record> } }`) if the range overlaps another record for the same `(eventId, employeeId)`. Only records with a non-null `endTime` are considered; an open shift (no `endTime`) is stored unpriced. Bodies are validated by `hourBody` / `editHourBody` in `event.schema.ts` (`endTime > startTime`, ObjectIds, coerced dates) before the controller runs.
2. `getSetting()` — the `Setting` collection is a **singleton**, read with one atomic `findOneAndUpdate(..., { upsert: true })` that creates it with the schema defaults if missing (two concurrent requests can no longer create two). Returns a lean object. Its fields are percentage surcharges (e.g. `25` meaning +25%).
3. `buildWorkParams(settings)` (`src/util/build-work-params.util.ts`, returns the typed `WorkParams`) — turns those percentages into multipliers (`1 + pct/100`). Shift shape is hard-coded here: `maxDailyHours: 7`, `dayShift` 06:00–19:00, and `workingDays: [0..6]` (all seven — Sundays and holidays are detected by calendar, so the "non-working day" branch in the classifier never fires).
4. `classifyWorkedHoursV2` (`src/util/classify-worked-hours-v2.util.ts`) — walks the interval in **15-minute ticks**, resolving each tick's Bogota date/weekday/hour through `src/util/bogota-time.util.ts` (one module-level `Intl.DateTimeFormat`; also exports `BOGOTA_UTC_OFFSET`, `bogotaDayString`, `bogotaDayStart`). This is what makes overnight and multi-day shifts classify correctly; it is why timestamps must be passed as real `Date`s and not local-time hour numbers. `maxOrdinaryHoursPerShift` is consumed across the whole range, so everything past hour 7 of a shift is overtime regardless of calendar day.
5. `getHolidaysInRange` (`src/util/get-holidays-in-range.util.ts`) — Colombian holidays come first from the committed list `src/data/co-holidays.data.ts` (2025–2027, downloaded from Nager.Date); only a year missing there triggers a `fetch` to `date.nager.at`, with a 3 s timeout. **Add the next year to that file before it starts** so hour creation never depends on the external API.
6. `buildRates(hour, breakdown, workParams)` (`src/util/build-rates.util.ts`, typed with `HourBreakdown` / `WorkParams`, returns `T & RatedHourFields`) — multiplies each bucket by `hourPrice × multiplier` and **rounds every value to the nearest 1000** COP (`ROUNDING_COP`); `total` is the unrounded sum rounded once, so it is not necessarily the sum of the rounded buckets. It prices worked hours only; `auxiliaryTrasport` is forced to `0` on the record.

`POST /api/event/debug-classify-hours` runs steps 2–6 on an arbitrary `{startTime, endTime, hourPrice}` without persisting — use it to verify classification changes.

Editing an hour clears approval (`approved`, `approvedBy`, `approvedAt`, `observations`); `PATCH /set-hour-approval/:id` sets it from `req.user.id`.

### The transport allowance is not part of an `Hour`

`auxiliaryTrasport` is owed **once per employee per Bogota calendar day, across events**. It lives in `src/util/transport-allowance.util.ts` (pure, no Mongo): `coveredBogotaDays`, `resolveDayOwnership` (a shared day belongs to the event holding the employee's earliest record that day), `computeEmployeeAllowance` → `{ transportDays, transportAllowance, legacyDays }`. A day whose records already carry an embedded `auxiliaryTrasport > 0` (pre-change data) pays nothing more and counts as `legacyDays`. `hour.service.ts` applies it in `attachTransportAllowance` / `getEventTransportAllowance`, both through `computeEventAllowances`, which loads the cross-event records of **all** the event's employees in one `$in` query (the union of days is a harmless superset: `computeEmployeeAllowance` only pays the days this event has). `getTotalsByEvent` folds it into `totalHourCost`, reusing the `Hour` rows it already read. `npm run normalize-aux` (`src/commands/normalize-transport-allowance.ts`) strips the embedded allowance from events that are not `completed`; dry run by default, `-- --apply` writes and leaves a JSON backup in the cwd.

## Event data model

`Event` is a thin header (customer, owner, description, location, nit, date, time, `status`: `inQuote | approved | pending | completed`). Everything else hangs off `eventId` in sibling collections:

- **`EventDetail`** — one document per event holding embedded `section[] → items[]` (the quote line items, with `rentalPrice` vs `costPrice` and `owner: Propio | Tercero`). `getEventDetailByEventId` is an atomic upsert (`$setOnInsert` of the seeded "Logistica" and "Administración, Imprevistos y Utilidad" sections), so `GET /event-detail/:eventId` still creates the document on first read, but idempotently; `eventId` is a unique index. Item edits use positional/`arrayFilters` updates, not read-modify-write. `addSection` / `addItemToSection` return `null` (→ 404) when the target does not exist instead of reporting success.
- **`Hour`**, **`EmployeeService`**, **`Bill`** — per-event cost rows.
- **`EventEmployee`** — assignment join table. Deleting an assignment also deletes that employee's `Hour` records for the event.
- **`CustomerQuote`** — an immutable snapshot of totals + the whole `EventDetail` at one moment, with `utility = totalRentalPrice - totalHourCost - totalBillValue`.
- **`EventBilling`** — an immutable settlement snapshot, one per event (`event._id` unique). `setEventBilling` (`POST /event-billing/:id`) rebuilds it from `getEmployeeWithRecords` and stores it with a single `findOneAndReplace(..., { upsert: true })`, so a failure can no longer leave the event without a snapshot. `getEmployeeWithRecords` runs two grouped aggregations (hours per employee, services per employee) and merges them in memory; `grandTotal = totalHours + totalServices + transportAllowance`.
- **`PaymentReceipt`** — one per `(eventId, employeeId)`, Supabase Storage metadata of the transfer receipt, joined in JS by both billing reads so it survives a re-settlement.

`getTotalsByEvent` is the live (non-snapshot) rollup: rental/cost from `EventDetail` items, `value` from `Bill`, `total` from `Hour` plus the transport allowance.

**The dashboard imputes money to the month of `event.date`.** Every money pipeline in `dashboard.service.ts` goes through `childSumByEvents`, which starts on `Event` and `$lookup`s the child by `eventId`, so `$month` sees the _event's_ date and never the bill's or the hour record's: a gasto paid in December for a January event counts in January, and hours logged in October for a November event cost November. Months are cut with `bogotaDayStart` and `$month` carries `timezone: BOGOTA_TZ`, so nothing depends on the host timezone (local is UTC-5, Vercel is UTC). `getMonthlyHours` and the `totalHoursWorked` card are the one deliberate exception — they are hours _worked_ in the calendar month, a payroll figure, so they stay on `hour.date` and can legitimately disagree with the cost next to them. Monthly cost is `Bill.value + Hour.total + EmployeeService.total`, which is **not** `getTotalsByEvent`'s cost: that one adds the transport allowance (per-event, day-ownership rule) and ignores employee services. `npm run compare-dashboard -- <year>` prints both side by side with the delta.

**Cascading deletes go through `event-cascade.service.ts`.** `deleteEventCascade` deletes the event and every model listed in `EVENT_CHILD_MODELS` (plus `EventBilling` by `event._id`) inside `session.withTransaction`, falling back to sequential deletes when the server is a standalone without replica set; Storage objects of payment receipts are removed afterwards, best effort. **A new collection keyed by `eventId` only needs a line in `EVENT_CHILD_MODELS`.**

**Collection names come from the models.** `$lookup` stages use `COLL.*` from `src/shared/collections.ts` (`Model.collection.name`), never string literals — a wrong literal does not fail, it returns empty.

**Indexes** are declared on each schema (`schema.index(...)`) and built by Mongoose on startup: `Hour` `{eventId, employeeId}`, `{employeeId, startTime}`, `{date}`; `Event` `{status, date}`, `{date}`; `Bill`, `EmployeeService`, `CustomerQuote` by `eventId`; unique `EventDetail.eventId`, `EventBilling.event._id`, `EventEmployee {eventId, employeeId}`, `PaymentReceipt {eventId, employeeId}`; `Employee.cc` (non-unique: the data already holds duplicate cédulas). Every schema has `timestamps: true`. Run `npm run find-duplicates` before making any other index unique.

## Other gotchas

- **`cc` type mismatch.** `Employee.cc` is a `Number`; `Hour.cc` and `EmployeeService.cc` are `String`. `getEmployeeEventsByCc` coerces with `Number(cc)` before matching employees.
- **Reads are `.lean()`** unless the caller needs a Mongoose document (saves, `toObject()`). List endpoints and lookups return plain objects; `getAllCustomerQuotes` also drops the embedded `detail` snapshot (`.select('-detail')`) because the list never shows it.
- **Language.** Domain vocabulary, inline comments, and all client-facing messages are Spanish; identifiers are English (with Spanish abbreviations like `hrsExtDomNoc`). Follow the surrounding file.
