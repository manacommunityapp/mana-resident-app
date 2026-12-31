# Mana Resident App — Google Stitch UI/UX Brief

## Product and goal

Design a responsive resident community super-app for Mana. Residents use one workspace to coordinate community life, access services, discover local commerce, manage household/property tasks, and review personal records. Use the existing React app as the product and behavior source of truth. Redesign the visual system and layouts while retaining its feature scope, route destinations, access states, and task flows.

The app is a React, TypeScript, React Router and Tailwind product using a shared Mana UI kit (shell, authentication panel, cards, buttons, badges, page headers, spinners, stat cards and profile menu). Its local stylesheet only imports Tailwind and shared tokens; page styles are mostly utility classes. Establish a coherent design system across modules rather than separate mini-app styles.

Primary user: a signed-in resident in a selected apartment community. Other states include public signed-out exploration, a signed-in user with no assigned community, multiple community memberships, and unavailable modules due to community settings or permissions. Show the current community in the shell and make workspace switching understandable in My Mana. Use local community context and rupee formatting when money appears.

## Experience principles

- Show the current section, community, page title, concise purpose, and next useful action immediately.
- Give each page one clear primary action. Keep secondary actions for filters, history, refresh, help, and related destinations.
- Organize the many feature areas into discoverable groups. Support grouped/collapsible navigation and destination search; avoid a long undifferentiated link wall.
- Make booking, payment, consent, identity, visitor, health, and property states explicit: what happened, what is pending, and what the user can do next.
- Treat empty results separately from request failure. Include a relevant next step and retry when appropriate.
- Accessible by default: keyboard operable, visible focus, semantic headings and labels, readable contrast, meaningful status text/icons, 44px touch targets, and no color-only status distinctions.

## Visual system

Create a calm, modern community-services workspace. Use a warm off-white/light neutral canvas, white surfaces, deep ink/slate text, Mana emerald for primary actions and selection, and restrained indigo for occasional secondary emphasis such as sports. Use semantic green, amber, red and blue for statuses, always paired with text and optionally an icon. Avoid full-page saturated backgrounds or a unique theme for each module.

Suggested starting tokens (follow shared Mana tokens when available): canvas #F7F8F6, surface #FFFFFF, subtle surface #F1F5F2, primary text #17211D, secondary text #64716B, border #E2E8E4, emerald #047857 with darker hover #065F46 and soft selection #ECFDF5. Use a clean sans serif, distinct page/section/card/body/metadata/numeric styles, body 14–16px, readable metadata 12–14px, an 8px spacing rhythm, 8–12px control radii, 14–18px card radii, quiet borders and subtle shadows. Use one consistent outline icon set; icons should aid scanning, not replace labels.

## Application shell and information architecture

Desktop: persistent branded left sidebar, compact top bar, constrained content width, current community context control, and profile menu (resident identity, role, community, My Mana, sign out). Sidebar has grouped links and clear active state; it can collapse. Add global destination search/command navigation because the app has many tools.

Navigation destinations represented in code:

- Workspace: Overview.
- Community: Social & Chat; Forums, Polls & Services; Visitors & Gate Passes; Move-In & Group Invites; Tracking, Wearables & Pooja; Announcements; Search & Network; Events; Sports & Tournaments; Governance & Voting; Professional Network; School & Parent Portal; School Bus; Community Academy; My Activities; Facilities; Helpdesk.
- Marketplace & Fresh: Mana Fresh; Offers & Deals; Group Buy, Bazaar & Sell; BulkBuy & Suppliers; Lifestyle & Verticals; Kitty & Circles; Wallet & Mobility; UPI Pay & History; Personal Finance & Gold; Insurance Hub; Travel, Carpool & Movies; Health Hub & Biomarkers; Doctors, Health & SOS; Wellness & Basket; Marketplace browse, Stores, Wishlist, Cart, My Orders.
- Account and bookings: My Property & NOCs; Household & Daily Help; AI Concierge Chat; mKit Calculators; Split Bills, EV & AI; KYC verification; Jobs & Skill Passport; My bookings; My analytics; My Mana.

Mobile: compact top bar and bottom bar for a few high-frequency destinations (Home, Community, Services/Explore, Marketplace, Account), plus a full navigation sheet for everything else. Do not cram all modules into bottom navigation. Use responsive columns and preserve comfortable content widths.

## Screen inventory and UX requirements

### Entry, access and account

- Sign-in: branded resident workspace entry, accessible form, loading/validation feedback, session-expired notice, and public Explore link.
- Session checking/error: centered progress and plain verification failure with retry.
- Choose a community: list actual memberships by clear names, select and open.
- Unassigned account: standalone My Mana with profile and available personal features; explain missing community assignment without looking like an app failure.
- Restricted module: consistent unavailable state with reason (community module/account permission) and a useful route back or discovery path. Do not imply blocked actions are available.
- Public Explore: public activity/listing search, results and detail, signed-out context and sign-in transition; no-result and unavailable-item states.

