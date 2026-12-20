import "server-only";
import { cache } from "react";
import { adminOverview } from "@/domain/admin";

/** The menu's counts and the page share one read per request. */
export const loadAdmin = cache(adminOverview);
