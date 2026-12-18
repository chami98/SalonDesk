"use server";

import { db } from "@/db";
import { createBranch, setBranchActive, setBranchHours, updateBranch, updateSalon } from "@/domain/branches";
import { applyTemplate, createCategory, moveService, saveService, setServiceHidden, setStaffService } from "@/domain/catalog";
import { addJobTitle, addLeave, inviteStaff, removeJobTitle, removeLeave, saveStaff, setStaffActive, setWorkingDays } from "@/domain/staff";
import { WEEKDAYS } from "@/domain/schedule";
import type { TemplateKey } from "@/config/service-templates";
import { checked, run, text, type State } from "./run";

// Each export is a public endpoint. Arguments bound in the page are still client
// input: domain functions validate them and row-level security scopes them.

export async function saveSalon(_: State, f: FormData) {
  return run("salon.manage", (w) => updateSalon(w, { name: text(f, "name"), phone: text(f, "phone") }));
}

const branchFields = (f: FormData) => ({
  name: text(f, "name"),
  city: text(f, "city"),
  address: text(f, "address"),
  phone: text(f, "phone"),
  mapUrl: text(f, "mapUrl"),
});

export async function addBranch(_: State, f: FormData) {
  return run("salon.manage", (w) => createBranch(w, branchFields(f)));
}
export async function saveBranch(id: string, _: State, f: FormData) {
  return run("branch.manage", (w) => updateBranch(w, id, branchFields(f)));
}
export async function toggleBranch(id: string, active: boolean) {
  return run("salon.manage", (w) => setBranchActive(w, id, active));
}

const week = (f: FormData) =>
  WEEKDAYS.map((weekday) => ({
    weekday,
    enabled: checked(f, `on-${weekday}`),
    open: text(f, `from-${weekday}`),
    close: text(f, `to-${weekday}`),
    branchId: text(f, `branch-${weekday}`),
  }));

export async function saveHours(branchId: string, _: State, f: FormData) {
  return run("branch.manage", (w) => setBranchHours(w, branchId, week(f)));
}

export async function addCategory(_: State, f: FormData) {
  return run("catalog.manage", (w) =>
    createCategory(w, { nameEn: text(f, "nameEn"), nameSi: text(f, "nameSi"), nameTa: text(f, "nameTa") }),
  );
}

export async function saveServiceAction(id: string | null, _: State, f: FormData) {
  return run("catalog.manage", (w) =>
    saveService(w, id, {
      categoryId: text(f, "categoryId"),
      nameEn: text(f, "nameEn"),
      nameSi: text(f, "nameSi"),
      nameTa: text(f, "nameTa"),
      durationMin: text(f, "durationMin"),
      processingMin: text(f, "processingMin") || "0",
      finishMin: text(f, "finishMin") || "0",
      bufferMin: text(f, "bufferMin") || "0",
      price: text(f, "price"),
      priceFrom: checked(f, "priceFrom"),
      deposit: text(f, "deposit") || "0",
    }),
  );
}
export async function hideService(id: string, hidden: boolean) {
  return run("catalog.manage", (w) => setServiceHidden(w, id, hidden));
}
export async function reorderService(id: string, direction: "up" | "down") {
  return run("catalog.manage", (w) => moveService(w, id, direction === "up" ? "up" : "down"));
}
export async function addTemplate(key: TemplateKey) {
  return run("catalog.manage", (w) => applyTemplate(w, key));
}
export async function saveOverride(serviceId: string, staffId: string, _: State, f: FormData) {
  return run("catalog.manage", (w) =>
    setStaffService(w, serviceId, staffId, {
      offered: checked(f, "offered"),
      price: text(f, "price"),
      durationMin: text(f, "durationMin"),
    }),
  );
}

export async function saveStaffAction(id: string | null, _: State, f: FormData) {
  return run("staff.manage", (w) =>
    saveStaff(w, id, {
      name: text(f, "name"),
      contact: text(f, "contact"),
      role: text(f, "role") as "STYLIST",
      jobTitleId: text(f, "jobTitleId"),
      bookable: checked(f, "bookable"),
      branchIds: f.getAll("branchIds").map(String),
    }),
  );
}
export async function invite(id: string) {
  return run("staff.manage", (w) => inviteStaff(w, id, w.salonName));
}
export async function toggleStaff(id: string, active: boolean) {
  return run("staff.manage", (w) => setStaffActive(w, id, active));
}
export async function saveWorkingDays(id: string, _: State, f: FormData) {
  return run("staff.manage", (w) => setWorkingDays(w, id, week(f)));
}
export async function addLeaveAction(staffId: string, _: State, f: FormData) {
  return run("staff.manage", (w) =>
    addLeave(w, staffId, { fromDate: text(f, "fromDate"), toDate: text(f, "toDate"), note: text(f, "note") }),
  );
}
export async function removeLeaveAction(staffId: string, leaveId: string) {
  return run("staff.manage", (w) => removeLeave(w, staffId, leaveId));
}
export async function addTitle(_: State, f: FormData) {
  return run("staff.manage", (w) => addJobTitle(w, text(f, "name")));
}
export async function removeTitle(id: string) {
  return run("staff.manage", (w) => removeJobTitle(w, id));
}

export async function markQrShared() {
  return run("branch.manage", (w) =>
    w.role === "OWNER"
      ? db.forContext(w.ctx, (tx) => tx.tenant.update({ where: { id: w.ctx.tenantId }, data: { qrSharedAt: new Date() } }))
      : Promise.resolve(),
  );
}
