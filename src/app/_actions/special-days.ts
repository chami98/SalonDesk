"use server";

import { toMinutes } from "@/lib/time";
import { addClosure, addHoliday, addNekath, importHolidays, removeSpecialDay, setHolidayClosed } from "@/domain/special-days";
import { checked, run, text, type State } from "./run";

export async function importAction() {
  return run("salon.manage", importHolidays);
}
export async function holidayAction(_: State, f: FormData) {
  return run("salon.manage", (w) => addHoliday(w, { date: text(f, "date"), name: text(f, "name"), closed: checked(f, "closed") }));
}
export async function closedAction(id: string, closed: boolean) {
  return run("salon.manage", (w) => setHolidayClosed(w, id, closed));
}
export async function closureAction(_: State, f: FormData) {
  return run("branch.manage", (w) =>
    addClosure(w, { branchId: text(f, "branchId") || null, from: text(f, "from"), to: text(f, "to"), reason: text(f, "reason") }),
  );
}
export async function nekathAction(_: State, f: FormData) {
  return run("salon.manage", (w) => addNekath(w, { date: text(f, "date"), minutes: toMinutes(text(f, "time")) ?? -1, label: text(f, "label") }));
}
export async function removeDayAction(kind: "holiday" | "closure" | "nekath", id: string) {
  return run("branch.manage", (w) => removeSpecialDay(w, kind, id));
}
