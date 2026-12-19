"use client";

import { DayNotes } from "./day-notes";
import { CalendarPlus, ChevronLeft, ChevronRight, GripVertical, UserPlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { can } from "@/domain/permissions";
import { addDays, atMinutes, colomboDate, fromMinutes, minutesInto, timeLabel, weekdayOf } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useStore } from "@/offline/store";
import type { SnapBooking, Snapshot } from "@/offline/types";
import { Button } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { Segmented } from "@/ui/segmented";
import { statusStyle, StatusPill } from "@/ui/status";
import { Toast } from "@/ui/toast";
import { BookingDetail } from "./booking-detail";
import { customerLabel, WithData } from "./common";
import { NewBooking } from "./new-booking";

const PX = 1.6; // per minute, so half an hour is a 48px target
const STEP = 15;

export function CalendarScreen() {
  return <WithData>{(data) => <Calendar data={data} />}</WithData>;
}

const gone = (b: SnapBooking) => b.status === "CANCELLED" || b.status === "NO_SHOW";

/** Days outside the stored window are fetched on demand (needs a connection). */
function useBookings(data: Snapshot, from: string, to: string) {
  const [remote, setRemote] = useState<{ key: string; bookings: SnapBooking[] | null }>({ key: "", bookings: null });
  const local = from >= data.range.from && to <= data.range.to;
  const key = `${from}:${to}:${data.generatedAt}`;
  useEffect(() => {
    if (local) return;
    let stale = false;
    fetch(`/api/snapshot?from=${from}&to=${to}`)
      .then(async (r) => (r.ok ? ((await r.json()) as Snapshot).bookings : null))
      .catch(() => null)
      .then((bookings) => !stale && setRemote({ key, bookings }));
    return () => {
      stale = true;
    };
  }, [local, from, to, key]);
  if (local) return { bookings: data.bookings, unavailable: false };
  return { bookings: remote.key === key ? (remote.bookings ?? []) : [], unavailable: remote.key === key && !remote.bookings };
}

