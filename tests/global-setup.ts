import { execSync } from "node:child_process";
import "./env";

export default function setup() {
  execSync("pnpm exec prisma migrate deploy", { stdio: "pipe", env: process.env });
}
