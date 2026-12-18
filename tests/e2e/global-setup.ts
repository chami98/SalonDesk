import { Client } from "pg";
import setup from "../global-setup";

export default async function globalSetup() {
  setup();
  // Every run signs in from the same address, so earlier runs' rate limits are cleared.
  const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await client.connect();
  await client.query('DELETE FROM "RateLimit"; DELETE FROM "Throttle"');
  await client.end();
}
