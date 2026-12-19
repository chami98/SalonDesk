/** On a single server the web app also runs the message sender. */
export async function register() {
  // Vercel knows the site's address; BETTER_AUTH_URL still wins (own domain).
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (!process.env.BETTER_AUTH_URL && vercelHost) process.env.BETTER_AUTH_URL = `https://${vercelHost}`;
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.RUN_WORKER === "false") return;
  // Serverless functions do not stay running; /api/cron does this work there.
  if (process.env.VERCEL) return;
  const { startWorker } = await import("../worker/loop");
  startWorker();
}
