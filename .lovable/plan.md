# Animated, touch-friendly waiter and kitchen boards

## Goal
Make every live order state instantly recognizable from a distance, make newly added or removed dishes easy to notice, and make both boards comfortable on touch screens.

## What will change

### Clear animated statuses
- Give each state its own consistent colour and icon across lane headings, order cards, and dish labels.
- Add a restrained pulse to active states such as approval, queued, preparing, ready, and delayed; keep served, cancelled, delivered, and paid states still and grey.
- Keep text labels alongside colour and icons so status never depends on colour alone.
- Respect reduced-motion settings so animations stop for staff who disable motion.

### Smooth live order updates
- Compare each refreshed order with its previous contents.
- Animate newly added dishes into an existing order and briefly mark them as **New** so late additions stand out even when preparation has started.
- Smoothly collapse dishes removed by a live refresh and gently highlight an order card whose contents changed.
- Preserve stable card positions where possible while orders move between status lanes.

### Waiter completed orders
- Show delivered/served orders in a quiet grey treatment.
- Treat orders from a closed paid table as paid, show a **Paid** label, and keep them grey rather than presenting them as active work.

### Touch-screen ergonomics
- Increase important action controls and quantity controls to at least 48px, with comfortable spacing and larger icons.
- Make status lanes horizontally scrollable on tablet-sized screens instead of compressing cards.
- Avoid hover-only feedback, prevent accidental text selection on controls, and keep focus feedback for accessibility.

## Technical details
- Extend the shared staff order card and lane presentation so waiter and kitchen inherit the same state icon, colour, pulse, and update animations.
- Track prior item IDs on each board between five-second refreshes; pass added and removed item changes to the shared card without changing order data or permissions.
- Derive **Paid** from the order's closed table session because the current model records payment by closing the table, not on the order itself.
- Verify waiter and kitchen at desktop and tablet/mobile widths, including reduced motion and a clean build.
