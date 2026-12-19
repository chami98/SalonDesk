# UI/UX audit

Audited 19 December 2026. Nothing in the app has been changed yet.

## Who this is for

**Primary user:** a salon owner or receptionist at the counter, on an Android phone
about 360px wide, often interrupted, sometimes offline, not very technical.

**Their main job:** get a customer from "walked in" or "booked" to "paid", quickly
and without mistakes. Second: set the salon up once. The other user is a customer
booking online with no account.

## What is already in place

- Next.js App Router, Tailwind 4, shadcn-style components on Radix, lucide icons.
- A token layer in `src/app/globals.css`: colours for eight themes, radius, two
  shadows, fonts. Shared components in `src/ui` (button, input, card, sheet,
  toast, empty state, skeleton, segmented, table).
- Empty, loading, error and offline states on the main screens.

The foundation is sound. Most problems are in layout and flow, not looks.

## How this was checked

- The running dev server, at 360, 768, 1024 and 1440px, with the seeded salon and
  a new one. 320px was checked for reflow on a few screens.
- axe (WCAG 2.0 to 2.2 A and AA). Lighthouse is not installed, so there are no
  performance scores and load speed was not measured.
- Code reading for the parts that would have needed saving data or sending
  messages. `.env` has live salon SMS switched on, so no send button was pressed.

**Not walked:** online booking after the service step, the manage-booking link,
rating page, TV display, admin, two-step sign-in, the saved-bill screen, calendar
dragging, a screen reader, a real phone.

A throwaway salon, "UX Audit throwaway", was created in the development database.

## Baseline

| Check | Result |
|---|---|
| axe, signed-in and public screens, light | 1 rule failing: the 404 page has no `h1` (best practice) |
| axe, `/today`, `/bill`, `/customers` in the 7 other themes | No violations |
| axe, walk-in and add-customer panels | No violations |
| Sideways scroll on `/today` | 34px at 360, 74px at 320, 89px at 768, 44px Sinhala, 61px Tamil |

axe passes almost everywhere, so what is left is what it cannot see.

## Findings

Effort: S is under an hour, M a few hours, L a day or more.

### Critical

**C1. "Next" in setup throws away what was typed**
`src/app/setup/[step]/page.tsx` (salon, branch, hours).
"Next" is a plain link beside a separate "Save". Typing an address and tapping
"Next" loses it, with no warning. (From the code.)
*Why it matters:* first ten minutes, silent data loss.
*Fix:* one primary "Save and continue" per step; "Skip" as the quiet option. The
save actions stay as they are. Effort M.

**C2. Back button leaves online booking and loses every choice**
`src/ui/public/booking-flow.tsx`.
Steps live only in React state, so Android Back exits the whole flow. Confirmed.
*Why it matters:* customers use Back to change a service. They start again or give up.
*Fix:* one history entry per step. No change to the booking calls. Effort M.

### High

**H1. Today scrolls sideways and clips status labels**
`src/ui/screens/today.tsx:66` and `:96`.
The grid has no `minmax(0, …)` column on small screens, so long service names
widen it; the four action buttons do not wrap between 640px and 1024px. Worse in
Sinhala and Tamil. Fails reflow (WCAG 1.4.10).
*Fix:* constrain the column, let the buttons wrap. Effort S.

**H2. On a phone the bill pushes the service list down**
`src/ui/screens/bill.tsx:128`.
The first tap inserts the whole bill, about 300px, above the services. The next
service is no longer where it was.
*Why it matters:* wrong items on bills, on the most used screen.
*Fix:* on phones keep the services in place; show the bill in a bottom bar
("2 items · Rs 1,400 · Cash") that opens the full bill. Wide layout unchanged.
Effort M.

**H3. Save button is out of sight in the walk-in and booking panels**
`src/ui/screens/new-booking.tsx`, `src/ui/sheet.tsx`.
Fourteen services, stylist, date, time and customer all come before "Save". The
chosen total is also below the fold. Enter does not submit, and tapping the
dimmed background does not close the panel.
*Fix:* a sticky footer in `Sheet` holding total and primary button, real `<form>`
elements, close on background tap when nothing has been entered. Effort M.

**H4. Saving gives no confirmation**
`new-booking.tsx`, `customers.tsx`, `bills.tsx` (collect payment).
The panel closes, or a number changes, and that is all. `Toast` exists but only
the calendar and server forms use it. (From the code.)
*Why it matters:* people repeat the action and create duplicates.
*Fix:* one toast service used by every save. Effort S.

**H5. "Add customer" on Today does not add a customer**
`src/ui/screens/today.tsx:77`.
It opens the customer list, where "Add customer" must be tapped again.
*Fix:* open the form directly. Effort S.

