# QR Ordering Platform — Multi-Tenant

A three-layer product: platform team panel, per-restaurant staff panels, and a public customer ordering view opened by scanning a table QR code. Daily Restaurant (Al Barsha, Dubai) ships as the seeded first tenant. No payments or POS integration in this phase — the flow ends at a printed ticket.

Because this is large, it is built in stages, each one usable on its own. You can review after every stage.

## Stage 1 — Foundations and data

- Turn on Lovable Cloud (database, logins, file storage, server code).
- Create all tables: restaurants, branches, tables, staff users and roles, platform admins, menu categories/items/variants, pairing rules, daily specials, table sessions, orders and order items, impersonation log, plan limits.
- Security rules so every restaurant only ever sees its own data, with orders and order items carrying the restaurant directly.
- Table QR links use a signed, rotating token so links can't be guessed, shared to the wrong table, or reused after a table is closed.
- Order status is worked out from the individual dishes (queued → preparing → ready → served); "printed" is tracked separately and never overwritten.
- Seed Daily Restaurant with its branch, tables, full menu with variants, daily specials, default pairing rules, and its maroon/gold/cream theme.
- Two visual styles set up: a neutral light-grey SaaS look for all staff screens, and the warm themeable customer look.

## Stage 2 — Customer ordering view

`/order/:restaurantSlug/:branchId/:tableId?token=...`

- Scanning joins that table's live shared session — every phone at the table sees and edits one cart, updating live.
- Header with the restaurant's logo, name, branch and table, plus a confirm-first "Start over".
- Category pills, a persistent recommendation rail ("Popular this week", then "Recommended with your order"), a Daily Special tab, and menu rows with spicy/veg marks, notes, prices or "from" pricing with a variant picker, and add/quantity controls.
- Pairing nudge the moment an item is added, and a completion nudge on "Send to kitchen" (missing drink, or dessert above a set order value) — one shared bottom-sheet overlay for both.
- Fixed cart bar that turns into "Sent to kitchen ✓" for every device in the session.

## Stage 3 — Staff floor screens

- Kitchen display `/kitchen/...`: big, glanceable dish-by-dish tickets grouped by table, tap to advance, sound and visual alert on new tickets. Nothing else on screen.
- Waiter floor `/waiter/...`: colour-coded table grid with minutes-since-order, tap ready items to mark served, "+ Take order" sheet for verbal orders, new-order banner and pulsing tiles.
- Front desk `/front-desk/...`: branch-wide table overview, itemised table sheet with total, "Print ticket" via the browser print dialog (marks printed), and "Close table" which frees the table and invalidates its QR token.
- Roles are checked on the server for every screen, not just hidden in the menu. Waiter and cashier can be one login for small teams, with the permissions kept separate in code.

## Stage 4 — Restaurant admin (manager)

`/admin/:restaurantId/...`

- Branding: logo upload, colour pickers, name and description — drives the customer view.
- Branches and tables, with printable QR codes per table, regenerable.
- Menu builder: categories, items, variants, day tags, flags, group tags, the editable pairing-rule table, and the day-of-week special.
- Staff invitations with roles.
- `/admin/:restaurantId/floor`: the combined floor view across all stations plus light analytics (orders per day, top items, average order value).

## Stage 5 — Platform admin

`/platform-admin`

- Tenant list with plan badge, branch/table counts, orders processed, signup date, search and filter.
- Onboard a new restaurant with its first manager login and starting plan.
- Tenant detail with branches, staff, recent volume, and a read-only support view; every support session is logged, and write access is a separate logged action.
- Platform counters and a simple orders-over-time chart.
- Free-tier limits (max branches, max tables) per tenant, ready for paid plans later.

## Deliberately not in this version

AI dish images, post-meal review flow, in-meal games, delivery orders, and direct USB/Bluetooth printer support. The data model leaves room for all of them.

## Technical notes

TanStack Start with Supabase via Lovable Cloud. RLS scoped by `restaurant_id` on every tenant table including `orders`/`order_items` directly. Realtime subscriptions drive the customer session, kitchen queue, and floor grids. Staff role checks run in server functions with `requireSupabaseAuth`; the customer route is public and gated only by the signed session token, validated server-side. Admin and customer surfaces read the same menu tables. Publish the app before generating Daily Restaurant's QR codes, since the QR payload contains the deployed URL.
