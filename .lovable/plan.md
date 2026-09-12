# Signing in, and the guest experience rebuild

## First: nobody can sign in yet

There are currently zero accounts in the system — that's why you can't get in anywhere. Sign-in itself works; there's just no one to sign in as, and there's no way yet to make the first platform-owner account.

Fix (small, do first):
- Add a one-time owner setup: if the platform has no owner yet, the first account created at `/auth` becomes the platform owner automatically. After that the door closes.
- Then, as owner, you use `/platform-admin` to onboard a restaurant — that screen already creates the restaurant, its first branch, its tables and its manager login (email + password you choose).
- The manager signs in at the same `/auth` page and lands on their own restaurant. Managers invite kitchen/waiter/cashier staff from setup, each with their own login.

So: one owner login (you), one manager login per restaurant, then staff logins created by the manager.

## What exists today vs what's new

Already working: QR → table order view, branded per restaurant, categories, variants, shared table order, chef-set pairing prompts, send to kitchen, kitchen queue, waiter floor, front-desk print/close, menu builder, branding, printable QR codes, staff invites, manager floor + basic analytics, platform admin with plans/limits.

Not there yet (this plan): guided "ask me like a waiter" ordering, taste/diet filters, time-of-day menus, learned recommendations, order status for the guest, restaurant approval before kitchen, offers after ordering, loyalty with phone + OTP, waiter name and table number in the guest header.

## Build order

### 1. Owner/manager access (fast)
First-account-becomes-owner bootstrap, clearer post-sign-in landing, and a "who am I / what can I open" panel.

### 2. Guest view redesign
- Header shows restaurant, table number, and the waiter assigned to that table.
- Recommendations move up: a chef's-pick strip right under the categories, and inline "goes well with" suggestions attached to the item you just added — not a bottom rail.
- A persistent, always-visible order summary (what's added, quantities, total) that expands into a full list instead of a thin bar.
- Cleaner typography, spacing and card treatment throughout; restaurant colours still drive the theme.

### 3. Taste-led ordering and time-of-day menus
- Quick filters: veg, non-veg, chicken, beef, seafood, light, spicy.
- Breakfast / lunch / dinner menus auto-selected by the current time, with the ability to browse the others.
- Menu builder gains meal-period and diet tags per item so any restaurant can set this up.

### 4. The virtual waiter
A short, skippable conversation on arrival: how many people, how hungry, any allergies, what they feel like. It builds a suggested order they can accept, edit or ignore. Allergy answers filter the menu for the rest of the session.

### 5. Recommendations that learn
Day one uses the restaurant's chef pairings. As orders accumulate, the engine blends in what actually gets ordered together at that restaurant, and falls back to chef pairings when data is thin. Managers keep full editing control and can see which pairings are performing.

### 6. Order flow and live status
- Restaurant setting: guest orders go straight to the kitchen, or wait for waiter/manager approval first.
- Waiter gets a pending-orders list with accept, edit, or mark item unavailable.
- Guest sees a live status: sent, accepted, preparing, ready, served, delayed, item unavailable — wording controlled by the restaurant.

### 7. After "send to kitchen"
An offers screen: dessert or drink prompt if missing, restaurant promotions, catering/events, and the free wifi details. All editable by the restaurant.

### 8. Loyalty
Sign up with phone number and a one-time code, no password. Points per visit/spend, tier and balance shown in the guest header, and a loyalty section in restaurant setup for the earn rate and rewards.

## Technical notes

New tables: `menu_item_tags` (diet/meal period), `guest_profiles` (phone, loyalty points, consent), `loyalty_events`, `restaurant_offers`, `order_events` (status history), plus `pairing_stats` for co-order counts and `restaurants.auto_send_to_kitchen`, `restaurants.wifi_ssid/password`, `table_sessions.waiter_id` and guest preference fields. Phone OTP uses the platform's built-in phone auth; the guest session stays token-gated and anonymous until they opt in. Recommendation blending runs in a server function so no menu data leaks to unauthenticated callers beyond what the token allows.

This is a lot; each numbered step ships on its own and is usable before the next starts.
