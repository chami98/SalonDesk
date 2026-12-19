// Builds the Vercel settings and puts them on the clipboard (macOS).
// Secrets are typed at hidden prompts and are never printed or written to disk.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

let hidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });

function ask(question, { secret = false, fallback = "" } = {}) {
  return new Promise((resolve) => {
    rl.question(`${question}${fallback ? ` [${fallback}]` : ""}: `, (answer) => {
      if (secret) process.stdout.write("\n");
      hidden = false;
      resolve(answer.trim() || fallback);
    });
    hidden = secret;
  });
}

const copy = (text) => execFileSync("pbcopy", { input: text });
const stop = (why) => {
  console.error(why);
  process.exit(1);
};

// The address holds no secret, so it may be given on the command line.
const pooler = process.argv[2] ?? await ask("Transaction pooler address (port 6543, leave [YOUR-PASSWORD] in it)");
const address = URL.canParse(pooler) ? new URL(pooler) : stop("That is not an address.");
const ref = address.username.split(".")[1];
if (!ref || address.port !== "6543") stop("Use the Transaction pooler address: port 6543, user postgres.<project ref>.");

const certificate = await ask("Path to the downloaded database certificate", { fallback: `${homedir()}/Downloads/prod-ca-2021.crt` });
if (!existsSync(certificate)) stop(`No file at ${certificate}. Download it from Database > Settings > SSL configuration.`);

const password = await ask("Password of the salondesk_app role", { secret: true });
const serviceKey = await ask("Supabase secret (service role) key", { secret: true });
const smsKey = await ask("Text.lk API key (empty to add later)", { secret: true });
const sender = await ask("Text.lk approved sender ID (empty to add later)");
if (!password || !serviceKey) stop("The role password and the Supabase key are both needed.");

address.username = `salondesk_app.${ref}`;
address.password = encodeURIComponent(password);
const cronSecret = randomBytes(32).toString("hex");

const settings = [
    `DATABASE_URL=${address}`,
    `DATABASE_CA_CERT="${readFileSync(certificate, "utf8").trim()}"`,
    "DATABASE_POOL_MAX=3",
    `BETTER_AUTH_SECRET=${randomBytes(32).toString("hex")}`,
    `ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`,
    `CRON_SECRET=${cronSecret}`,
    `SUPABASE_URL=https://${ref}.supabase.co`,
    `SUPABASE_SERVICE_ROLE_KEY=${serviceKey}`,
    "SUPABASE_BUCKET=uploads",
    "MESSAGING_PROVIDER=textlk",
    ...(smsKey ? [`PLATFORM_SMS_API_KEY=${smsKey}`] : []),
    ...(sender ? [`PLATFORM_SMS_SENDER_ID=${sender}`] : []),
    "",
  ].join("\n");
copy(settings);
console.log("\nCopied. In Vercel, open Environment Variables, click the first Key box and paste.");
console.log("Keep ENCRYPTION_KEY in your password manager: saved SMS keys cannot be read without it.");

// Never guess the address: the schedule sends the secret to it.
let site;
while (!site) {
  const given = await ask("\nAfter the deploy, paste the site address Vercel shows (Enter copies the settings again)");
  if (!given) {
    copy(settings);
    console.log("Settings copied again.");
  } else if (URL.canParse(given) && new URL(given).protocol === "https:") {
    site = new URL(given);
  } else {
    console.log("The address must start with https://");
  }
}
const schedule = readFileSync(new URL("./supabase/3-schedule.sql", import.meta.url), "utf8");
copy(schedule.replace("https://YOUR-APP.vercel.app", site.origin).replace("YOUR_CRON_SECRET", cronSecret));
console.log("Copied. Paste it into the Supabase SQL editor and click Run.");
rl.close();
