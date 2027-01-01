# Google Analytics
- [x] Add public-only, canonical-path GA4 tracking using the saved Measurement ID; exclude preview, staff, auth and table-ordering pages.
- [x] Saved ID format is valid; two privacy/ID tests pass, build OK, browser check confirms homepage/sign-in render without Analytics scripts in preview.
- [x] Owner confirmed Enhanced measurement is off for QRtab; enabled the safe-tracking configuration.
- [ ] Publish activation and confirm public-only events; GA4 Realtime receipt needs confirmation in the owner's Analytics account.

# Homepage AI icon and detailed-menu scan
- [x] Added an AI sparkle icon beside “Recommended when people ask AI where to eat.” Phone/desktop placement and build pass; 17 existing scan/normalization tests pass. Preview only.
- [x] Investigated scan limits and recent errors. December 22 Google 503 was followed by successful scans; December 26 logs show Lovable Cloud unreachable/paused errors. No size-related failure confirmed. Owner no longer has the failed file, so that exact failure cannot be reproduced. Recommended (not implemented): scan smaller batches, preserve successful batches and retry only failed parts, always within free-tier quota. Existing manual fallback and prior-draft preservation remain.

# Public menu actions and navigation
- [x] Public menus show saved Google Review, Instagram, Directions and verified Dufoodie pills, category-photo chips and always-visible search. Ordering remains unchanged; missing or unsafe links are omitted.
- [x] Phone (390px) and desktop (1280px) checks pass: real Daily menu category photos, switching, cross-category search, clear and empty results; isolated browser fixtures verify all four destinations and hide unsafe links/unconfirmed Dufoodie. 187 regression tests pass; build OK. Preview only.

# Mobile feedback, photos and typography
- [x] Actual mobile guest note saved on the non-demo QA tenant, appeared for its manager after reload, and was absent from the other restaurant dashboard. Removed the test note and visit after checks.
- [x] Private feedback appears first within Voice of customer; the manager menu now says Sales & feedback. Confirmed prominent placement at 390px and 1280px.
- [x] Missing Daily demo breakfast/special category photos reuse existing representative assets, with a clean breakfast crop and category-photo labels. Unified screen typography with Manrope, including setup preview and error-page styling. Phone/desktop guest, homepage, public menu and setup checks pass; 185 regression tests pass and build OK. Preview only.

# Smart feedback prompts
- [x] Completed-visit feedback uses a recovery prompt for 1–3 stars and a warm thank-you for 4–5 stars, with optional private notes and retry-safe sending. Google reviews remain available for every rating (Google prohibits selectively soliciting positive reviews). No database or ordering changes.
- [x] All five rating prompts, failed-send retry and Google-link visibility checked with mocked responses. Actual two-star private feedback now verified through the QA restaurant guest screen, persisted in Lovable Cloud, and read back by the manager at 390px and 1280px after reload. Added a private-feedback list so notes outside recognized themes are not hidden. Test note and visit removed after checks. Preview only.

# Dufoodie calls to action
- [x] Homepage Dufoodie section has "Create your free menu" and "Explore Dufoodie" buttons; Setup & admin → Get found on Google & AI has a "Get featured on Dufoodie" card; a confirmed link shows "Reviewed on Dufoodie" at the top of the public menu. Verified on the QA restaurant at phone and desktop: wrong link refused gently, saved link waits for confirmation, a signed-in attempt to self-verify stays unconfirmed, confirmed link shows the button, removal clears it. 180 tests pass.
- [ ] Dufoodie's confirmation call needs the shared secret INTEGRATION_WEBHOOK_SECRET, which is not set; until it is, linked pages stay "waiting" and no menu shows the button.

# AI discovery tracking
- [x] Public menu page counts search and AI visits; verified end to end on the QA restaurant in preview and on the live site: Google, ChatGPT, Claude and Perplexity visits counted once each, ordinary visitors, demo menus, missing pages and in-page refreshes not counted, and the owner card shows matching totals.

# Owner menu discovery section
- [x] Add Get found on Google & AI within Setup & admin, with saved-field counts and tips, public link actions, demo notice and a closed developer drawer sharing the existing listing helper.
- [x] Checked phone (390px) and desktop (1280px): the section renders with the public link, three status cards and tips for missing details; "Copy link" toasts "Menu link copied"; the developer drawer stays closed until opened and then shows the read-only listing; neither size scrolls sideways. 173 regression tests pass and typecheck is clean.

