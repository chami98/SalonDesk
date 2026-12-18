# SalonDesk: build plan

"SalonDesk" is a placeholder name. It lives in one file (`src/config/brand.ts`) so it can be changed in one edit.
Status: approved. Phases 1 and 2 are built, and checkpoints 3a and 3b.

## 1. Architecture

One Next.js app and one worker process, sharing one PostgreSQL database.

```
Browser (PWA)
  ├─ Server-rendered: public salon page, online booking, settings, reports
  └─ Client-rendered from IndexedDB: Today, Calendar, Bill, Customers
        │  outbox (idempotent operations)     ▲ delta pull
        ▼                                     │
Next.js  ── route handlers / server actions ── domain services ── Prisma ── PostgreSQL
                                                                              ▲
Worker (database outbox): reminders, campaigns, SMS delivery, renewals ───────────────┘
```

| Concern | Choice | Reason |
|---|---|---|
| Framework | Next.js App Router, TypeScript strict, Tailwind, shadcn/ui | As briefed. Latest stable versions, pinned at scaffold time |
| Database | PostgreSQL + Prisma, in Docker for development | As briefed |
| Jobs | Message table in Postgres, polled by a small loop | No Redis or queue library; rows are claimed so nothing is sent twice |
| Auth | Better Auth for email and phone OTP; our own TOTP step | Better Auth asks for TOTP only after password-style sign-ins, so the second step is ours |
| PWA | Serwist service worker, Dexie for IndexedDB | |
| Calendar | Own grid with dnd-kit | FullCalendar's per-stylist columns need a paid licence |
| PDF, posters, share images | Headless Chromium for PDF, `next/og` for share images | Sinhala and Tamil shaping is reliable in a browser engine. Share images must be checked for this; fall back to Chromium |
| Files | Storage interface: local disk in development, S3-compatible in production | |
| Providers | `SmsProvider`, `WhatsAppProvider`, `PaymentProvider`, each with a fake | Fakes write to a dev inbox page where you can read OTPs and messages |

### 1.1 Tenant and branch isolation (three layers)
1. **Postgres row-level security** on every tenant table. The app connects as a role that does not own the tables and cannot bypass RLS. Each unit of work is a transaction that sets `app.tenant_id` and `app.branch_ids`.
2. **A scoped data client** (`db.forContext(ctx)`) is the only way application code reaches Prisma. A lint rule blocks importing the raw client elsewhere.
3. **Composite foreign keys** (`tenant_id, id`), so a row cannot point at another tenant's row.

Public pages, online booking, the worker and platform admin each use a narrow, named access path. A test walks the schema and fails if a tenant table has no RLS policy.

### 1.2 No double booking
A service can be: active → processing (stylist is free, e.g. colour setting) → active → buffer. So the constraint is not on the whole appointment. Each booking produces **busy segments** for the time the stylist is really occupied, and Postgres enforces:

```sql
EXCLUDE USING gist (staff_id WITH =, during WITH &&) WHERE (active)
```

Cancelled and no-show bookings release their segments. Two people booking the same slot at once: one succeeds, the other is offered new times.

### 1.3 Offline billing and calendar
- Today, Calendar, Bill and Customers are client screens that read from IndexedDB, so they open after a power cut with no network.
- The device holds services, prices, staff, customers (name and phone) and bookings from yesterday to 14 days ahead. Sign-out wipes it.
- Every write gets a client-generated UUIDv7 and goes into an outbox. The server records the operation id, so a retry never creates a second bill.
- **A bill taken offline is never rejected.** It keeps the prices shown at the time. Bill numbers come from a per-device series (e.g. `KDY-A-000123`), so devices never collide.
- A booking made offline that clashes at sync time is not saved over the other one. It goes to a "Needs attention" list with a choose-new-time action.
- A sync badge is always visible: saved, waiting (n), or failed (n).
- A device that was signed in can keep billing for a set period (default 7 days) behind a local PIN. Server permissions are checked again at sync.
- Online-only: online booking, reports, settings, void and refund, sending messages (queued and labelled as waiting).

### 1.4 Printing
Cheap thermal printers usually cannot print Sinhala or Tamil text, so receipts are drawn to an image and sent as ESC/POS raster. Routes, in order: Web Bluetooth (BLE), WebUSB, then the system print dialog with 58mm and 80mm layouts. Many low-cost printers use classic Bluetooth, which Web Bluetooth cannot reach. **This needs testing on your real printer.**

### 1.5 Security and privacy
- Permissions are checked in domain services, not only hidden in the UI.
- SMS API keys are encrypted with AES-256-GCM. The master key comes from the environment.
- OTPs are hashed, expire quickly and are limited per phone, per IP and per salon. Counters are kept in Postgres.
- The audit log is append-only (the app role cannot update or delete it).
- PDPA: consent records with time and source, customer export, and deletion that anonymises the person but keeps financial records. This needs a legal review before launch; I can build the controls but cannot certify compliance.

## 2. Data model

Every tenant table has `tenant_id`, `id`, timestamps. Money is `BIGINT` cents. Instants are `timestamptz` (UTC); a bill also stores its Colombo `business_date`.

