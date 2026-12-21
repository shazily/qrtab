- Google manual and opted-in scheduled sync share listing-scoped analytics_cache preferences and compare-and-swap attempts; this prevents duplicate billable calls while preserving tenant isolation and last-good snapshots.
- Google cron authenticates with the generated helper before loading privileged clients and processes at most five opted-in listings per invocation; this bounds cost and outbound connections.
- Google Places calls build their gateway address in one helper that takes the API path unchanged, so the connector's sub-API prefix is never duplicated; a duplicated prefix makes every listing search and rating snapshot fail.
- Menu vision lives in a server-only helper loaded inside the extraction handler; inject its request function in tests to verify provider boundaries without spending quota.
- Menu imports preserve slash-separated prices as explicit variants or flagged unresolved options, never silently selecting the first number; this avoids underpriced dishes.
- Menu extraction returns typed scan failures instead of throwing provider errors, and claiming accepts a hand-typed (importId-less) menu; scanning outages must never block restaurant creation.

- Guest and staff ticket references come from the one formatter in guest-order.ts; delivery platform references stay separate, so a ticket never shows two numbers.
- Paid closure goes through the role-checked close RPC; the database refuses it while submitted orders are unfinished and locks the visit against simultaneous submissions. table-session.ts mirrors that rule for the UI only as a hint.
- Allergen labels share manager-declared values across browsing and ordering; guest waiter calls bind to active dining capabilities and acknowledgement requires a restaurant staff role, avoiding unverified guest identity.
