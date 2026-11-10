# Qrtab

QR Ordering Platform — Multi-Tenant 

Build a multi-tenant SaaS web app that lets any restaurant or cafe run a QR-code digital menu and table-ordering system, free to start. Three layers: a Platform Admin panel (platform team), a Restaurant Admin panel (per-restaurant, e.g. Daily Restaurant), and a Customer View (opened by scanning a QR code at a table). Phase 1 has no POS/payment terminal integration — restaurant staff print or manually re-enter orders into their existing till.

Out of scope for v1 (explicit, not accidental)

These are real future directions, not forgotten — don't build them yet, but don't architect against them either:

AI-generated dish images/videos

Post-meal review flow (rating nudge → AI-drafted review → customer posts to Google themselves) and low-rating improvement surfacing

In-meal gamification/engagement mechanic

Delivery orders (own-channel, to reduce aggregator dependence)

Native ESC/POS printer integration over USB/Bluetooth from the browser

Data model & multi-tenancy

platform_admins — platform team accounts.

restaurants — one row per tenant: name, logo, brand colors (primary/accent), plan (free_trial for now, room for paid tiers), created date.

branches — belongs to a restaurant; name, address.

tables — belongs to a branch; table number. QR encodes /order/:restaurantSlug/:branchId/:tableId?token=... — the token is a signed, rotating session token (not a guessable static ID), so table URLs can't be enumerated or replayed against the wrong table.

staff_users — belongs to a restaurant; roles: manager (full access, formerly "restaurant_admin"), waiter, kitchen, cashier. Kitchen logins are typically a shared device login (one per branch), not personal.

menu_categories, menu_items — belong to a restaurant; item fields: name, base price, notes, day-of-week availability tags, spicy/veg flags, category, an optional "group" tag used for recommendation logic (e.g. bbq, curry, drink, dessert).

menu_item_variants — belongs to a menu item; variant_name (e.g. "Half", "Full", "Boneless"), price. Items with no variants just have a single implicit variant at the base price.

daily_specials — belongs to a restaurant; day of week + list of items, for a rotating "today's special" panel.

table_sessions — belongs to a table; created when the first customer scans the QR, holds a status (active/closed) and the signed token above. This is what lets multiple devices at one table share one live cart — every device that scans the same table's current QR joins the same session.

orders, order_items — belong to a table_session (not just a table), and carry restaurant_id directly (denormalized, not derived via join) so RLS stays simple and fast. order_items also references the specific menu_item_variant chosen.

order_items.status: queued → preparing → ready → served — tracked per item, since kitchen and waiter act on individual dishes, not whole orders.

orders.status is derived, not set directly: new (any item queued), preparing (any item preparing, none queued), ready (all items ready), served (all items served).

is_printed (boolean) — orthogonal to kitchen/serve status. A ticket can be printed at any point in the item lifecycle; printing never overwrites it.

Row-level security scoped by restaurant_id on every tenant-owned table, including orders/order_items directly (not via join to branch/table).

Auth roles: platform_admin, manager, waiter, kitchen, cashier. Customers get no auth — a table_session-scoped identity tied to the QR token.

Design system

Two visual languages, used consistently:

Admin chrome (Platform Admin + Restaurant Admin) — clean, neutral SaaS dashboard look, deliberately distinct from any restaurant's customer-facing branding so it's obvious which layer you're in: off-white/light-grey background, dark ink text, one calm accent color for actions (e.g. deep indigo or slate), soft layered card shadows instead of heavy borders, consistent 12–16px corner radius, no visible scrollbars on any scrollable row.

