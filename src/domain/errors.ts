export type ErrorCode = "forbidden" | "notFound" | "invalid" | "duplicate" | "tooMany" | "clash" | "plan" | "smsUnavailable";

export class DomainError extends Error {
  constructor(public code: ErrorCode) {
    super(code);
  }
}

export function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && "code" in e && e.code === "P2002";
}
