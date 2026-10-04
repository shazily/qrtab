# Simplify manager navigation and the staff screens hub

## What will change
- Make **Live orders** the first manager menu item and the default destination whenever a manager enters their restaurant workspace.
- Reorder the manager menu around daily work: Live orders, Tables, Bookings & parties, Events & catering, Sales & analytics, Manager floor, then **Setup & admin** last.
- Replace the compact restaurant card on **Your screens** with a clear workspace layout:
  - one prominent **Restaurant manager** tile that opens Live orders;
  - separate large icon tiles for **Kitchen**, **Waiter**, and **Front desk**;
  - one shared **Order history** tile available to every staff role;
  - remove the duplicate Setup & QR codes and Sales & analytics buttons from this page because they belong inside Restaurant manager.
- Keep role access intact: staff only see screens their assigned role can use; managers see the full operational set.
- Clarify the distinction in the interface: **Manager** is cross-branch oversight, planning, reports, bookings and setup; **Front desk** is the branch’s live cashier/host view for tables, tickets, payment and closing tables.
- Add Order history to the persistent staff navigation so it remains reachable from waiter, kitchen and front-desk work screens, while managers can reach it from their workspace.

## Technical details
- Update the manager side-menu order and manager entry links to target `/admin/$restaurantId/live`.
- Redesign the authenticated home screen with large semantic icon tiles using existing design tokens and button/link patterns.
- Add a branch-aware Order history shortcut to shared staff chrome and a manager history entry that uses the selected/default branch.
- Preserve existing permissions, data behavior, and restaurant setup pages.
- Verify manager default routing, the side menu, role-specific tiles, Order history access, and desktop/mobile layouts.