function Calendar({ data }: { data: Snapshot }) {
  const t = useTranslations();
  const locale = useLocale();
  const { branchId, dispatch, discard } = useStore();
  const today = colomboDate();
  const [date, setDate] = useState(today);
  const [view, setView] = useState<"day" | "week">("day");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ walkIn: boolean; minutes?: number; staffId?: string } | null>(null);
  const [notice, showNotice] = useState<{ id: number; text: string; undo?: () => void } | null>(null);
  // A new id restarts the toast, even when the words repeat.
  const setNotice = (n: { text: string; undo?: () => void } | null) => showNotice((old) => n && { ...n, id: (old?.id ?? 0) + 1 });
  const manages = can(data.me.role, "booking.manage");

  const weekStart = addDays(date, -((weekdayOf(date) + 6) % 7));
  const from = view === "day" ? date : weekStart;
  const to = view === "day" ? date : addDays(weekStart, 6);
  const { bookings: all, unavailable } = useBookings(data, from, to);
  const bookings = all.filter((b) => b.branchId === branchId);
  const open = bookings.find((b) => b.id === openId);

  const dayName = (d: string, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone: "Asia/Colombo", ...opts }).format(atMinutes(d, 720));

  async function move(booking: SnapBooking, startsAt: string, fromStaffId: string, staffId: string) {
    const before = { startsAt: booking.startsAt, staffId: fromStaffId };
    const result = await dispatch({ type: "booking.move", payload: { id: booking.id, startsAt, fromStaffId, staffId } });
    if (result && !result.ok) {
      discard(result.opId);
      return setNotice({ text: t(`errors.${result.error ?? "invalid"}`) });
    }
    setNotice({
      text: t("booking.moved", { time: timeLabel(startsAt) }),
      undo: () => {
        setNotice(null);
        void dispatch({ type: "booking.move", payload: { id: booking.id, startsAt: before.startsAt, fromStaffId: staffId, staffId: fromStaffId } });
      },
    });
  }

  return (
    <div data-wide className="flex flex-col gap-3 pb-16 md:pb-0">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="sr-only text-3xl font-semibold md:not-sr-only md:grow">{t("nav.calendar")}</h1>
        <div className="grow md:w-44 md:grow-0">
          <Segmented label={t("nav.calendar")} value={view} onChange={(v) => setView(v as "day" | "week")}
            options={(["day", "week"] as const).map((v) => ({ value: v, label: t(`booking.${v}`) }))} />
        </div>
      </div>
      <DayNotes data={data} date={date} branchId={branchId} />
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label={t("booking.previous")} onClick={() => setDate(addDays(date, view === "day" ? -1 : -7))}>
          <ChevronLeft aria-hidden />
        </Button>
        <input type="date" aria-label={t("booking.date")} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-12 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2" />
        <Button variant="outline" onClick={() => setDate(today)}>{t("nav.today")}</Button>
        <Button variant="ghost" size="icon" aria-label={t("booking.next")} onClick={() => setDate(addDays(date, view === "day" ? 1 : 7))}>
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label={t("booking.day")}>
        {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === date}
            onClick={() => setDate(d)}
            className={cn("flex min-h-12 min-w-0 flex-col items-center justify-center rounded-md border text-xs", d === date ? "bg-primary text-primary-foreground" : d === today ? "border-primary" : "")}
          >
            <span className="max-w-full truncate">{dayName(d, { weekday: "narrow" })}</span>
            <span className="text-sm font-semibold">{Number(d.slice(8))}</span>
          </button>
        ))}
      </div>
      {manages && (
        // Phones: floating over the grid, within reach of a thumb. Wider screens: in the page.
        <div className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--nav-h)+0.75rem)] z-10 flex flex-wrap justify-end gap-2 md:static md:grid md:grid-cols-2 [&>*]:pointer-events-auto [&>*]:shadow-overlay md:[&>*]:shadow-none">
          <Button variant="outline" onClick={() => setAdding({ walkIn: false })} className="md:order-2"><CalendarPlus aria-hidden />{t("booking.new")}</Button>
          <Button onClick={() => setAdding({ walkIn: true })} className="md:order-1"><UserPlus aria-hidden />{t("booking.walkIn")}</Button>
        </div>
      )}
      {unavailable && <p role="status" className="text-destructive">{t("booking.needsConnection")}</p>}
      {notice && (
        <Toast key={notice.id} ms={8000} tone={notice.undo ? "success" : "info"}
          action={notice.undo && <Button variant="outline" onClick={notice.undo}>{t("common.undo")}</Button>}>
          {notice.text}
        </Toast>
      )}

      {view === "day" ? (
        <DayGrid data={data} date={date} bookings={bookings} branchId={branchId} draggable={manages} onOpen={setOpenId} onMove={move}
          onSlot={manages ? (staffId, minutes) => setAdding({ walkIn: false, staffId, minutes }) : undefined} />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 md:items-start xl:grid-cols-3">
          {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => {
            const list = bookings.filter((b) => colomboDate(new Date(b.startsAt)) === d && !gone(b));
            return (
              <li key={d} className={cn(cardClass, "p-2", d === today && "border-primary")}>
                <h2 className="px-1 font-semibold">{dayName(d, { weekday: "long", day: "numeric", month: "short" })} · {list.length}</h2>
                {list.map((b) => (
                  <button key={b.id} type="button" onClick={() => setOpenId(b.id)} className="flex min-h-12 w-full items-center gap-2 px-1 text-left">
                    <span className="w-12 shrink-0 font-medium">{timeLabel(b.startsAt)}</span>
                    <span className="min-w-0 flex-1 truncate">{customerLabel(data, b, t("booking.walkInCustomer"))} · {b.items.map((x) => x.name).join(", ")}</span>
                    <StatusPill status={b.status} />
                  </button>
                ))}
              </li>
            );
          })}
        </ul>
      )}

      {open && <BookingDetail data={data} booking={open} onClose={() => setOpenId(null)} />}
      {adding && <NewBooking data={data} date={date} {...adding} onClose={() => setAdding(null)} />}
    </div>
  );
}

type GridProps = {
  data: Snapshot; date: string; bookings: SnapBooking[]; branchId: string; draggable: boolean;
  onOpen: (id: string) => void;
  onMove: (b: SnapBooking, startsAt: string, fromStaffId: string, staffId: string) => void;
  onSlot?: (staffId: string, minutes: number) => void;
};
type Drag = { id: string; staffId: string; x: number; y: number; dx: number; dy: number; moved: boolean };