| Area | Tables |
|---|---|
| Tenancy and access | `Tenant`, `Branch`, `BranchHours`, `User`, `Session`, `Membership` (role), `MembershipBranch`, `Invite`, `Device` |
| Staff | `StaffProfile`, `JobTitle`, `StaffBranch`, `WorkingDay`, `Leave` |
| Catalogue | `ServiceCategory`, `Service` (name si/ta/en, durations, processing, buffer, price, from-price, hidden, order), `StaffService` (price and duration overrides), `Product` |
| Customers | `Customer` (E.164 phone, unique per tenant), `Consent`, `CreditEntry` |
| Bookings | `Booking` (status, source), `BookingItem`, `BusySegment`, `BookingEvent`, `ManageToken` (reschedule/cancel link) |
| Billing | `Bill`, `BillLine` (staff per line, snapshot of name and price), `Payment`, `Refund`, `CashSession`, `TaxRate`, `Printer`, `BillSeries` |
| Public page | `SalonPage` (theme, accent, sections, socials), `MediaAsset` |
| Messaging | `SmsConnection` (encrypted key), `MessageTemplate`, `Message` (delivery log), `Campaign`, `CampaignRecipient`, `OptOut` |
| Subscriptions | `Plan`, `PlanFeature`, `Subscription`, `Invoice`, `BankSlip` |
| System | `Setting`, `AuditLog`, `IdempotencyKey`, `RateLimit` |

Phases 2 and 3 add their tables through migrations. `Booking` is built from the start to hold several items, staff and people, so bridal groups do not force a rewrite.

## 3. Screens (Phase 1)

| Area | Screens |
|---|---|
| Public | Landing and sign-up, sign-in, OTP, 2FA; `/{salon}` page; `/{salon}/book` (language, services, stylist, time, details and OTP, confirmation); `/b/{token}` manage booking; message opt-out |
| Onboarding | Wizard: salon, branch, hours, services (templates), staff, QR; progress checklist |
| Daily work | Today (dashboard); Calendar day and week; booking panel; new walk-in; New bill; bill detail (void, refund, print, send); unpaid bills; cash-up; Customers list, search, quick add; Needs attention |
| Setup (More) | Services and categories; Staff, invites, job titles, leave; My schedule; Branches; Public page editor with preview; QR and poster; SMS connection, templates, log; Tax and printers; Language, theme, security; Data and privacy; Audit log |
| Growth and money | Reports (sales, bookings, staff, busy times, customers); Marketing; Subscription |
| Platform admin | Salons, plans, bank slip approvals |

Mobile has a bottom bar (Today, Calendar, Bill, Customers, More); desktop has a sidebar. Designed at 360px first. Each screen has empty, loading, error and offline states.

**4-tap walk-in bill:** New bill → tap service → Cash → Done. Customer and stylist are optional or preselected.

## 4. Phases

Phase 1 is too large to check in one go, so I propose eight checkpoints. **I stop after each one** with passing tests, seed data and a click list.

| # | Delivers | Key proof |
|---|---|---|
| 1a Foundation | git, scaffold, Docker Postgres, schema, RLS, auth, roles, i18n, themes, app shell | Cross-tenant and cross-branch access tests |
| 1b Setup | Onboarding, branches, services, staff, templates, QR | New salon set up on a 360px screen |
| 1c Bookings | Calendar, drag, statuses, walk-ins, availability engine | Concurrent booking test; slot unit tests |
| 1d Public | Salon page, themes, online booking with OTP, manage link, poster | End-to-end booking in three languages |
| 1e Billing and offline | POS, payments, credit, void/refund, cash-up, printing, PWA, sync | Playwright: bill offline, reload, reconnect, exactly one bill |
| 1f Messaging | SMS providers, templates, segment counter, reminders, marketing, opt-out | Cost estimate and Unicode segment tests |
| 1g Reports | All reports, CSV and PDF, dashboard figures, audit log viewer | Figures reconcile with seeded bills |
| 1h Launch readiness | Subscriptions, plan gating, bank slips, admin, data export/delete, accessibility and slow-network pass | WCAG checks; performance on throttled 3G |

**Phase 2 (Sri Lanka):** 2a calendar, holidays and closures · 2b deposits and PayHere/LankaQR/bank slip · 2c bridal and events · 2d WhatsApp Business API with SMS fallback · 2e commission, salary sheet, expenses, profit and loss · 2f inventory.

**Phase 3 (growth):** 3a customer profiles and photos · 3b loyalty, packages, memberships, vouchers, referrals · 3c waiting list, queue, TV display · 3d ratings, reminders, owner summary · 3e full platform admin.

## 5. Testing
- **Vitest:** money, tax, discounts, split payments, slot calculation, phone parsing, SMS segments.
- **Integration (real Postgres):** RLS, the no-overlap constraint, idempotent sync.
- **Playwright:** sign-up to first booking, online booking, offline billing, at 360px and desktop.

## 6. Risks and limits
- **Printers** (1.4): send me the model you expect salons to use.
- **SMS sender ID:** a new salon will not have its own approved ID on day one (see question 1).
- **Real providers:** I build Text.lk, Notify.lk and PayHere against their documentation and test with fakes. Live checks need your accounts.
- **Sinhala and Tamil text:** my translations are drafts. A native speaker should review them before launch.
- **Legal and statutory values** (tax, EPF/ETF, holidays) are editable settings. Confirm the seeded values with an accountant.
- **Offline data** sits on the salon's device, so a lost phone exposes customer names and numbers unless it is locked.

## 7. Questions for you (each has a default if you just say "approved")

1. **Who pays for OTPs before a salon connects its own SMS?** Default: the platform's own SMS account, with a monthly cap per salon.
2. **Are the eight Phase 1 checkpoints right?** Default: yes, stop after each.
3. **WhatsApp in Phase 1:** the Business API is listed under Phase 2. Default: Phase 1 opens WhatsApp with a pre-filled message that staff send themselves.
4. **Admin in Phase 1:** bank slip approval needs an admin screen, though the admin panel is Phase 3. Default: a minimal one in 1h.
5. **Hosting:** default is Docker on a single server, decided properly before launch.
6. **Printer model and name:** optional for now.
