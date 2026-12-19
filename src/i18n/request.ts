import { getRequestConfig } from "next-intl/server";

export default getRequestConfig(async () => ({
  locale: "en",
  timeZone: "Asia/Colombo",
  messages: (await import("../../messages/en.json")).default,
}));
