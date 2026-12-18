import { randomUUID } from "node:crypto";
import { identityDb } from "@/db";
import { findWorkspace } from "@/domain/membership";
import { createSalon } from "@/domain/salon";

export async function newUser() {
  return identityDb.user.create({ data: { email: `${randomUUID()}@test.invalid`, name: "Test" } });
}

export async function newSalon(name: string) {
  const user = await newUser();
  await createSalon(user.id, { yourName: "Owner", salonName: name, branchName: "Main" });
  const workspace = await findWorkspace(user.id);
  if (!workspace) throw new Error("no workspace");
  return { user, ...workspace };
}
