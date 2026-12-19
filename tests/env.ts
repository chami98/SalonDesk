import "dotenv/config";

/** Points the app at the separate test database. Never the development one. */
export function pointAtTestDatabase() {
  for (const name of ["DATABASE_URL", "MIGRATION_DATABASE_URL"] as const) {
    const url = new URL(process.env[name] ?? "");
    url.pathname = "/salondesk_test";
    process.env[name] = url.toString();
  }
  process.env.MESSAGING_PROVIDER = "fake";
  // Tests must never send a real SMS, whatever .env says.
  process.env.SALON_SMS_LIVE = "false";
  // Nor touch a hosted bucket.
  process.env.SUPABASE_URL = "";
  process.env.GOOGLE_CLIENT_ID = "";
}

pointAtTestDatabase();
