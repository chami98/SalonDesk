import { managedBooking, toIcs } from "@/domain/public";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = await managedBooking(token);
  if (!b) return new Response("Not found", { status: 404 });
  const ics = toIcs(
    { startsAt: b.startsAt, endsAt: b.endsAt, title: `${b.salon.name}: ${b.items.map((i) => i.name).join(", ")}`, location: b.branch.address ?? b.branch.name },
    `${new Date(b.startsAt).getTime()}-${b.branch.id}@salondesk`,
  );
  return new Response(ics, {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="booking.ics"', "cache-control": "no-store" },
  });
}
