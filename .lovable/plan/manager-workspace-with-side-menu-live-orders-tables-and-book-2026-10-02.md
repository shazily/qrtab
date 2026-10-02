# Manager workspace with side menu, live orders, tables and bookings

## What the manager will see
A left side menu (collapses to an icon rail on tablets, a drawer on phones) on every manager screen:

1. **Setup & admin** — the existing restaurant setup tabs (branding, branches & QR, menu, specials, pairings, guest experience, staff).
2. **Live orders** — waiter board and kitchen board side by side in one view, both updating every few seconds with the existing status colours, pulsing and touch controls. On phones the two switch with a toggle.
3. **Tables** — a branch picker plus four counters and a table grid:
   - Ordering now (seated, order open or waiting for confirmation)
   - Being served (food in kitchen or delivered)
   - Billed (ticket printed, awaiting payment)
   - Ready to leave (all served and paid/closed recently)
   - Free tables. Each tile shows table number, minutes seated, party size and waiter.
4. **Bookings & large parties** — today, this week, and later:
   - Reservations and large groups with name, phone, party size, date/time, table(s), notes, status (expected, arrived, seated, no-show, cancelled).
   - "Large party today" highlights, plus a flag on live tables seated with 8+ guests.
   - Only the restaurant manager can create or edit bookings; other staff can view today's arrivals.
5. **Events & catering** — large orders and catering jobs to plan: client, event date, guests, venue (in-house or off-site), menu notes, deposit/estimated value, prep checklist and status (enquiry, confirmed, in prep, done). Manager-only.
6. **Sales & analytics** — the existing analytics page inside the same menu.

The demo restaurant gets sample bookings and events so the views look full.

## Technical details
- Convert `admin.$restaurantId.tsx` into a manager layout with a shadcn Sidebar wrapping `<Outlet />`; new child routes: `live`, `tables`, `bookings`, `events`, and move analytics under `admin/$restaurantId/analytics` (old URL redirects).
- Live view reuses the waiter and kitchen board components (extracted into shared components) fed by one `getFloor` poll.
- Table states derived from existing sessions/orders/order_events (printed = billed, closed within 30 min = ready to leave); no new table needed.
- New tables `bookings` and `catering_events` scoped by restaurant_id, with GRANTs and RLS: managers (has_restaurant_role manager) full write, restaurant staff read bookings only.
- Server functions in `src/lib/manager.functions.ts` with auth middleware and manager checks.
- Seed demo bookings/events in the migration for the demo restaurant only.
