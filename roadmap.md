# Manager demo improvements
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
- [ ] Create a clearly labelled non-demo QA restaurant through normal onboarding.
- [ ] Verify real ordering, approval, preparation, printing, serving, closing and refresh persistence.
- [ ] Verify guest feedback submission, manager readback and fresh/cached AI reports end to end for the non-demo restaurant.
- [ ] Verify owner, manager, operational and multi-role permissions and cross-restaurant denial; fix failures.
- [ ] Report remaining external integration limits separately from verified restaurant functionality.