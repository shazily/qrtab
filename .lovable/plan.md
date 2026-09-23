# Large waiter and kitchen order screens

## Goal
Replace the small table-first views with large, order-first boards that staff can read and operate quickly on phones, tablets, and wall-mounted kitchen screens.

## What will change

### Waiter screen
- Put orders at the centre of the screen, with a large order number, table number, elapsed time, item count, and full dish details.
- Separate orders into clear states: **Needs approval**, **Preparing**, **Ready to serve**, **Served**, **Delayed**, and **Cancelled**.
- Keep large actions on each order: send to kitchen, mark delayed, cancel/not available, and mark ready dishes served.
- Retain “Take order”, but move the table overview below the live order board so urgent work is always first.
- Show printed-ticket state where relevant.

### Kitchen screen
- Turn each accepted order into a large ticket with order number, table number, time waiting, and every dish/variant/quantity.
- Group tickets into **Queued**, **Preparing**, and **Ready** lanes.
- Use large dish-level controls so kitchen staff can start or finish individual dishes without opening another screen.
- Keep cancelled/unavailable orders off the active kitchen board and make empty/loading/error states unmistakable.

### Shared status presentation
- Add one reusable staff order-card component so waiter and kitchen use the same order numbering, status labels, colours, timing, and item layout.
- Derive a stable human-readable order number from each order ID without changing historical database records.
- Treat the existing “not available” decision as the customer-facing cancelled state; preserve the audit trail and responsible staff member.
- Refresh automatically and keep all existing permissions: waiters approve/serve; kitchen advances preparation; managers retain both abilities.

## Technical details
- Extend the floor view models to expose order-level records rather than flattening everything into a table only.
- Reuse the existing protected staff functions and event logging; adjust the decision log to include the acting staff member consistently.
- Use the existing semantic design tokens, Button component, and Lucide icons.
- Add complete route metadata fields where currently missing.
- Verify the waiter and kitchen screens with live Al Barsha data at desktop and mobile widths, including status actions and a clean build.
