# Rewards journey: implementation instructions

## Scope and safety
- Promos is available without membership. Keep ordering independent of signup.
- Returning members enter a phone number and verify ownership before points or visits are disclosed. A phone number alone is not authentication.
- Signup is a separate journey; do not silently create accounts from a points lookup.
- WiFi remains freely accessible. Google reviews are optional, offered to every guest regardless of private rating. Never reward, require, verify by click, or filter for positive public reviews.
- Do not show production verification codes in the browser. SMS delivery must be connected before enabling member verification.

## Delivery sequence (one focused pass per phase)
1. Connect an approved SMS provider server-side with credentials held in secrets. Add normalized E.164 phones, hashed short-lived challenges, resend cooldown, attempt limits and per-phone/table/IP quotas. Never return the code.
2. Returning member: Promos → Check my points → phone → SMS → short-lived restaurant-scoped member capability → points, visits and eligible vouchers. Unknown verified phone offers signup but does not create a profile.
3. New member: explicit Join rewards → name, phone, optional email → terms and separate marketing consent → verification → restaurant-scoped profile. Email coupon delivery requires verified email and consent appropriate to the message. Enrollment perks must not depend on public reviews.
4. Link only the verified member to the current session. Credit settled, eligible spend once using an idempotent ledger; exclude rejected/cancelled orders and reverse refunded spend. Do not award twice on retries or count a visit on every verification.
5. After serving/settlement show private visit feedback and the same optional Google link for every rating. Preserve the closed-session capability for feedback only; never reveal previous orders to the next party.

## Existing screens
- Header and post-order Promos use the same active offers and checkout code selection.
- WiFi includes an optional restaurant Google-review link, not a locked password.
- No additional marketing page, customer password account or forced signup.

## Acceptance tests
- Unknown/unverified phone exposes no membership data; codes expire and lock after configured attempts; cross-restaurant capability is refused.
- Signup retries create one profile/visit; consent is recorded; lookup does not enroll.
- Settlement retries award once; cancelled spend and refunds do not inflate points.
- Promo selection, 5% UAE bill VAT, cart races, staff approval and paid-table privacy remain unchanged.
- Phone and desktop checks: signup, resend, wrong code, expired code, returning lookup, opt-out, reload and email delivery.

## Current blocker
Production SMS delivery is not configured. Member verification remains unavailable rather than exposing codes or private points. Automated reward emails, settlement-ledger improvements and new-member signup ship only with that verified flow.