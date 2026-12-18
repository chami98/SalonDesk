import type { Role } from "@/generated/prisma/enums";
import { DomainError } from "./errors";

const matrix = {
  "today.view": ["OWNER", "MANAGER", "RECEPTIONIST", "STYLIST"],
  "calendar.view": ["OWNER", "MANAGER", "RECEPTIONIST", "STYLIST"],
  "booking.manage": ["OWNER", "MANAGER", "RECEPTIONIST"],
  "booking.status": ["OWNER", "MANAGER", "RECEPTIONIST", "STYLIST"],
  "bill.create": ["OWNER", "MANAGER", "RECEPTIONIST"],
  "bill.void": ["OWNER", "MANAGER"],
  "customers.view": ["OWNER", "MANAGER", "RECEPTIONIST"],
  "salon.manage": ["OWNER"],
  "branch.manage": ["OWNER", "MANAGER"],
  "catalog.manage": ["OWNER", "MANAGER"],
  "staff.manage": ["OWNER", "MANAGER"],
  "reports.view": ["OWNER", "MANAGER"],
  "audit.view": ["OWNER"],
  "customers.erase": ["OWNER"],
  "money.manage": ["OWNER"],
  "expenses.add": ["OWNER", "MANAGER"],
  "queue.manage": ["OWNER", "MANAGER", "RECEPTIONIST"],
  "feedback.view": ["OWNER", "MANAGER"],
  "events.manage": ["OWNER", "MANAGER", "RECEPTIONIST"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof matrix;

export function can(role: Role, permission: Permission): boolean {
  return (matrix[permission] as readonly Role[]).includes(role);
}

export type Actor = { ctx: import("@/db").TenantContext; role: Role };

export function authorize(actor: { role: Role }, permission: Permission): void {
  if (!can(actor.role, permission)) throw new DomainError("forbidden");
}
