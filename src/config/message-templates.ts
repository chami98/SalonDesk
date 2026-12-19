export const TEMPLATE_KINDS = ["booking_confirmation", "booking_reminder", "receipt", "deposit_received", "feedback_request", "rebooking", "birthday", "daily_summary"] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];

export const PLACEHOLDERS: Record<TemplateKind, string[]> = {
  booking_confirmation: ["salon", "date", "time", "link"],
  booking_reminder: ["salon", "name", "date", "time"],
  receipt: ["salon", "bill", "total", "balance"],
  deposit_received: ["salon", "total", "date", "time"],
  feedback_request: ["salon", "link"],
  rebooking: ["salon", "name", "link"],
  birthday: ["salon", "name"],
  daily_summary: ["salon", "bills", "total", "tomorrow"],
};

export const DEFAULT_TEMPLATES: Record<TemplateKind, string> = {
  booking_confirmation: "{salon}: booked {date} {time}. Change or cancel: {link}",
  booking_reminder: "{salon}: reminder, your appointment is on {date} at {time}. See you!",
  receipt: "{salon}: bill {bill}, total {total}. Balance {balance}. Thank you.",
  deposit_received: "{salon}: deposit {total} received. You are confirmed for {date} {time}.",
  feedback_request: "{salon}: how was your visit? {link}",
  rebooking: "{salon}: {name}, time for your next visit? Book: {link}",
  birthday: "{salon}: happy birthday {name}! We hope to see you soon.",
  daily_summary: "{salon} today: {bills} bills, {total} received. {tomorrow} bookings tomorrow.",
};