### Overview / resident home

Personalized welcome and active community. Show a few useful summary values (workspace, community, upcoming events, available facilities), high-value shortcuts such as Health Hub and Sports, and compact upcoming event/facility lists with date, location/category and status. Link to full directories. Include loading, independently failed panels, empty panels and refresh. Prioritize tasks over generic KPI clutter.

### Community and shared services

- Social & Chat: community feed, groups, conversations and post composer; useful empty states.
- Forums, Polls & Services: forum feed/create form, polls, surveys and partner kitchens/services. Use section tabs with counts/status.
- Visitors, Parcels, Gate Passes & Child Exit: visitor records, whitelist, parcel tracking, amenity invites and child exit requests. Distinguish expected, awaiting approval, checked in/out, and action needed. Child exit dashboard may be role-based.
- Move-In / Move-Out & Group Invites: request history, status, create/review invite and invite detail.
- Tracking, Wearables, Pooja & Housie: service booking tracking, wearable providers, pooja registration and housie room; use clear sub-tabs.
- Announcements: readable notices with priority/date/source and detail.
- Search & Inter-Community Discovery: search/filter partner communities and results; no partner communities/no matches.
- Events and live stream: directory with category/date/location, detail and eligible free registration; event context and embedded player for live event. Registration history is in My Activities. Show paid/registration eligibility accurately.
- Sports & Tournaments: tournaments/signups, courts, training, trainers, fan picks, challenges, rankings, player profile/badges and live matches. Use URL-backed section tabs and mobile-readable rankings.
- Governance & Voting: proposals, ballots, meetings, bylaws, committees. Emphasize deadlines and open/submitted/closed states; explain voting and confirmation.
- Professional Network / CPN: feed, referral jobs, mentors, profiles and bookings; filters and scannable profile cards.
- School & Parent Portal and School Bus: linked children, school/parent information and bus tracking. Keep child/route details private and legible.
- Community Academy: courses, my learning, teaching and progress; module can be unavailable.
- My Activities: resident event registrations, dates, registration/payment status and eligible payment recovery.
- Facilities: directory with type, location, availability and entry to booking.
- My Facility Bookings: history, slots when allowed, booking requests, resident-owned cancellation and fee/payment/refund/approval states. Highlight next booking and make time/facility/status/action clear.
- Helpdesk: create ticket and track resident-owned tickets with category, status, date and latest update.

### Marketplace, food and commerce

- Marketplace browse: searchable listing grid, category/price/seller filters, sort and pagination. Show image, title, price, seller, location and save action. Filter/search/sort/page state is reflected in URL; applying filters resets to first page. Include loading, empty and failure states.
- Listing detail: image gallery, summary, seller/store, price, availability, wishlist and add-to-cart.
- Stores directory and store profile: seller cards and listings; empty/unavailable states.
- Cart: item rows, quantity/remove, coupon, totals, checkout and validation/payment states. Wishlist and My Orders show saved items and paginated buyer history; distinguish empty from failed reads, support retry/refresh.
- Marketplace Hub / Group Buying / Bazaar / Sell / Donations / Lost & Found: listing creation/management, donation history, lost-item reports, group-buy pools and bazaar events. Clear forms, statuses, and empty states. Auction areas may be unavailable.
- Mana Fresh: products, subscriptions, orders, imagery, delivery/availability, cadence and order states.
- Offers, Deals & Rewards: offers, claims, demand pools, loyalty; show eligibility, expiry, redemption and value/points.
- BulkBuy & Suppliers: procurement pools and local suppliers; target, progress, deadline and join action.
- Lifestyle & Verticals: jewellery, interior designers, home chefs, recipes, dining, catering, pets and vehicle care. Use curated category cards and useful provider details.
- Kitty & Circles: memberships, invitations and social events.
- Wellness & Basket: meal plans, basket, weekly menu, tracker, food journal, water and challenges. Keep health summaries calm and private.

### Money, identity, home and personal services