# Search-readable public menus — current launch work
- [x] Public `/r/$slug` server loader, seeded menu data, shared Restaurant/Menu JSON-LD, canonical and indexing tags are saved in commit `855a0ef`.
- [x] Dynamic sitemap and requested robots rules are implemented; order URL/token/session/billing behavior remains unchanged.
- [x] Continuation checks: 150 regression tests pass, typecheck passes, build reports OK; the running sign-in screen has `noindex, nofollow` and no browser page errors.
- [x] Root cause of every public menu page answering "not found": the Dufoodie migration had never been applied, so the menu query asked for columns the database did not have. Applied as `0029_dufoodie_integration_pointers`; all three menu pages now return 200.
- [x] Verified on the running app: a real restaurant's raw HTML carries its name, branch address, category heading and every dish with description, ingredients, preparation, prices (including AED 12.5) and in-stock status; the structured-data block carries the same without Wi-Fi, tokens or table data; canonical and `index, follow` are present and the demo restaurant gets `noindex, nofollow`. Hydration raises no page or console errors.
- [x] Sitemap lists only real trading restaurants: the demo restaurant and both QA test tenants are excluded through a new `is_test_restaurant` flag.
- [ ] Publish after the database-backed checks pass. Search and AI indexing are controlled by the respective providers, not guaranteed by these changes.

# Forgiving Google listing connections
- [x] Add one nullable Google URL column without changing existing Place IDs.
- [x] Save safe Google Maps/Search/review/share links instantly, including pasted text and missing schemes; no external lookup required.
- [x] Use a valid Place ID for review destinations, otherwise the saved Google URL; invalid edits preserve the saved listing.
- [x] Verified isolated non-demo manager saves/reloads, invalid-edit preservation, guest URL-only review links and existing ID priority through unrelated saves. All 148 regression tests pass; preview build OK. Temporary restaurant removed after checks. Not published.

# Google listing lookup fix
- [x] Found and fixed the cause of "Google listings are unavailable right now": the app asked Google at an address with a duplicated path segment, so every listing search and rating snapshot failed.
- [x] Verified end to end as the QA restaurant's manager: a pasted Maps link found the restaurant, the listing saved and survived reload, daily sync switched on, and a refresh returned its real rating (4.0 from 7,183 ratings). 116 regression tests pass; preview build OK.
- [x] First scheduled production run verified on the deployed origin: after the fix was published, the every-15-minutes job refetched the QA restaurant's ratings on its own (rating 4.0, 7,183 lifetime ratings, review snippets, no error).

# Google listing setup — focused update
- [x] Hide technical identifiers; accept Maps links or restaurant name/city, confirm a listing and show a linked card. Keep existing saved identifiers and sync rules.
- [x] Five link-resolution/safety tests and signed-in non-demo manager phone/desktop checks pass; 115 regression tests pass.
- [x] Live Google lookup verified end to end on the non-demo QA restaurant: a pasted Maps link found "Ravi Restaurant Satwa", the listing saved and survived reload, and a refresh brought in its real rating.

# Rewards, clicks, Google syncing and thermal printing — finishing
- [ ] Finish English/Arabic guest rewards and staff controls; verify on phone and desktop.
- [ ] Count independent Google review taps and public restaurant social taps; verify saved counters.
- [ ] Clarify Google sync status and safe failures; check build and guards. Live Google/scheduled execution needs an authorized preview or published origin.
- [ ] Prepare 58mm/80mm bill and kitchen receipts, accurate print acknowledgement, and ESC/POS formatting scope.
- [ ] Printer-specific transport and physical print tests await hardware selection (serial, Wi-Fi or Bluetooth); no model is known.
- [ ] Google is separate from rewards as requested; verify old settings cannot issue new Google reward codes.

# Digital Menu vs Full Ordering — lean build
- [ ] Guest QR browsing-only mode, shared capability guards, live revalidation, and demo switch with confirmed cart clearing.
- [ ] Manager operating mode, validated upgrade request and saved request status.
- [ ] Platform review and confirmed activation/deactivation with existing audit logging.
- [ ] English/Arabic for new controls, conversion events, mobile/desktop and real-tenant checks.
- [ ] Upgrade notification and scheduled demo cleanup; notification recipient and scheduling configuration still required.
- Staff-screen gating is excluded as requested; existing tickets remain finishable.