function DayGrid({ data, date, bookings, branchId, draggable, onOpen, onMove, onSlot }: GridProps) {
  const t = useTranslations();
  const [drag, setDrag] = useState<Drag | null>(null);
  const columns = useRef<HTMLDivElement>(null);
  const dayList = bookings.filter((b) => colomboDate(new Date(b.startsAt)) === date && !gone(b));
  const booked = new Set(dayList.flatMap((b) => b.items.map((i) => i.staffId)));
  const weekday = weekdayOf(date);
  const staff = data.staff.filter((s) => booked.has(s.id) || (s.bookable && s.branchIds.includes(branchId)));
  const hours = data.branches.find((b) => b.id === branchId)?.hours.find((h) => h.weekday === weekday);

  const starts = dayList.map((b) => minutesInto(date, b.startsAt));
  const ends = dayList.map((b) => minutesInto(date, b.endsAt));
  const first = Math.floor(Math.min(hours?.openMin ?? 540, ...starts) / 60) * 60;
  const last = Math.ceil(Math.max(hours?.closeMin ?? 1140, ...ends) / 60) * 60;
  const height = (last - first) * PX;

  // Where the time now falls on this day's grid, if it is today and within hours.
  const nowAt = date === colomboDate() ? minutesInto(date, new Date()) : null;
  const nowShown = nowAt !== null && nowAt >= first && nowAt <= last ? (nowAt - first) * PX : null;
  const scroller = useRef<HTMLDivElement>(null);
  // Open at the current time, half an hour above the line. Only when the day or branch changes, not on each sync.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const minute = date === colomboDate() ? minutesInto(date, new Date()) : first;
    box.scrollTop = Math.max(0, (minute - first - 30) * PX);
  }, [date, branchId, first]);

  if (!staff.length) return <p className="text-center text-muted-foreground">{t("booking.noStaff")}</p>;

  /** Arrow keys walk the empty slots, so booking a time does not need a pointer. */
  function moveFocus(e: React.KeyboardEvent<HTMLButtonElement>) {
    const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!step) return;
    e.preventDefault();
    const [column, row] = e.currentTarget.dataset.slotAt!.split(":").map(Number);
    columns.current?.querySelector<HTMLElement>(`[data-slot-at="${column! + step[0]!}:${row! + step[1]!}"]`)?.focus();
  }

  function end(e: React.PointerEvent, booking: SnapBooking) {
    const d = drag;
    setDrag(null);
    if (!d) return;
    if (!d.moved) return onOpen(booking.id);
    const width = (columns.current?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 1;
    const at = staff.findIndex((s) => s.id === d.staffId);
    const target = staff[Math.min(staff.length - 1, Math.max(0, at + Math.round(d.dx / width)))]!;
    const shift = Math.round(d.dy / PX / STEP) * STEP;
    if (!shift && target.id === d.staffId) return;
    onMove(booking, atMinutes(date, minutesInto(date, booking.startsAt) + shift).toISOString(), d.staffId, target.id);
    e.preventDefault();
  }

  return (
    <div ref={scroller} className="isolate max-h-[max(20rem,calc(100dvh-22rem))] overflow-auto rounded-xl border bg-card shadow-card">
      {!hours && <p className="p-2 text-center text-sm text-muted-foreground">{t("booking.closed")}</p>}
      <div className="flex min-w-fit">
        <div className="sticky left-0 z-20 w-12 shrink-0 bg-card">
          <div className="sticky top-0 z-10 h-12 border-b bg-card" />
          <div className="relative" style={{ height }}>
            {Array.from({ length: (last - first) / 60 }, (_, i) => (
              <span key={i} className="absolute left-1 text-xs text-muted-foreground" style={{ top: i * 60 * PX }}>{fromMinutes(first + i * 60)}</span>
            ))}
          </div>
        </div>
        <div ref={columns} className="flex flex-1">
          {staff.map((s, column) => {
            const shift = s.days.find((d) => d.weekday === weekday && d.branchId === branchId);
            const away = !shift || s.leaves.some((l) => date >= l.fromDate && date <= l.toDate);
            return (
              <div key={s.id} className="min-w-36 flex-1 border-l">
                <div className="sticky top-0 z-[15] flex h-12 items-center justify-center border-b bg-card px-1 text-center text-sm font-medium">
                  <span className="truncate">{s.name}{away && <span className="block text-xs text-muted-foreground">{t("schedule.off")}</span>}</span>
                </div>
                <div className="relative" style={{ height }}>
                  {Array.from({ length: (last - first) / 30 }, (_, i) => {
                    const at = first + i * 30;
                    const inShift = !away && at >= shift.startMin && at < shift.endMin;
                    return (
                      <button
                        key={i}
                        type="button"
                        tabIndex={column === 0 && i === 0 ? 0 : -1}
                        data-slot-at={`${column}:${i}`}
                        onKeyDown={moveFocus}
                        disabled={!onSlot}
                        aria-label={`${s.name} ${fromMinutes(at)}`}
                        onClick={() => onSlot?.(s.id, at)}
                        className={cn("absolute inset-x-0 border-b border-border/60 transition-colors enabled:hover:bg-primary/8 focus-visible:z-10 focus-visible:-outline-offset-2", !inShift && "bg-secondary/60")}
                        style={{ top: i * 30 * PX, height: 30 * PX }}
                      />
                    );
                  })}
                  {nowShown !== null && <div aria-hidden className="pointer-events-none absolute inset-x-0 z-[5] border-t-2 border-primary" style={{ top: nowShown }} />}
                  {dayList.map((b) => {
                    const own = b.items.filter((i) => i.staffId === s.id);
                    if (!own.length) return null;
                    const start = minutesInto(date, own[0]!.startsAt);
                    const tail = own.at(-1)!;
                    const stop = minutesInto(date, tail.startsAt) + tail.durationMin + tail.processingMin + tail.finishMin;
                    const moving = drag?.id === b.id && drag.staffId === s.id;
                    const movable = draggable && !["DONE"].includes(b.status);
                    return (
                      <div
                        key={b.id}
                        role="button"
                        tabIndex={0}
                        data-testid="booking-block"
                        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(b.id))}
                        onPointerDown={(e) => {
                          // Touch drags only from the grip, so swiping still scrolls.
                          const grip = (e.target as HTMLElement).closest("[data-grip]");
                          if (!movable || (e.pointerType !== "mouse" && !grip)) return;
                          e.currentTarget.setPointerCapture(e.pointerId);
                          setDrag({ id: b.id, staffId: s.id, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false });
                        }}
                        onPointerMove={(e) =>
                          setDrag((d) => d && d.id === b.id ? { ...d, dx: e.clientX - d.x, dy: e.clientY - d.y, moved: d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 } : d)
                        }
                        onPointerUp={(e) => end(e, b)}
                        onPointerCancel={() => setDrag(null)}
                        onClick={(e) => {
                          // Mouse and grip taps are handled on pointer up.
                          const grip = (e.target as HTMLElement).closest("[data-grip]");
                          if (!movable || ((e.nativeEvent as PointerEvent).pointerType !== "mouse" && !grip)) onOpen(b.id);
                        }}
                        className={cn(
                          "absolute inset-x-0.5 flex overflow-hidden rounded-md border-l-4 text-left text-xs shadow-card transition-shadow select-none hover:shadow-overlay",
                          statusStyle[b.status].block,
                          b.pending && "border-dashed",
                          moving && drag.moved && "z-20 opacity-90 ring-2 ring-ring",
                        )}
                        style={{
                          top: (start - first) * PX,
                          height: Math.max(48, (stop - start) * PX),
                          transform: moving ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined,
                        }}
                      >
                        <span className="min-w-0 flex-1 px-1 py-0.5 leading-[1.2]">
                          <span className="block truncate font-semibold">{timeLabel(own[0]!.startsAt)} {customerLabel(data, b, t("booking.walkInCustomer"))}</span>
                          <span className="block truncate">{own.map((i) => i.name).join(", ")}</span>
                          <span className="block truncate text-muted-foreground">{t(`status.${b.status}`)}</span>
                        </span>
                        {movable && (
                          <span data-grip aria-hidden className="flex w-8 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground">
                            <GripVertical className="size-4" />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
