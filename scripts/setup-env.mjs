// Writes .env with fresh random local secrets. Never overwrites an existing file.
import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

if (!existsSync(".env")) {
  const hex = () => randomBytes(24).toString("hex");
  const owner = hex();
  const app = hex();
  writeFileSync(
    ".env",
    [
      `DB_OWNER_PASSWORD=${owner}`,
      `DB_APP_PASSWORD=${app}`,
      `DATABASE_URL=postgresql://salondesk_app:${app}@127.0.0.1:54329/salondesk`,
      `MIGRATION_DATABASE_URL=postgresql://salondesk_owner:${owner}@127.0.0.1:54329/salondesk`,
      `BETTER_AUTH_SECRET=${hex()}`,
      `BETTER_AUTH_URL=http://localhost:3100`,
      `ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`,
      `MESSAGING_PROVIDER=fake`,
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
  console.log("Created .env");
}