# Review rewards and basic menu analytics — continuation
- [x] Verify manager configuration, staff code issuance, guest claim and menu-reach readback on an isolated non-demo restaurant.
- [x] Harden code issuance, claim safety and saved-voucher verification; fix failures found in the real flow. Voucher now survives reload and a new tab on the same phone for 4 hours; other phones see none.
- [x] Check phone and desktop layouts, run regression tests and save the completed work.
- [ ] Loyalty-point rewards and redemption with verified Google/email identity remain a separate follow-up; WhatsApp requires an approved connection.
- [ ] Count review/social taps outside the reward banner and finish English/Arabic reward controls.

# Guest menu Phase 1
- [x] Verified manager allergen editing/reload, guest badges, dish details, promo/table shortcuts and guest-to-waiter acknowledgement on a newly created non-demo restaurant. Phone (390px) and desktop (1280px) browsing/ordering fit without sideways scrolling; send remains visible and no browser errors occurred. Removed the disposable test restaurant afterwards.
- [x] Fixed truncated phone waiter-call alerts and changed guest confirmation to “Waiter requested” rather than claiming staff are already on their way. All 90 regression tests pass; preview build OK. Verification channels and publishing remain deferred.

# Mobile audit must-fixes
- [x] Guests and staff see the same order number. Verified on the non-demo QA restaurant at phone size: guest #37BFF8 matched the waiter board, kitchen board and order history.
- [x] Manager floor, Bookings, Events, Order history and Tables fit a 390px phone with no sideways scrolling; history cards keep the order line on its own row.
- [x] Paid closing asks for confirmation on front desk and manager floor, is refused while any submitted order is unapproved, delayed or not yet served (also enforced in the database), and paid orders no longer appear on the kitchen board. Verified end to end on QA Table 4, plus a direct database close attempt on a table with a pending order was refused.
- [x] Internal Dispatch station removed from the manager Tables screen. 85 regression tests pass; preview build OK. Not published. QA Table 1 still holds an old unapproved test order, so it cannot be closed until that order is approved or rejected.

# Free-tier menu scanner
- [x] Scan failures never block setup: each failure explains itself (busy with countdown, connection, unreadable pages, unavailable, hourly limit), offers Try again only when it can help, and always offers typing the menu by hand or skipping it. Verified on a phone screen: unreadable photo, blocked connection then successful retry of the same PDF, hand-typed menu persisting through reload, and a signed-in launch saving 2 typed dishes (test restaurant removed). The busy countdown is covered by tests only, since Google's limit cannot be triggered on demand.
- [x] Follow-up accuracy check: fixed slash-separated price loss; supplied menu photo extracts 107 rows, passes 12 printed name/price spot checks and preserves dessert options 8/10/12 with ambiguous labels flagged. Editing/reload, menu-before-account and phone/desktop checks pass with no browser errors; 78 regression tests pass and preview build OK. Full transcription audit, physical-camera testing and publishing remain unverified.
- [x] Gemini-only extraction with no paid fallback; key requested securely and saved. Replaced Gemini 2.5 Flash (404 for new users) with Gemini 3.5 Flash-Lite, documented by Google as supporting free text/image/PDF extraction.
- [x] 75 regression tests pass; real supplied PDF and 2400px photo each extract 107 dish rows through the actual setup screen. Photo starts at homepage, replaces stale draft, supports name/12.50 price edits and reload persistence, and confirms into restaurant details without email fields. No browser errors or phone/desktop overflow; preview build OK. Physical camera and exact transcription accuracy remain unverified; not published.
- [x] User confirmed the supplied key's Google AI Studio project is marked Free with billing disabled. Menu scans use its free quota, never Lovable AI credits or a paid fallback; keep Google billing disabled to preserve this restriction.

