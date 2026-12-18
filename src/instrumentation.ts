/** On a single server the web app also runs the message sender. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.RUN_WORKER === "false") return;
  const { startWorker } = await import("../worker/loop");
  startWorker();
}
