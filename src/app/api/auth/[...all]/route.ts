import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/domain/auth";

export const { GET, POST } = toNextJsHandler(auth);