# Menu capture and compact review
- [x] Compact review header and collapsed extraction notes; primary photo capture, source previews and compact confirmation control verified on phone and desktop.
- [x] Preserve repeated printed rows, improve photo-reading guidance and image resolution. Real supplied page-two menu converted to a photo and extracted through the homepage: 107 rows in 14 categories; editing/reload and progression to restaurant details passed, no browser errors or overflow. 70 regression tests pass; preview build OK. Exact transcription accuracy and physical-phone camera capture remain unverified; not published.

# Google reviews background sync
- [x] Added opt-in daily Google snapshots, manager controls, shared atomic attempt claims and authenticated managed scheduling (five listings per 15-minute batch; each listing at most daily). Corrected the existing Places gateway path.
- [x] Signed-in browser: non-demo QA no-listing controls disabled; existing linked listing sync toggle persists through reload and restored off. Unauthorized cron callback returns 401; zero browser errors; 69 tests pass and preview build OK.
- [x] Live Google retrieval verified through the manager screen: the QA restaurant's snapshot now holds rating 4.0, 7,183 lifetime ratings and review snippets.
- [x] First scheduled production run verified on the deployed origin: after the fix was published, the every-15-minutes job refetched the QA restaurant's ratings on its own (rating 4.0, 7,183 lifetime ratings, review snippets, no error).

# Billing and fast ordering
- [x] Verified non-demo public promotion creation, minimum spend, one-tap application, order readback and front-desk bill: AED 20 - AED 2 + AED 0.90 VAT = AED 18.90. Confirmed no rating after submission; paid closure unlocks feedback and its submission succeeds. Verified offer edit/reload/unpublish/delete; removed temporary public offer.
- [x] Manager Promotions & Loyalty and guest offers implemented; WiFi stays unrestricted and Google links optional. Phone-sized post-order text now wraps. Individual points are withheld from shared table capabilities, and pending orders no longer earn unsettled points.
- [ ] Verified phone lookup, signup and atomic points redemption: blocked by production SMS delivery; never disclose balances from phone alone.
- [x] Lightweight cart responses and batched co-order recording are in place; non-demo submission reads back as awaiting staff approval. No artificial delays added; production latency is not benchmarked.
- [x] Replaced Rewards with Promos and documented separate signup in rewards-journey.md; verified member access/redemption remains blocked by production SMS delivery.
- [x] Implement visible minus controls, instant pending additions, accounting settings, promo codes and bill-level UAE VAT; eight billing/privacy tests passed.
- [x] Fixed review edits to share the menu add queue, use instant deltas and resolve persisted variant lines; verified rapid plus/minus under delayed requests, removal to zero and variant edits on a 390px phone viewport without menu-design changes.
- [x] Verified non-demo QA fixed/percentage promos, invalid-code rejection, late promo-response discard and bill-level UAE 5% VAT: AED 32 less AED 3.20 discount plus AED 1.44 VAT = AED 30.24, matching guest orders, front desk and saved bill.
- [x] Closed the QA paid table with an unfinished coffee cart; confirmed ended-visit screen, empty new-guest cart/My orders, deleted draft lines and preserved submitted dishes/bill/closure timeline in staff history. Twelve regression tests pass; preview build OK. Not published.

# Guest session privacy
- [x] Bind guest requests to their visit; closed visits return no orders or cart and cannot add/submit into the next party's session. Verified non-demo QA close, fresh customer empty My orders, and direct old-session mutation denial after turnover.
- [x] Isolate each new customer demo visit; verified submit, Exit demo and reopen with empty cart and no past orders. Thirteen privacy/approval/validation/correction checks pass; preview build OK. Not published.