- Wallet & Mobility: balances/transactions, rides and vouchers. Make amounts, dates, status and source clear.
- UPI Payments: payment actions/history and success/pending/failed states.
- Personal Finance & Gold: goals, holdings, loan offers and finance tools. Use neutral, transparent amounts and status; no speculative/guaranteed claims.
- Insurance Hub: products, group cover, claims assistance and insurer-consent status.
- Travel, Carpool, Movies & Experiences: carpools, rides, trips, movies and experiences with date/location and booking state.
- Health Hub & Biomarkers: health records, lab report extraction, biomarker trends, medicines, care journeys, consented AI, data sharing and access log. Use a privacy-forward layout; separate records/actions; explain consent scope. Distinguish empty, extraction pending and no biomarker states.
- Doctors, Health & SOS: doctors, visits, pharmacy orders and emergency SOS. SOS must be unmistakable and its destination/action clear, not styled as an ordinary button.
- Household & Daily Help: vehicles, linked staff, attendance and gate check-ins with status and quick tasks.
- Property & NOCs: property records, NOC workflows, updates and documents. Use secure document/status treatment.
- Split Bills, EV & Assistant: bill splitting, EV charging and resident utilities.
- AI Concierge Chat: assistant identity, suggested service prompts and message states. Do not imply actions are complete before confirmed.
- mKit: calculator/tool collection; explain inputs, units and results.
- KYC & Identity Verification: progress, required documents/actions and privacy reassurance; distinguish pending/verified/rejected/action needed.
- Jobs & Skill Passport: workforce network, skill profiles, jobs and discovery.
- My Analytics: personal module analytics with date/filter context, chart legends and accessible table alternatives.
- My Mana/settings: profile edit (name, gender, residence, bio), switching among actual memberships, notification preferences, privacy and personal data. Separate editable profile from sensitive settings.

## Reusable page patterns

Create shared patterns for: page heading with concise explanation and primary action; breadcrumbs only when useful; search/filter toolbar with labeled controls, applied-filter chips, reset and mobile drawer; URL-backed accessible tabs; summary cards and content groups (do not wrap every row in a card); compact divided lists; standardized status chips; sortable/paginated lists with mobile stacked record layout; labeled form fields with hint/validation/busy/success states; confirmation dialogs for consequential actions; empty states with a direct next step; error states with safe retry and preserved input; and unavailable states with explanation and alternate destination.

## Responsive behavior

- Desktop: persistent sidebar, summary grids of 2–4 columns, readable content lists.
- Tablet: collapsible sidebar, useful two-column layouts and wrapping filters.
- Mobile: one-column flow, compact sticky header, bottom navigation for top destinations, full navigation sheet, filter drawer, full-width primary actions and large targets. Convert dense tables to stacked records without hiding labels/actions. Avoid horizontal overflow and hover-only behavior. Keep dialogs in the viewport, forms usable with mobile keyboards, and respect safe areas/focus.

## Prototype states

Show initial loading/skeleton, refresh, populated, empty, request error/retry, permission unavailable, pending approval, success confirmation, validation error, disabled action and mobile layouts where relevant. Some actions depend on enabled community modules and account permissions. Marketplace filters/search/sort/page persist in URL; section tabs/routes remain recognizable.

## Suggested Stitch output

First create a cohesive desktop/mobile system and representative screens: (1) signed-in shell + Overview, (2) community navigation and Visitors or Bookings, (3) Events directory/detail/registration state, (4) Marketplace browse/detail/cart/orders, (5) privacy-forward Health Hub overview, (6) My Mana account/settings, (7) signed-out Public Explore, and (8) unavailable/empty/loading/error states. Then apply the system and patterns to the complete inventory above. Make all modules feel like one Mana resident product.

## Constraints

Preserve product scope, destinations, access control, role-sensitive visibility, community selection, loading/error behavior, payment/booking history, and privacy/consent meaning. Do not invent backend data or promise unavailable workflows. Use clearly fictional sample content, never real personal/health data. Favor clear hierarchy and responsive usability over decoration.

## Exact route reference

Every route below belongs to the redesign scope. Several URLs share one page component with a preselected tab; preserve the URL distinction and selected section. Entries marked index or wildcard are routing fallbacks.

