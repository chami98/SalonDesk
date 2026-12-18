import type { Role } from "@/generated/prisma/enums";

const matrix = {
  "today.view": ["OWNER", "MANAGER", "RECEPTIONIST", "STYLIST"],
  "calendar.view": ["OWNER", "MANAGER", "RECEPTIONIST", "STYLIST"],
  "bill.create": ["OWNER", "MANAGER", "RECEPTIONIST"],
  "customers.view": ["OWNER", "MANAGER", "RECEPTIONIST"],
  "salon.manage": ["OWNER"],
  "branch.manage": ["OWNER", "MANAGER"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof matrix;

export function can(role: Role, permission: Permission): boolean {
  return (matrix[permission] as readonly Role[]).includes(role);
}