# Guest order identity
- [x] Show table number, order number and a "View your order" button on the post-order overlay; the overlay opens My orders with that order first and names the table.
- [x] Verified on the non-demo QA tenant (Table 1, order #D03F09 read back as the top order) and on Daily Restaurant on desktop and phone; guest-order reference tests pass and preview build OK. Not published.

# Delivery channels and order visibility
- [x] Add manual delivery/takeaway entry, platform initial avatars and vivid order identities; verified non-demo Talabat entry, refresh persistence and kitchen readback, plus desktop/phone card rendering.
- [x] Add platform and fulfillment analytics; non-demo QA Talabat order reads back as 1 order / AED 40. Twelve channel/validation/approval/correction tests passed; preview build OK. Not published.
- [ ] Automatic imports: blocked by platform partner approval, merchant authorization and production credentials; no delivery App User Connector is available.

# Premium menu and homepage
- [x] Move submitted order status into My orders overlay with notification indicators, preserving polling and staff approval; verified existing submitted orders and progress in the preview overlay. No approval backend changes.
- [x] Add swipeable category tabs and refine menu photography and spacing on ordering and browsing pages; verified touch switching, cross-category search, dish popup and no phone overflow.
- [x] Redesign TableQR homepage with Browse / Order / Enjoy editorial imagery; verified desktop and phone pages. Eleven existing menu/price/checkout/validation tests passed with Bun; preview build OK. Not published; this turn's visual checks used Daily Restaurant, not actual-restaurant production verification.

# Customer order confirmation
- [x] Add final cart review and skippable missing drinks/desserts/coffee suggestions; verified adding a drink, updated total and skipping remaining extras on phone.
- [x] Enforce guest staff-approval chain server-side and in the database; verified installed trigger and pending default, removed guest auto-send setting.
- [x] Verified non-demo QA guest review/submission, kitchen exclusion before approval, signed-in staff confirmation and kitchen readback, and direct staff order accepted state. Ten regression tests pass; preview build OK. Not published.

# Daily Al Barsha menu update
- [x] Refine browsing and ordering with single-row navigation, pop-up tastes/time filters and category photos beside headings; verified phone search, meal selection/reset, no horizontal overflow and desktop layout. Five menu/price tests pass; preview build OK. Not published.
- [x] Audited all 14 photo assignments against page two; no mismatches found. Verified 14 populated categories and 106 stored dishes.
- [x] Compact browsing and ordering with category selector, cross-category search, explicit meal filters, small photos and one shared price notice; desktop/phone preview checks and 5 regression tests passed. Not published.
- [x] Replace Daily Al Barsha's menu with 106 page-two dishes and 18 portion choices; retain inactive previous dishes and historic orders.
- [x] Add all fourteen supplied food pictures; verify all 106 prices, fractional-price tests, browsing photos and table ordering in preview. Photo display changes are not yet published.

# Manager demo improvements
# Order corrections and waiter accountability
- [x] Confirm approval, rejection, restoration and serving; restore rejected orders to approval.
- [x] Persist attributed actions and expose a manager activity log with correction controls.
- [x] Make kitchen display-only with durable cancellation alerts flashing exactly three times.
- [x] Verify non-demo QA correction flow, serving confirmation, attributed history, cancellation notice and three animation iterations using the requesting platform-owner session; distinct waiter/kitchen-account rechecks and published-site verification remain unverified.

- [x] Show shared live demo orders on both waiter and kitchen boards.
- [x] Make manager navigation discoverable with open and close controls.
- [x] Verify demo entry, order progression and menu controls.

# Manager analytics and customer feedback
- [x] Improve AI insights latency without changing the model (fresh report ~13 seconds, cached ~0.4 seconds).
- [x] Add Voice of customer with guest/Google comparison and evidence-based recommendations.
- [x] Add restaurant social links and Google listing settings.
- [x] Verify manager flows, waiter denial, saved social links and phone layout; feedback tests pass.
- [ ] Validate Google listing search and reviews on an authorized deployed origin; live Maps checks are unavailable in the agent sandbox and the restaurant listing still needs selection.

# Actual restaurant feedback verification
- [x] Run feedback helper tests (4 passed), inspect rating uniqueness, cache grants and manager-scoped policies.
- [x] Check signed-in access: requesting account has platform access, not a restaurant staff assignment; platform access intentionally satisfies restaurant role checks.
- [x] Audit feedback persistence and analysis logging; identify cancelled-line revenue inclusion and absence of append-only analysis history.
- [x] Create a clearly labelled non-demo QA restaurant through normal onboarding; it is a test tenant, not a trading business.
- [x] Verify non-demo ordering, approval, preparation, ticket popup/printed persistence, serving, closing and attributed history; physical printing remains unverified.
- [x] Verify guest feedback submission, manager readback and fresh/cached AI reports through the non-demo restaurant UI (~11 seconds fresh, ~0.16 seconds cached).
- [x] Verify owner, manager, waiter, kitchen, front desk and multi-role permissions and cross-restaurant denial.
- [x] Reject inactive dishes, mismatched variants and invalid staff quantities before writes; regression tests pass.
- [x] Correct phone analytics overflow and cancelled-line AI revenue; regression checks pass.
- [ ] Verify Google reviews: needs a real restaurant listing and authorized deployed-origin calls.
- [ ] Verify SMS loyalty delivery: SMS provider is not connected; guest phone verification is disabled, and staff-assisted enrollment is not proof of phone ownership.
- [ ] Verify physical ticket printing: requires restaurant printer/hardware.
- [ ] Verify POS/payments/messaging: external integrations are not connected.
- [ ] Verify changes on published site: this testing used the local preview, and no deployment was requested.
# Guest order visibility and dish details
- [x] Show live "awaiting staff approval" status after submission that updates on approve/reject without refresh (verified: submit -> banner -> staff approve -> green notice, no refresh).
- [x] Keep submitted orders visible when guests return to the menu; staff-added lines carry added_by and show a 'New - added by your waiter' badge. Note: badge currently persists for all staff lines, not only recently added ones.
- [x] Add tappable dish popup with photo, preparation and ingredients; manager setup editor saves image URL, ingredients and preparation (menu_items columns added).
- [x] Fixed draft-order race: fast polling + add created multiple drafts and emptied the cart; added orders_one_draft_per_session unique index, duplicate cleanup, race-tolerant ensureDraftOrder, and cancel-before-set on order-state refresh.

# AI menu import
- [x] Cleared importer test errors; all 43 regression tests pass and preview build OK. /setup opens without runtime errors on desktop and phone; extraction was not rerun this turn.
- [x] Removed only QA AI Import Cafe and confirmed zero remaining matching restaurants; staff account preserved.
- [x] Upload photos/PDF at /setup, AI reads dishes, prices and sizes; review/edit; create restaurant with 10 QR tables and owner access. Verified on phone with a sample menu.
- [ ] Homepage "Create your restaurant in 30 seconds" entry (marketing layer, next step).

# Menu builder and guest wizard polish
- [x] Food-focused dish photo search with "Show new photos" refresh and clear selected state; orange Save details.
- [x] "Help me choose" popup configurable in Setup → Guest experience (auto-open, title, subtitle, questions); selected options now dark with a tick. Wizard rule tests pass.
- [x] Verified non-demo photo finder/new results and web/uploaded photo reloads on guest cards and overlays; corrected overly restrictive search and skipped photo-page results. Verified saved wizard title/subtitle/questions and auto-open settings reach guests, then restored QA settings. Ran and saved AI dish writing. Added a live checkout drink suggestion, skipped remaining extras and read back order #3BE8FD awaiting staff approval (AED 32 + 5% VAT = AED 33.60). Typecheck and all 53 regression tests pass; preview build OK. Phone upload was simulated with the browser file picker, not physical phone hardware; not published.

# Digital Menu default and table-ordering request
- [x] New sign-ups are created with ordering off (explicit at sign-up, database default and insert guard); existing and demo restaurants untouched.
- [x] Owner card "You're on Digital Menu." with "Request table ordering" on Setup & admin and Live orders; hidden for demo accounts and once ordering is on. Reuses upgrade_requests (no migration).
- [x] Verified as a menu-only owner: card, request, confirmed state after reload, card on Live orders; test request and owner assignment removed.

# Smaller-batch menu scanning
- [x] Scan each photo and every two PDF pages as its own part; keep parts that were read, list the ones that failed and retry only those (edits kept). Free tier only. Verified with a real 5-page PDF and one part forced to fail, on a phone-size screen.
- [x] A page too dense for one scan is cut into smaller regions automatically (photo or single PDF page, up to four regions) and each region is scanned with the free scanner. Verified with a forced "too dense" answer on a photo and a PDF.
- [x] Failed parts stay retryable after a reload (kept on the device with their page data). Verified: reload, retry, only the failed region rescanned.

# Allergen icons and AI discovery profile
- [x] Added restaurant-controlled allergen icons without redesigning menus. Full declarations remain in details.
- [x] Added owner/manager-checked profile editing, public text feeds and preview; publishing is explicit, demo writes stay blocked.
- [x] Verified display/publication/safety rules (15 tests), build OK and both QA text endpoints with noindex. Public QA menu checked on desktop/phone; signed-in settings save not browser-tested.