Customer view — themeable per restaurant (pulls primary_color/accent_color/logo from that restaurant's settings), but ships with a fully designed default: warm off-white #F7F4EE background, cards #FFFFFF, ink #201B17, deep maroon #6B1220 accent, gold #B7862E for prices, "Fraunces" serif for the wordmark/headings, "Inter" for everything else. This is the exact design already built for Daily Restaurant — reuse it as the seed theme rather than redesigning.

Layer 1 — Platform Admin

Accessible only to platform-team logins, at /platform-admin.

Tenant list: every restaurant on the platform, with plan badge (Free Trial), branch count, table count, orders processed, signup date. Search/filter.

Onboard a new restaurant: create the tenant record, set its initial restaurant-admin login, pick a starting plan.

Tenant detail view: drill into one restaurant's branches, staff accounts, and recent order volume. An "impersonate/support view" link to see that restaurant's admin panel for support purposes — read-only by default, and every impersonation session is logged (who, which tenant, when, duration). Write access requires a separate explicit action, also logged.

Platform analytics: total active restaurants, total orders processed across the platform, most active branches — simple counters and a time-series chart, not deep BI.

Plan & limits management: even without real billing yet, a place to set free-tier limits (e.g. max branches, max tables) per tenant so this is ready to extend into paid plans later.

Layer 2 — Restaurant Admin

Accessible to that restaurant's staff logins, at /admin/:restaurantId. Setup is manager-only; the floor is split into role-scoped screens rather than one shared "Operations" view — a kitchen device, a waiter's phone, and the front desk each need a different job, not a trimmed-down version of the same screen.

Setup (manager role only)

Branding: logo upload, primary/accent color pickers (drives customer view theme), restaurant name and short description.

Branches & tables: add/edit branches; per branch, generate and download printable QR codes per table number (QR encodes the signed table URL, regenerable if a code needs to be invalidated).

Menu builder: categories and items — name, base price, variants (size/cut, with per-variant pricing), availability notes/day tags, spicy/veg flags, and a "group" tag that powers the recommendation engine. Includes editing the pairing rule table (which group recommends which group, and the reason text) — platform-seeded defaults, restaurant-editable. Also configure the day-of-week rotating "today's special."

Staff accounts: invite staff, assign role (manager/waiter/kitchen/cashier).

Kitchen Display — /kitchen/:restaurantId/:branchId (kitchen role)

Meant for a mounted tablet in the kitchen, not a personal login. Designed for glanceability from a few feet away, not admin-density.

Queue of individual item tickets grouped by table (not whole orders) — kitchen staff work dish by dish.

Large touch targets: tap a ticket to advance queued → preparing → ready.

Audible + visual alert on new tickets.

No table grid, no order-taking, no printing, no menu access — just the queue.

Waiter / Floor view — /waiter/:restaurantId/:branchId (waiter role)

Table grid: color-coded tiles (New / Preparing / Ready to serve / No active session), minutes since the order came in.

Tapping a ready table's items marks them served — this is the waiter's core loop, picking up from the kitchen.

"+ Take order" button for orders taken verbally (opens a sheet to pick a table and add items — creates/joins that table's session and produces the same ticket as a customer-submitted order).

New-order alert: dismissible banner the moment a new order comes in, plus a pulsing ring on any table tile that's new or ready — visible even without sound.

No menu builder, no branding, no cross-branch view — just this waiter's floor.

Front Desk / Cashier — /front-desk/:restaurantId/:branchId (cashier role)

Branch-wide table overview (every table, not just one waiter's section) — the one staff screen that needs the full picture besides the manager.

Table detail sheet: itemized order (aggregated across all devices in that table's session), total, and a "Print ticket for POS entry" button. v1 print flow: generates a formatted ticket view and hands off to the browser's native print dialog (works with any printer the staff device already has configured, including most thermal printers via their driver) — marks is_printed = true on confirm. Direct WebUSB/WebBluetooth printer integration is a Phase 2 item, not v1.

"Close table" action once paid — marks the table_session closed, freeing the table and invalidating that session's QR token so the next guest's scan starts fresh.

v1 simplification: for a small operation, waiter and cashier can be the same login/role — don't force a second device or account if the restaurant doesn't have a dedicated front-desk person. Keep the permission scopes separate in code so splitting them later is just a role assignment, not a rebuild.

Manager view — the supervisory layer, at /admin/:restaurantId/floor

Everything the kitchen, waiter, and cashier screens show, combined — full table grid with kitchen-item detail, print access, close-table access, plus lightweight analytics (orders per day, top-selling items, average order value).

The only role that sees the whole floor across every station at once.

Layer 3 — Customer View

Opened via /order/:restaurantSlug/:branchId/:tableId?token=.... Pulls that restaurant's branding, menu, and today's-special data; UI pattern is fixed and reused for every tenant.

Session join: scanning the QR joins (or creates) that table's active table_session. Every device that scans the same table's current code sees and adds to the same shared cart, live — no separate carts per phone. Session closes when staff mark the table free or on a timeout.

Header: restaurant's logo/monogram, name, "BRANCH · TABLE N", and a "Start over" reset control with a confirmation step before clearing the shared order.

Category navigation: horizontal pill row with icon + label per category, active state filled in the restaurant's accent color.

Recommendation rail: persistent horizontally-scrolling row under the category nav, on a tinted band — "Popular this week" by default, switching to "Recommended with your order" once items are added.

Daily Special tab: leads with that day's rotating special, then the rest of that category's items.

Menu list: plain rows in one elevated panel per category — name, spicy indicator, availability note, price (or "from" price if it has variants — variant picker on tap), and a circular add button that becomes a quantity stepper.

Recommendation & nudge framework — reads from each item's group tag rather than hardcoded dish names:

Pairing rule table maps each group to 1–3 complementary groups/items with a short reason (e.g. grilled → bread/rice/drink, "pairs with grilled dishes"; rice dishes → raita/drink, "usually ordered alongside").

Pairing nudge: the instant an item is added, if a complementary item isn't already in the shared cart, interrupt with a dimmed-backdrop bottom-sheet overlay — "Since you added [item]" / the suggestion with price / "No thanks" or "Add [item]".

Completion nudge: fires once, when the customer taps "Send to kitchen" — checks for a missing drink, or a missing dessert on orders over a configurable order-value threshold — same overlay pattern before letting the order through.

Both nudges reuse one overlay component.

Cart bar: fixed to the bottom once non-empty — item count, total, "Send to kitchen" button; becomes a disabled "Sent to kitchen ✓" state after submission (visible to all devices in the session).

Seed data — Daily Restaurant (first pilot tenant)

Use as the demo/first tenant. Branch: Al Barsha, Dubai. Theme: the maroon/gold/cream default above.

Technical notes

Supabase backend, RLS scoped by restaurant_id on every tenant table including orders/order_items directly; realtime subscriptions so both the Restaurant Admin operations view and every customer device in a table session update live.

Routes: /platform-admin/... (platform_admin), /admin/:restaurantId/... (setup + manager floor view, manager only), /kitchen/:restaurantId/:branchId (kitchen), /waiter/:restaurantId/:branchId (waiter), /front-desk/:restaurantId/:branchId (cashier), /order/:restaurantSlug/:branchId/:tableId (public, token-gated, no user auth). Each staff route enforces its role server-side, not just hides nav items client-side.

Restaurant Admin and Customer View both read from the same restaurants/menu_items tables — one menu builder, not a separate content system per surface.

No POS or payment integration in this phase — a printed/print-dialog ticket is the end of the digital flow for staff.

To publish once built: Lovable's Publish button to a lovable.app subdomain, or a custom domain under Settings → Domains — do this before generating and printing table QR codes for Daily Restaurant's Al Barsha branch, since the QR payload includes the deployed URL.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://qrtab.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/76660090-5b39-4385-a5c4-030f368a08f7).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
