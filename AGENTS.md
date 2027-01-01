<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Use `PublicChrome` for QRtab by Dufoodie-owned public pages and `StaffShell` for authenticated workspaces; restaurant pages remain white-labelled with only a subtle "QRtab by Dufoodie" credit, preserving tenant branding.
- The waiter floor may request recent closed sessions to show paid orders in grey; all other floor consumers default to active sessions only.
- Demo behavior must require both `restaurants.is_demo = true` and a user ID in server-only `demo_accounts` (not email), so simulations can never run for real tenants.
- Manager pages share a side menu via ManagerNavContext (admin layout) or StaffShell's managerRestaurantId prop; staff boards render chrome-less with ?embed=1 so the Live orders page can show them side by side.
- Manager entry links open Live orders; restaurant setup is the final sidebar destination so operational screens remain primary.
- Demo waiter and kitchen boards share a browser-local feed in `demo-orders`; only enable it from the server's dual-gated demoMode so simulated actions never reach real-order endpoints.
- StaffShell owns manager navigation open/close controls on every screen so entry and navigation remain consistent.
- AI insights call the AI Gateway only from a manager-checked server function; the app summarises orders server-side before sending, so raw guest data never leaves in bulk.
- Restaurant roles form a hierarchy enforced in the database (has_restaurant_role treats owner as every role; can_assign_role limits who grants what); server checks mirror it and UI hiding is only a hint.
- Customer analytics derive counted evidence server-side; Google uses bounded Places snapshots with review attribution and sample limits.
- Restaurant social URLs are validated on save and published through the existing white-labelled restaurant homepage; external credentials never belong in tenant settings.
- AI insights reuse restaurant-scoped fingerprinted results when inputs are unchanged; saved reports retain generation timestamps so stale results are distinguishable from fresh analysis.
- AI sales summaries exclude cancelled and unavailable dish lines, including partially fulfilled orders, so recommendations use countable sales only.
- Guest and staff order entry share order-selection validation before writes, so unavailable dishes, mismatched variants and invalid quantities cannot create tickets.
- Order approval/correction RPC locks the order and appends its attributed event atomically; kitchen alerts consume persisted cancellation events, not disappearing ticket diffs.
- Kitchen boards are display-only; waiter decision and serving controls use a shared confirmation dialog, with restoration returning to pending approval.
- Restaurant menu photographs belong to categories unless the source explicitly identifies a dish; both browsing and ordering render the same persisted category photos.
- Menu prices must retain fractional currency amounts through the shared money formatter rather than rounding to whole dirhams.
- Public browsing and QR ordering share menu-navigation helpers and controls so empty-category filtering and cross-category search stay consistent; meal filters are explicit rather than inferred from the current time.
- MenuNavigator owns category tabs and compact search/filter popovers; MenuSwipePanel shares touch category switching between browsing and ordering without changing cross-category search.
- GuestOrders owns the submitted-order overlay; live guest-state polling remains independent of overlay visibility so notifications stay current.
- Guest reads and writes bind to the dining-session capability, never rejoin a subsequent party after closure; customer demo visits use isolated session identities so shared staff simulations do not leak into guest demos.
- Guest submission validates a reviewed-cart fingerprint and always enters pending approval; the database guards origin and approval transitions, while role-checked staff entry remains direct-to-kitchen.
- Bill charges and validated tenant promo codes are captured server-side at submission; shared bill summaries preserve historical snapshots, and closed sessions atomically clear only unfinished guest cart lines.
- Guest additions render immediately as pending increments, persist serially and reconcile with server state; submission waits for persistence and failed increments roll back.
- Guest review and menu quantity changes share the addition queue and resolve variant-specific persisted lines at execution, so rapid taps cannot send stale quantities or optimistic IDs.

- Orders separate fulfillment and delivery platform from authenticated source; off-premise sessions use an internal dispatch station, excluded from floor occupancy, guest access and printable QR setup.
- Delivery analytics count channel demand separately from accepted dish-value sales, excluding cancelled/unavailable lines; automatic imports require approved tenant-authorized integrations, never simulated connections.
- Shared transition feedback reports completed setup steps, never timer-generated percentages; router pending minimums stay zero so feedback cannot delay navigation.
- App emails use the managed server-only template sender and self-authenticated /lovable/ preview routes; keep delivery, suppression and unsubscribe handling managed, without application queues or email tables.
- Keep pure-logic regression tests on node:test and node:assert, run with Bun, so tests follow the existing convention without an additional runner dependency.
- Photo search uses shared page-size/offset helpers and filters article lead images by dish-name tokens, so refreshing neither skips unused results nor adds unrelated dish leads.
- PromotionsSettings owns manager deal editing; closed-session capabilities permit feedback only, and Google links never depend on rating, so ordering and reviews stay separate.
- A shared dining capability never exposes member identity/balances or awards pending-order points; member access and earning require verified ownership and an idempotent settlement ledger.
- Integrations are credential-free request rows; only service role activates them.

- Menu AI profiles use validated owner-authored facts and Q&A plus an allowlisted live-menu export; only explicitly published profile content enters public feeds, and missing allergens never imply free-from claims.
