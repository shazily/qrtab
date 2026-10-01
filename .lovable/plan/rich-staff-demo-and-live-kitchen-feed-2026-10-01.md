# Rich staff demo and live kitchen feed

## Goal
Make every demo staff screen feel like a busy, believable restaurant, while keeping real restaurant data untouched.

## What will change
- Add a realistic demo dataset for Daily Restaurant: varied tables, party sizes, order values, popular dishes, cancellations, delays, printed tickets, staff activity, loyalty visits, and guest ratings spread across recent dates and meal periods.
- Ensure waiter, kitchen, front desk, order history, manager floor, and analytics all have enough context to demonstrate their full layouts and reports.
- Add a clearly labelled live demo feed to the kitchen screen for demo accounts. New tickets will arrive periodically, move smoothly through queued, preparing, and ready states, and remain fully tappable within the demo.
- Keep the automatic feed isolated to demo accounts and Daily Restaurant so it never creates or alters another restaurant's real orders.
- Preserve genuine guest orders alongside the simulated demo feed, with existing five-second refreshes and staff actions unchanged.

## Technical details
- Seed deterministic historical records into the existing demo restaurant using stable identifiers so the dataset can be applied safely without duplicates.
- Return a demo-account marker with authenticated staff reads, then activate the simulated kitchen feed only for demo logins.
- Build the live tickets from existing menu names and the shared order-card presentation; local demo ticket actions will not write fake records into production reports.
- Verify the demo manager analytics and kitchen screen at desktop and mobile sizes, then confirm a clean build.
