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

Sign-in codes are not really sent in development. Read them at
`http://localhost:3100/dev/inbox`.

## Checks

```sh
pnpm typecheck && pnpm lint && pnpm test
pnpm exec playwright install chromium   # once
pnpm test:e2e                           # stop `pnpm dev` first
```