**H6. The header uses a sixth of a phone screen, and breaks on tablets**
`src/ui/app-header.tsx`.
121px on every screen for salon name and search. At 768px the search box shrinks
to about 45px and reads "Se".
*Fix:* one row on phones with search behind an icon; a minimum width for search
on tablets. Effort M.

**H7. Calendar starts below the fold and always at opening time**
`src/ui/screens/calendar.tsx`.
The grid begins 393px down a 740px screen, and at 13:00 it still shows 09:00.
*Why it matters:* "who is next?" needs scrolling every time.
*Fix:* merge the date box into the day strip, move "New walk-in" to a floating or
header button, scroll to the current time. Effort M.

**H8. Booking online: "Next" and the total are far down**
`src/ui/public/booking-flow.tsx`.
After picking a service, "Next" sits at 1118px on a 740px screen.
*Fix:* sticky footer with count, total, time needed and "Next". Effort S.

**H9. Raw dates shown to customers and on receipts**
`booking-flow.tsx:139` shows `2026-12-19`; the receipt shows `2026-12-19 13:37`
while the bill list shows `19 Dec 2026`.
*Fix:* use `formatDate` in the reader's language. Effort S.

### Medium

**M1. Every page is titled "SalonDesk".** `src/app/layout.tsx`. Tabs, history and
screen readers cannot tell pages apart (WCAG 2.4.2). Add a title per route. S.

**M2. Progress bars show the browser's green**, not the accent or the salon's
colour (`booking-flow.tsx:75`, setup page). One `Progress` component. S.

**M3. Controls built by hand beside the shared ones:** the stylist select in
`bill.tsx`, the date box in `calendar.tsx`, "Show" buttons in `money`, `cash-up`
and `admin`, checkboxes in `week.tsx`, skeletons in `screens/common.tsx`. They
differ in radius (`rounded-md` 23 uses, `rounded-lg` 11) and focus ring. Move
them to the shared components and set one radius rule. M.

**M4. Errors appear at the foot of the form**, not beside the field. Phone fields
lack `type="tel"` and `autocomplete`; welcome "Your name" has no
`autocomplete="name"`. M.

**M5. Services list is crowded on phones.** Up, down and Hide take half of each
row and names wrap. Hide has no undo. Move reorder into an "Edit order" mode. M.

**M6. Normal syncing looks like a failure.** "1 waiting" is red while online
(`app-header.tsx:20`). Use the warning or muted tone; keep red for failures. S.

**M7. Phone numbers change format.** Lists show `077 111 2222`, the edit form
shows `+94771112222`. S.

**M8. No motion rules.** Panels and pages appear with no transition. Add duration
tokens and a 200ms sheet entry; reduced motion is already respected. S.

**M9. No "skip to content" link**, so keyboard users pass the navigation on every
page. S.

### Low

- **L1.** Tamil search placeholder is cut off; "Customers" breaks mid-word in the
  Sinhala and Tamil tab bar. Needs shorter wording from a native speaker.
- **L2.** Sinhala day strip showed English day letters in the test browser. Check
  on a real Android phone.
- **L3.** 404 page has no `h1`; the public page editor has two.
- **L4.** No `theme-color` or `viewport-fit=cover`, so the bottom safe-area
  padding in `app-nav.tsx` does nothing on notched phones.
- **L5.** Tab labels and calendar blocks are 12px. Acceptable for labels; booking
  blocks would read better at 14px.

## Plan, ranked by impact against effort

| # | Fix | Findings | Effort |
|---|---|---|---|
| 1 | Setup: "Save and continue" | C1 | M |
| 2 | Today: no sideways scroll | H1 | S |
| 3 | Bill on phones: services stay put, bill in a bottom bar | H2 | M |
| 4 | Panels: sticky total and save, Enter submits | H3 | M |
| 5 | Online booking: Back works, sticky "Next" and total | C2, H8 | M |
| 6 | Confirmation after every save | H4 | S |
| 7 | "Add customer" opens the form | H5 | S |
| 8 | One-row header on phones, usable search on tablets | H6 | M |
| 9 | Calendar: less above the grid, open at now | H7 | M |
| 10 | Readable dates and consistent phone numbers | H9, M7 | S |
| 11 | Page titles, skip link, 404 heading | M1, M9, L3 | S |
| 12 | Progress bar, hand-built controls, one radius rule | M2, M3 | M |
| 13 | Field-level errors and input types | M4 | M |
| 14 | Calmer sync status, motion tokens | M6, M8 | S |
| 15 | Services list on phones | M5 | M |

## Tokens

A token layer already exists, so the plan is to extend it, not replace it: motion
durations, a documented radius rule (controls `lg`, cards `xl`), and named heights
for the bottom bar and header, which are now repeated as `bottom-20` and `top-20`.

## Brand

No brand changes are proposed. Plum accent, fonts and themes stay.

## Changes that alter how people work (your call)

Items 3, 8 and 9 move things staff may already know. They are recommended, but
say so if any of them should stay as it is.
