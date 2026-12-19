/** On a single server the web app also runs the message sender. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.RUN_WORKER === "false") return;
  // Serverless functions do not stay running; /api/cron does this work there.
  if (process.env.VERCEL) return;
  const { startWorker } = await import("../worker/loop");
  startWorker();
}