| URL | Page family / behavior |
|---|---|
| /visitors | ResidentVisitorsAccessPage |
| /move-requests | ResidentMoveAndGroupInvitesPage |
| /visitors/group-invites | ResidentMoveAndGroupInvitesPage |
| /visitors/group-invite | ResidentMoveAndGroupInvitesPage |
| /services/track | ResidentExtrasPage |
| /services/track/:id | ResidentExtrasPage |
| /wearables | ResidentExtrasPage |
| /connected-health | ResidentExtrasPage |
| /pooja | ResidentExtrasPage |
| /housie | ResidentExtrasPage |
| /kitty-party/housie | ResidentExtrasPage |
| /events/registration | ResidentVisitorsAccessPage |
| /events/schedule | ResidentVisitorsAccessPage |
| /amenity-access | ResidentVisitorsAccessPage |
| /community-hub | ResidentCommunityExtPage |
| /insurance | ResidentInsuranceHubPage |
| /upi-payments | ResidentPaymentsAiPage |
| /ai-chat | ResidentPaymentsAiPage |
| /mkit | ResidentPaymentsAiPage |
| /household | ResidentHouseholdDailyHelpPage |
| /daily-help | ResidentHouseholdDailyHelpPage |
| /personal-finance | ResidentPersonalFinancePage |
| /travel | ResidentTravelHubPage |
| /health | ResidentHealthHubPage |
| /health-safety | ResidentHealthSafetyPage |
| /group-buying | ResidentMarketplaceExtPage |
| /bazaar | ResidentMarketplaceExtPage |
| / | ResidentOverviewPage |
| /social | ResidentSocialPage |
| /notices | ResidentNoticesPage |
| /deals | ResidentDealsPage |
| /offers | ResidentDealsPage |
| /my-claims | ResidentDealsPage |
| /deals/claims | ResidentDealsPage |
| /deals/demand | ResidentDealsPage |
| /deals/loyalty | ResidentDealsPage |
| /fresh | ResidentFreshPage |
| /discover | ResidentSearchDiscoveryPage |
| /kyc | ResidentKycPage |
| /property | ResidentPropertyPage |
| /resident-tools | ResidentServicesHubPage |
| /events | canViewEvents |
| /events/live/:eventId | canViewEvents |
| /facilities | canViewFacilities |
| /bookings | canViewBookings |
| /helpdesk | canViewHelpdesk |
| /activities | canViewActivities |
| /analytics | ResidentAnalyticsPage |
| /analytics/:module | ResidentAnalyticsPage |
| /analytics/:module/:page | ResidentAnalyticsPage |
| /my-mana | ResidentAccountPage |
| /settings/notifications | ResidentAccountPage |
| /privacy | ResidentAccountPage |
| /privacy-settings | ResidentAccountPage |
| /my-data | ResidentAccountPage |
| /my-access | Navigate |
| /workforce | ResidentWorkforcePage |
| /procurement | ResidentProcurementPage |
| /jewellery | ResidentVerticalsPage |
| /interiors | ResidentVerticalsPage |
| /food | ResidentVerticalsPage |
| /food/home-chefs | ResidentVerticalsPage |
| /food/recipes | ResidentVerticalsPage |
| /food/dining | ResidentVerticalsPage |
| /food/catering | ResidentVerticalsPage |
| /pets | ResidentVerticalsPage |
| /vehicle-care | ResidentVerticalsPage |
| /kitty-party | ResidentCirclesPage |
| /wallet | ResidentMoneyMobilityPage |
| /mobility | ResidentMoneyMobilityPage |
| /vouchers | ResidentMoneyMobilityPage |
| /wellness | ResidentWellnessPage |
| /wellness/tracker | ResidentWellnessPage |
| /wellness/food-journal | ResidentWellnessPage |
| /wellness/water | ResidentWellnessPage |
| /wellness/challenges | ResidentWellnessPage |
| /wellness-basket | ResidentWellnessPage |
| /sports | ResidentSportsPage |
| /sports/tournaments | ResidentSportsPage |
| /sports/sessions | ResidentSportsPage |
| /sports/schedule | ResidentSportsPage |
| /sports/trainers | ResidentSportsPage |
| /sports/fan-picks | ResidentSportsPage |
| /sports/challenges | ResidentSportsPage |
| /sports/rankings | ResidentSportsPage |
| /sports/my-sports | ResidentSportsPage |
| /sports/live | ResidentSportsPage |
| /governance | ResidentGovernancePage |
| /governance/voting | ResidentGovernancePage |
| /governance/meetings | ResidentGovernancePage |
| /governance/bylaws | ResidentGovernancePage |
| /cpn | ResidentCpnPage |
| /cpn/jobs | ResidentCpnPage |
| /cpn/mentors | ResidentCpnPage |
| /cpn/profile | ResidentCpnPage |
| /academy | canViewAcademy |
| /education | ResidentEducationPage |
| /school-bus | ResidentEducationPage |
| /academy/my-learning | canViewAcademy |
| /academy/teaching | canViewAcademy |
| /marketplace | MarketplaceRouteGate |
| stores | StoresPage |
| store/:sellerId | StorePage |
| wishlist | WishlistPage |
| orders | OrdersPage |
| cart | CartPage |
| sell | ResidentMarketplaceExtPage |
| create | ResidentMarketplaceExtPage |
| my-listings | ResidentMarketplaceExtPage |
| donations | ResidentMarketplaceExtPage |
| lost-found | ResidentMarketplaceExtPage |
| group-orders | ResidentMarketplaceExtPage |
| :listingId | ListingDetailPage |
| * | Card |
