# Mana Resident App

Resident web portal foundation built with React, TypeScript, and Vite.

## Implemented marketplace slice

- Shared cookie-based Mana sign-in, session restoration, community selection, and resident access checks.
- Listing browse, search, category and price filters, sorting, listing details, wishlist, cart, coupon validation, and checkout. Search, category, price range, and sort are preserved in the URL.
- Paginated buyer order history at `/marketplace/orders`.
- Seller stores at `/marketplace/store/:sellerId` and the Stores directory at `/marketplace/stores`. The directory groups sellers from the latest 50 listings. Seller messaging is pending.
- Marketplace browse preserves the zero-based `page` and optional `sellerId` filter in its URL alongside search, category, prices and sort. Applying filters resets pagination. Invalid page, seller, price and sort values are normalized before requests.
- Legacy `/marketplace?tab=cart` and `/marketplace?tab=orders` links redirect to their extracted routes.
- Home dashboard with upcoming events and facilities from the active community.
- Community event directory at `/events` with free event registration and registration history; paid sign-up remains in the event payment workflow. Facility directory at `/facilities`.
- Paginated booking history, resident-owned cancellation, and free-facility booking requests at `/bookings`; paid resources use configured hosted checkout when available, and the backend applies availability, approval, fee, and refund rules.
- `/helpdesk` ticket creation and paginated resident-owned request tracking.
- `/activities` personal event-registration history, loaded for the authenticated account, with hosted payment recovery for existing eligible confirmed event registrations.
- `/my-mana` self-profile updates for name, gender, residence and bio, plus community workspace switching limited to memberships returned for the signed-in account.

### Legacy URL compatibility

| Previous URL | Resident destination | Handling |
| --- | --- | --- |
| `/marketplace?tab=cart` | `/marketplace/cart` | Preserves unrelated query values and fragment |
| `/marketplace?tab=orders` | `/marketplace/orders` | Preserves unrelated query values and fragment |
| `/marketplace?tab=vendors` | `/marketplace/stores` | Preserves unrelated query values and fragment |

Known but unextracted paths such as `/events/registration`, `/events/schedule`,
`/amenity-access`, `/marketplace/sell`, `/marketplace/create`, and
`/marketplace/donations` get an explicit unavailable state. They are not
redirected to a different workflow. The route mapping is covered by
`pnpm run test:routes` in portal CI.

Order history uses `GET /api/marketplace/orders/purchases`, which is scoped by the authenticated buyer and selected community. The home dashboard and community directories use resident-authorized upcoming-event and facility list endpoints that derive the community from the signed-in user. Helpdesk requests use the authenticated user's ticket endpoints; the backend checks the `Create Ticket` authority on submission. `/activities` uses the authenticated user's own registrations endpoint. Free event registration and free facility booking requests are implemented; paid event registration, booking rescheduling, and seller-side order management remain future work.

## Local development

The app depends on shared `@manacommunityapp/*` packages. Install and link those from the Mana workspace or private package registry before running `npm run dev` or `npm run build`. The standalone dependencies are not installed in this checkout yet. Set `VITE_API_BASE_URL` in `.env.local` to the API base URL.

- Facility bookings include community-scoped schedule availability for permitted residents. Selecting an offered daytime slot fills the booking times; the backend makes the final availability decision. Slot display contains time and availability only.

- Paid facility checkout uses the unified payment SDK, community-configured Cashfree or Razorpay hosted checkout, server-calculated order amounts and verified payment status. Pay-later reservations are offered only when the facility permits them. Set VITE_CASHFREE_MODE to sandbox or production for the deployment's configured Cashfree account. Hosted gateway domain registration and sandbox smoke verification are required before production rollout.

Existing confirmed event reservations with an initiated, positive fee can use the shared hosted checkout against the registration ID. Pending manual-payment reviews and specialised sub-activities remain with their existing workflows. New paid sign-up requires a separate reservation and payment lifecycle.

Resident event, registration history, facilities, bookings and helpdesk routes require their community module and route permission before loading data. The overview requests only enabled modules. Event registration and new helpdesk requests additionally require their action permissions.

Order history distinguishes failed reads from a successful empty list. Refresh and Retry keep the selected page and discard obsolete responses after navigating or retrying. Pagination is hidden while loading or after a failed request.
