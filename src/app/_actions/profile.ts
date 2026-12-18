"use server";

import { addFormula, addPhoto, removePhoto, saveProfile } from "@/domain/profile";
import { checked, run, text, type State } from "./run";

export async function profileAction(customerId: string, _: State, f: FormData) {
  return run("customers.view", (w) =>
    saveProfile(w, customerId, { preferences: text(f, "preferences"), allergies: text(f, "allergies"), photoConsent: checked(f, "photoConsent"),
      birthday: text(f, "birthMonth") && text(f, "birthDay") ? `${text(f, "birthMonth")}-${text(f, "birthDay")}` : "" }),
  );
}
export async function formulaAction(customerId: string, _: State, f: FormData) {
  return run("customers.view", (w) => addFormula(w, customerId, text(f, "formula")));
}
export async function photoAction(customerId: string, form: FormData) {
  return run("customers.view", async (w) => {
    const file = form.get("file");
    const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
    await addPhoto(w, customerId, text(form, "kind") as "before", bytes);
  });
}
export async function removePhotoAction(id: string) {
  return run("customers.view", (w) => removePhoto(w, id));
}
