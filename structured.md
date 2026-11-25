# TableQR — Structured Requests

Status: [x] done · [~] built, not fully verified · [ ] pending

## 1. Platform foundation
- [x] Multi-tenant SaaS: platform admin, restaurant admin, manager, waiter, kitchen, front desk, customer
- [x] Restaurant-scoped data security and role hierarchy (owner > manager > staff)
- [x] Real non-demo QA restaurant created and tested end-to-end
- [x] Demo kept separate from real restaurant features
- [ ] Publish latest changes to the live site

## 2. Menu
- [x] QR menu browsing and ordering, swipeable categories, search, meal filters
- [x] Dish popup with photo, ingredients, preparation
- [x] Category photos, fractional prices, Al Barsha menu (106 dishes)
- [x] Dish photo search and upload
- [x] AI menu import from photo/PDF
- [ ] Homepage "Create your restaurant in 30 seconds" entry

## 3. Guest ordering
- [x] Cart add/remove with instant quantity, final review, drink/dessert suggestions
- [x] Every guest order needs staff approval
- [x] Post-order screen with table and order number, "View your order"
- [x] Live order status in My orders
- [x] Paid tables start fresh for the next guests

## 4. Staff flow
- [x] Waiter approve / reject / restore / served, each with confirm popup
- [x] Cancel wrongly approved orders; kitchen flashes red 3 times with order number
- [x] Kitchen is display-only
- [x] Manager log of every waiter action
- [x] Ticket printing popup
- [ ] Physical printer test (needs restaurant hardware)

## 5. Billing
- [x] Configurable charges, 5% UAE VAT on the bill
- [x] Promo codes and discounts captured at submission

## 6. Promotions & loyalty
- [x] Promos replace Rewards on menu
- [x] Manager Promotions & Deals screen: bill discount, dish discount, buffet/set deal, new dish, events
- [x] Expiry, minimum order, target dish, code or all-diners
- [x] Loyalty promo types: points-to-cash, member exclusive, visit milestone, bonus points, welcome reward
- [x] Manager sets earning rate (X AED = X points) and redemption (X points = X AED)
- [ ] Phone verification for loyalty via WhatsApp Business (needs WhatsApp connection)
- [ ] Points redemption by verified members

## 7. Ratings & feedback (current focus)
- [x] Rating only after table is paid/closed, redesigned stars
- [x] Voice of customer themes and recommendations
- [x] Google rating comparison and opt-in daily Google sync
- [ ] Smart routing: 4–5 stars → Google review; 1–3 stars → private manager feedback
- [ ] WiFi unlock after Google review (with Skip)
- [ ] Post-order opt-in: phone/WhatsApp for survey link + next-visit voucher
- [ ] Manager feedback inbox: date, table, stars, comment
- [ ] Verify live Google reviews on published site with real listing

## 8. Delivery & integrations
- [x] Manual delivery/takeaway entry with platform badges and analytics
- [x] Integrations tab: WhatsApp, SMS, delivery platforms (request-based)
- [ ] Automatic delivery imports (needs partner approval/credentials)
- [ ] POS / payments / messaging connections

## 9. Manager tools
- [x] Analytics dashboard, AI insights, social links, Google listing settings
- [x] Live orders side-by-side waiter/kitchen boards

## 10. Communications
- [x] Email setup for notify.qrtab.dufoodie.ae
