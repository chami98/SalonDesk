# SalonDesk (placeholder name)

Multi-tenant SaaS for salons, barbershops and bridal studios in Sri Lanka.
See [PLAN.md](PLAN.md) for the architecture and phases.

## Run it locally

Needs Node 26, pnpm and Docker.

```sh
pnpm install
pnpm dev:setup # creates .env, starts Postgres, migrates, seeds
pnpm dev       # http://localhost:3100
```

Sign in as `owner@example.com` (or `0770000002` manager, `0770000003`
receptionist, `0770000004` stylist). Codes and SMS are not really sent in
development: read them at `http://localhost:3100/dev/inbox`.

To test real SMS, set `SALON_SMS_LIVE=true` in `.env`, restart, and connect a
Text.lk or Notify.lk account under More → SMS settings. Only SMS from that account
really sends; sign-in codes and email stay in the test inbox.

## Checks

```sh
pnpm typecheck && pnpm lint && pnpm test
pnpm exec playwright install chromium   # once
pnpm test:e2e                           # stop `pnpm dev` first
```

## Deploying

```sh
pnpm install && pnpm db:migrate && pnpm build && pnpm start
```

- Run behind a reverse proxy with HTTPS. Rate limits trust `x-forwarded-for`,
  so the proxy must set it.
- The web process also sends queued SMS and reminders. To run that separately,
  set `RUN_WORKER=false` and start `pnpm worker`.
- PDF export needs Chromium: `pnpm exec playwright install --with-deps chromium`,
  or point `CHROMIUM_PATH` at one.
- Uploads are stored on local disk (`UPLOAD_DIR`). Back it up with the database.
- Keep `ENCRYPTION_KEY` safe: salons' SMS keys cannot be read without it.

Settings are in [.env.example](.env.example).

### Vercel with Supabase

1. Supabase: create a project. In the SQL editor run
   `scripts/supabase/1-before-migrations.sql` with a strong password.
2. From your machine run
   `MIGRATION_DATABASE_URL='<session pooler URL, user postgres>' pnpm exec prisma migrate deploy`.
3. Run `scripts/supabase/2-after-migrations.sql` (again after every later
   migration), and turn the Data API off.
4. Storage: create a **private** bucket named `uploads`.
5. Vercel: import the repository and set the values below
   (`node scripts/vercel-env.mjs` builds them on your clipboard)
   - `DATABASE_URL`: the transaction pooler URL (port 6543), user
     `salondesk_app.<project ref>`, and `DATABASE_CA_CERT`: the project's certificate
   - `DATABASE_POOL_MAX=3`
   - `BETTER_AUTH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - `BETTER_AUTH_URL` only for your own domain; otherwise Vercel's address is used
   - `MESSAGING_PROVIDER=textlk` and `PLATFORM_SMS_API_KEY`, `PLATFORM_SMS_SENDER_ID`
     (an approved sender ID; needed for sign-in codes)
   - never `ALLOW_FAKE_PROVIDERS`: it would publish sign-in codes at `/dev/inbox`
6. After the first deploy, run `scripts/supabase/3-schedule.sql`.

For "Continue with Google", create an OAuth web client in Google Cloud with the
redirect URI `<site address>/api/auth/callback/google`, then set
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and redeploy.

On Vercel there is no email sign-in yet (phone only) and no PDF export (CSV
works). Uploads are limited to about 1 MB by the form handler.

## Not ready for real customers yet

- No email provider: email sign-in codes only reach the test inbox.
- Text.lk and Notify.lk are built from their documentation and have not been
  run against live accounts.
- PayHere (deposits and plan payments) is built from its documentation and has
  not been run against a sandbox or live merchant.
- Thermal printing has not been tried on a real printer.
- Sinhala and Tamil wording needs review by native speakers.
- Plan prices are placeholders; change them at `/admin`.
- WhatsApp messages are built from Meta's documentation and have not been sent
  through a live business account. Each message type needs an approved template.
- The 2027 holiday list comes from unofficial sources. Check it against the
  gazette.
- EPF and ETF rates, event terms and the privacy wording need review by an
  accountant and a lawyer.
- Accessibility is checked automatically only; no screen reader testing yet.
- Touch drag on the calendar has not been tried on a real phone.
