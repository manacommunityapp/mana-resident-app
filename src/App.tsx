import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router';
import { type AccessSubject, evaluatePortalAccess, hasAnyRole, RESIDENT_MARKETPLACE_ACCESS_RULE } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAuthApi, createNodApi, listPortalNodModules, ManaApiError, NOD_PORTAL_PROFILES, resolveNodModuleContext, type CommunityRoleContext, type StoredUser } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, NodModuleDrawerButton, PageHeader, Spinner } from '@manacommunityapp/ui-kit';

const nodApi = createNodApi({ portal: 'resident' });
const nodProfile = NOD_PORTAL_PROFILES.resident;
const nodModules = [...listPortalNodModules('resident')];
import { api, onUnauthorized } from './lib/api';
import { CartProvider } from './features/marketplace/CartContext';
import CartPage from './features/marketplace/CartPage';
import WishlistPage from './features/marketplace/WishlistPage';
import MarketplacePage from './features/marketplace/MarketplacePage';
import StoresPage from './features/marketplace/StoresPage';
import StorePage from './features/marketplace/StorePage';
import ListingDetailPage from './features/marketplace/ListingDetailPage';
import OrdersPage from './features/marketplace/OrdersPage';
import ResidentOverviewPage from './ResidentOverviewPage';
import ResidentCommunityPage from './ResidentCommunityPage';
import EventLiveStreamPage from './EventLiveStreamPage';
import ResidentBookingsPage from './ResidentBookingsPage';
import ResidentHelpdeskPage from './ResidentHelpdeskPage';
import ResidentActivitiesPage from './ResidentActivitiesPage';
import ResidentAccountPage from './ResidentAccountPage';
import StandaloneMyManaHub from './StandaloneMyManaHub';
import PublicExplorePortal, { isPublicExplorePath } from './PublicExplorePortal';
import ResidentAnalyticsPage from './ResidentAnalyticsPage';
import ResidentWorkforcePage from './ResidentWorkforcePage';
import ResidentSocialPage from './ResidentSocialPage';
import ResidentChatPage from './ResidentChatPage';
import ResidentCalendarPage from './ResidentCalendarPage';
import ResidentNoticesPage from './ResidentNoticesPage';
import ResidentDuesPage from './ResidentDuesPage';
import ResidentFreshPage from './ResidentFreshPage';
import ResidentSearchDiscoveryPage from './ResidentSearchDiscoveryPage';
import ResidentKycPage from './ResidentKycPage';
import ResidentPropertyPage from './ResidentPropertyPage';
import ResidentServicesHubPage from './ResidentServicesHubPage';
import ResidentProcurementPage from './ResidentProcurementPage';
import ResidentVerticalsPage from './ResidentVerticalsPage';
import ResidentCirclesPage from './ResidentCirclesPage';
import ResidentMoneyMobilityPage from './ResidentMoneyMobilityPage';
import ResidentWellnessPage from './ResidentWellnessPage';
import ResidentAcademyPage from './ResidentAcademyPage';
import ResidentSportsPage, { type SportsTab } from './ResidentSportsPage';
import ResidentGovernancePage, { type GovernanceTab } from './ResidentGovernancePage';
import ResidentCpnPage, { type CpnTab } from './ResidentCpnPage';
import ResidentDealsPage, { type DealsTab } from './ResidentDealsPage';
import ResidentEducationPage from './ResidentEducationPage';
import ResidentMarketplaceExtPage from './features/resident/ResidentMarketplaceExtPage';
import ResidentVisitorsAccessPage from './features/resident/ResidentVisitorsAccessPage';
import ResidentMoveAndGroupInvitesPage from './features/resident/ResidentMoveAndGroupInvitesPage';
import ResidentExtrasPage from './features/resident/ResidentExtrasPage';
import ResidentPersonalFinancePage from './features/resident/ResidentPersonalFinancePage';
import ResidentTravelHubPage from './features/resident/ResidentTravelHubPage';
import ResidentHealthSafetyPage from './features/resident/ResidentHealthSafetyPage';
import ResidentHealthHubPage from './ResidentHealthHubPage';
import ResidentCommunityExtPage from './features/resident/ResidentCommunityExtPage';
import ResidentInsuranceHubPage from './features/resident/ResidentInsuranceHubPage';
import ResidentPaymentsAiPage from './features/resident/ResidentPaymentsAiPage';
import ResidentHouseholdDailyHelpPage from './features/resident/ResidentHouseholdDailyHelpPage';
import ResidentShell from './components/ResidentShell';
import ResidentUserMenu from './components/ResidentUserMenu';
import ResidentAuthPage from './components/ResidentAuthPage';
import MobileBottomNav, { resolveMobileBottomGroup } from './components/MobileBottomNav';
import { resolveResidentLegacyUrl } from './lib/legacy-routes';
import './index.css';

const auth = createAuthApi(api);

type Session =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'community-choice'; user: StoredUser; communities: CommunityRoleContext[] }
  | { status: 'unassigned'; user: StoredUser }
  | { status: 'ready'; user: StoredUser }
  | { status: 'error'; message: string };

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function MarketplaceRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="resident"
      subject={user}
      rule={RESIDENT_MARKETPLACE_ACCESS_RULE}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying marketplace access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Marketplace unavailable" description={decision.message} /></CardContent></Card>}
    >
      <CartProvider userId={user.userId} communityId={user.communityId ?? 0}>
        <Outlet />
      </CartProvider>
    </PortalAccessProvider>
  );
}

function MarketplaceIndex() {
  const location = useLocation();
  const legacyTarget = resolveResidentLegacyUrl(location.pathname, location.search, location.hash);
  if (legacyTarget) return <Navigate to={legacyTarget} replace />;
  return <MarketplacePage />;
}

function featureAllowed(user: StoredUser, modules: string[], permissions: string[]) {
  return evaluatePortalAccess('resident', user, {
    portal: 'resident',
    description: 'Resident community feature',
    requireCommunity: true,
    anyModules: modules,
    anyPermissions: permissions,
    anyRoles: ['SUPER_ADMIN'],
    allowSuperAdmin: false,
  }).allowed;
}

function FeatureUnavailable({ title }: { title: string }) {
  const navigate = useNavigate();
  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <Badge variant="outline">Module disabled</Badge>
        <PageHeader
          title={`${title} is unavailable`}
          description="This community module or required account permission is not enabled for your current residence."
        />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate('/')}>Back to Overview</Button>
          <Button variant="outline" onClick={() => navigate('/my-mana')}>Open My Mana</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ResidentWorkspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const activeItemId = location.pathname.startsWith('/marketplace/orders')
    ? 'marketplace-orders'
    : location.pathname.startsWith('/marketplace/stores')
      ? 'marketplace-stores'
      : location.pathname.startsWith('/marketplace/cart')
      ? 'marketplace-cart'
      : location.pathname.startsWith('/marketplace/wishlist')
      ? 'marketplace-wishlist'
      : location.pathname.startsWith('/marketplace/sell') || location.pathname.startsWith('/marketplace/create') || location.pathname.startsWith('/marketplace/my-listings') || location.pathname.startsWith('/marketplace/donations') || location.pathname.startsWith('/marketplace/lost-found') || location.pathname.startsWith('/marketplace/group-orders') || location.pathname === '/group-buying' || location.pathname === '/bazaar'
        ? 'marketplace-hub'
      : location.pathname.startsWith('/marketplace')
        ? 'marketplace-browse'
        : location.pathname === '/events' || location.pathname.startsWith('/events/live/')
          ? 'events'
          : location.pathname === '/visitors' || location.pathname === '/amenity-access' || location.pathname === '/events/registration' || location.pathname === '/events/schedule'
            ? 'visitors-access'
          : location.pathname === '/move-requests' || location.pathname === '/visitors/group-invites' || location.pathname === '/visitors/group-invite'
            ? 'move-group-invites'
          : location.pathname.startsWith('/services/track') || location.pathname === '/wearables' || location.pathname === '/connected-health' || location.pathname === '/pooja' || location.pathname === '/housie' || location.pathname === '/kitty-party/housie'
            ? 'resident-extras'
          : location.pathname === '/community-hub'
            ? 'community-hub'
          : location.pathname === '/facilities'
            ? 'facilities'
          : location.pathname === '/bookings'
            ? 'bookings'
            : location.pathname === '/helpdesk'
              ? 'helpdesk'
              : location.pathname === '/social'
                ? 'social'
              : location.pathname === '/chat' || location.pathname.startsWith('/chat/')
                ? 'chat'
              : location.pathname === '/calendar' || location.pathname.startsWith('/calendar/')
                ? 'calendar'
              : location.pathname === '/notices'
                ? 'notices'
              : location.pathname === '/fresh'
                ? 'fresh'
              : location.pathname === '/discover'
                ? 'discover'
              : location.pathname === '/kyc'
                ? 'kyc'
              : location.pathname === '/property'
                ? 'property'
              : location.pathname === '/resident-tools'
                ? 'resident-tools'
              : location.pathname === '/activities'
                ? 'activities'
              : location.pathname === '/my-mana' || location.pathname === '/settings/notifications' || location.pathname === '/privacy' || location.pathname === '/privacy-settings' || location.pathname === '/my-data'
                ? 'my-mana'
              : location.pathname === '/workforce'
                ? 'workforce'
              : location.pathname === '/procurement'
                ? 'procurement'
              : location.pathname === '/jewellery' || location.pathname === '/interiors' || location.pathname === '/food' || location.pathname === '/pets' || location.pathname === '/vehicle-care'
                ? 'verticals'
              : location.pathname === '/kitty-party'
                ? 'kitty-party'
              : location.pathname === '/personal-finance'
                ? 'personal-finance'
              : location.pathname === '/travel'
                ? 'travel-hub'
              : location.pathname === '/health'
                ? 'health-hub'
              : location.pathname === '/health-safety'
                ? 'health-safety'
              : location.pathname === '/wallet' || location.pathname === '/mobility' || location.pathname === '/vouchers'
                ? 'money-mobility'
              : location.pathname === '/society-dues'
                ? 'society-dues'
              : location.pathname === '/upi-payments'
                ? 'upi-payments'
              : location.pathname === '/ai-chat'
                ? 'ai-chat'
              : location.pathname === '/mkit'
                ? 'mkit'
              : location.pathname === '/insurance'
                ? 'insurance'
              : location.pathname === '/household' || location.pathname === '/daily-help'
                ? 'household'
              : location.pathname === '/wellness' || location.pathname === '/wellness-basket'
                ? 'wellness'
              : location.pathname === '/sports' || location.pathname.startsWith('/sports/')
                ? 'sports-tournaments'
              : location.pathname === '/governance' || location.pathname.startsWith('/governance/')
                ? 'governance'
              : location.pathname === '/cpn' || location.pathname.startsWith('/cpn/')
                ? 'cpn'
              : location.pathname === '/deals' || location.pathname.startsWith('/deals/') || location.pathname === '/offers' || location.pathname === '/my-claims'
                ? 'deals'
              : location.pathname.startsWith('/academy')
                ? 'academy'
              : location.pathname === '/school-bus'
                ? 'school-bus'
              : location.pathname.startsWith('/education')
                ? 'education'
              : (location.pathname === '/analytics' || location.pathname.startsWith('/analytics/'))
                ? 'analytics'
            : 'overview';
  const platformAdmin = hasAnyRole(user.role, user.roles, ['SUPER_ADMIN']);
  const canViewChildExitDashboard = hasAnyRole(user.role, user.roles, ['ADMIN', 'SOCIETY_ADMIN', 'SECURITY', 'GUARD', 'SUPER_ADMIN']);
  const canViewPantry = platformAdmin || (user.permissions?.includes('View Food Pantry') ?? false);
  const canViewMarketplace = evaluatePortalAccess('resident', user, RESIDENT_MARKETPLACE_ACCESS_RULE).allowed;
  const eventModules = ['EVENTS', 'CALENDAR'];
  const bookingModules = ['BOOKINGS', 'AMENITY_MGMT', 'FACILITIES'];
  const canViewAcademy = evaluatePortalAccess('resident', user, {
    portal: 'resident',
    description: 'Community Academy',
    requireCommunity: true,
    anyModules: ['ACADEMY', 'LEARNING'],
    allowAnyAuthenticated: true,
    anyRoles: ['SUPER_ADMIN'],
    allowSuperAdmin: false,
    allowSuperAdminWithoutCommunity: true,
  }).allowed;
  const canViewEvents = featureAllowed(user, eventModules, ['View Events', 'View Event Dashboard', 'View Event Admin Dashboard', 'View Event User Dashboard', 'View Event Schedule']);
  const canRegister = canViewEvents && (platformAdmin || (user.permissions?.includes('Register Event') ?? false));
  const canViewActivities = featureAllowed(user, eventModules, ['View Events', 'View Event Registration', 'View Event Registrations', 'Register Event']);
  const canViewFacilities = featureAllowed(user, bookingModules, ['View Resource Booking', 'View Amenities']);
  const canViewBookings = featureAllowed(user, bookingModules, ['View Resource Booking']);
  const canBook = canViewBookings && (platformAdmin || (user.permissions?.some((permission) => ['Book Amenity', 'View Resource Booking', 'View Amenities'].includes(permission)) ?? false));
  const canViewHelpdesk = featureAllowed(user, ['HELPDESK', 'HELPDESK_MGMT'], ['View Tickets']);
  const canCreateTicket = canViewHelpdesk && (platformAdmin || (user.permissions?.includes('Create Ticket') ?? false));
  const canManageEvents = platformAdmin || hasAnyRole(user.role, user.roles, ['ADMIN', 'COMMUNITY_ADMIN', 'EVENT_ADMIN', 'EVENTS_ADMIN'])
    || (user.permissions?.some((permission) => ['Create Event', 'Create/Edit Event Schedule', 'Manage Event Dashboard'].includes(permission)) ?? false);
  const canManageSports = platformAdmin || hasAnyRole(user.role, user.roles, ['ADMIN', 'COMMUNITY_ADMIN', 'SPORTS_ADMIN'])
    || (user.permissions?.includes('Create/Edit Sports Main') ?? false);

  const navGroups = [
    { id: 'workspace', title: 'Workspace', items: [{ id: 'overview', label: 'Overview', href: '/' }] },
    { id: 'community', title: 'Community', items: [
      { id: 'social', label: 'Social & Chat', href: '/social' },
      { id: 'chat', label: 'Messages & Chat', href: '/chat' },
      { id: 'calendar', label: 'Calendar & Schedule', href: '/calendar' },
      { id: 'community-hub', label: 'Forums, Polls & Services', href: '/community-hub' },
      { id: 'visitors-access', label: 'Visitors & Gate Passes', href: '/visitors' },
      { id: 'move-group-invites', label: 'Move-In & Group Invites', href: '/move-requests' },
      { id: 'resident-extras', label: 'Tracking, Wearables & Pooja', href: '/services/track' },
      { id: 'notices', label: 'Announcements', href: '/notices' },
      { id: 'discover', label: 'Search & Network', href: '/discover' },
      { id: 'events', label: 'Events', href: '/events', disabled: !canViewEvents },
      { id: 'sports-tournaments', label: 'Sports & Tournaments', href: '/sports' },
      { id: 'governance', label: 'Governance & Voting', href: '/governance' },
      { id: 'cpn', label: 'Professional Network', href: '/cpn' },
      { id: 'education', label: 'School & Parent Portal', href: '/education' },
      { id: 'school-bus', label: 'School Bus', href: '/school-bus' },
      { id: 'academy', label: 'Community Academy', href: '/academy', disabled: !canViewAcademy },
      { id: 'activities', label: 'My activities', href: '/activities', disabled: !canViewActivities },
      { id: 'facilities', label: 'Facilities', href: '/facilities', disabled: !canViewFacilities },
      { id: 'helpdesk', label: 'Helpdesk', href: '/helpdesk', disabled: !canViewHelpdesk },
    ] },
    { id: 'marketplace', title: 'Marketplace & Fresh', items: [
      { id: 'fresh', label: 'Mana Fresh', href: '/fresh' },
      { id: 'deals', label: 'Offers & Deals', href: '/deals' },
      { id: 'marketplace-hub', label: 'Group Buy, Bazaar & Sell', href: '/group-buying' },
      { id: 'procurement', label: 'BulkBuy & Suppliers', href: '/procurement' },
      { id: 'verticals', label: 'Lifestyle & Verticals', href: '/jewellery' },
      { id: 'kitty-party', label: 'Kitty & Circles', href: '/kitty-party' },
      { id: 'money-mobility', label: 'Wallet & Mobility', href: '/wallet' },
      { id: 'society-dues', label: 'Society dues', href: '/society-dues' },
      { id: 'upi-payments', label: 'UPI Pay & History', href: '/upi-payments' },
      { id: 'personal-finance', label: 'Personal Finance & Gold', href: '/personal-finance' },
      { id: 'insurance', label: 'Insurance Hub', href: '/insurance' },
      { id: 'travel-hub', label: 'Travel, Carpool & Movies', href: '/travel' },
      { id: 'health-hub', label: 'Health Hub & Biomarkers', href: '/health' },
      { id: 'health-safety', label: 'Doctors, Health & SOS', href: '/health-safety' },
      { id: 'wellness', label: 'Wellness & Basket', href: '/wellness' },
      { id: 'marketplace-browse', label: 'Browse listings', href: '/marketplace', disabled: !canViewMarketplace },
      { id: 'marketplace-stores', label: 'Stores', href: '/marketplace/stores', disabled: !canViewMarketplace },
      { id: 'marketplace-wishlist', label: 'Wishlist', href: '/marketplace/wishlist', disabled: !canViewMarketplace },
      { id: 'marketplace-cart', label: 'Shopping cart', href: '/marketplace/cart', disabled: !canViewMarketplace },
      { id: 'marketplace-orders', label: 'My orders', href: '/marketplace/orders', disabled: !canViewMarketplace },
    ] },
    { id: 'account', title: 'Account and bookings', items: [
      { id: 'property', label: 'My Property & NOCs', href: '/property' },
      { id: 'household', label: 'Household & Daily Help', href: '/household' },
      { id: 'ai-chat', label: 'AI Concierge Chat', href: '/ai-chat' },
      { id: 'mkit', label: 'mKit Calculators', href: '/mkit' },
      { id: 'resident-tools', label: 'Split Bills, EV & AI', href: '/resident-tools' },
      { id: 'kyc', label: 'KYC verification', href: '/kyc' },
      { id: 'workforce', label: 'Jobs & Skill Passport', href: '/workforce' },
      { id: 'bookings', label: 'My bookings', href: '/bookings', disabled: !canViewBookings },
      { id: 'analytics', label: 'My analytics', href: '/analytics' },
      { id: 'my-mana', label: 'My Mana', href: '/my-mana' },
    ] },
  ];

  const communityLabel = user.communityName || 'Community #' + user.communityId;
  const unitLabel = [user.block, user.flatNo || user.flatNumber].filter(Boolean).join('-');

  return (
    <>
      <ResidentShell
        communityId={user.communityId}
        communityName={communityLabel}
        unitLabel={unitLabel || undefined}
        activeItemId={activeItemId}
        navGroups={navGroups}
        onNavigate={(href) => navigate(href)}
        userMenu={
          <ResidentUserMenu
            name={user.fullName || user.email || String(user.userId)}
            email={user.email}
            roleLabel={user.role || 'Resident'}
            contextLabel={unitLabel ? `${communityLabel} · ${unitLabel}` : communityLabel}
            onNavigate={(href) => navigate(href)}
            onLogout={onLogout}
            busy={busy}
          />
        }
      >
        <Routes>
        <Route path="/visitors" element={<ResidentVisitorsAccessPage communityId={user.communityId} initialTab="visitors" canViewChildExitDashboard={canViewChildExitDashboard} />} />
        <Route path="/move-requests" element={<ResidentMoveAndGroupInvitesPage initialTab="move-requests" />} />
        <Route path="/visitors/group-invites" element={<ResidentMoveAndGroupInvitesPage initialTab="group-invites" />} />
        <Route path="/visitors/group-invite" element={<ResidentMoveAndGroupInvitesPage initialTab="group-invites" />} />
        <Route path="/services/track" element={<ResidentExtrasPage initialTab="tracking" />} />
        <Route path="/services/track/:id" element={<ResidentExtrasPage initialTab="tracking" />} />
        <Route path="/wearables" element={<ResidentExtrasPage initialTab="wearables" />} />
        <Route path="/connected-health" element={<ResidentExtrasPage initialTab="wearables" />} />
        <Route path="/pooja" element={<ResidentExtrasPage initialTab="pooja" />} />
        <Route path="/housie" element={<ResidentExtrasPage initialTab="housie" />} />
        <Route path="/kitty-party/housie" element={<ResidentExtrasPage initialTab="housie" />} />
        <Route path="/events/registration" element={<ResidentVisitorsAccessPage communityId={user.communityId} initialTab="events-amenity" canViewChildExitDashboard={canViewChildExitDashboard} />} />
        <Route path="/events/schedule" element={<ResidentVisitorsAccessPage communityId={user.communityId} initialTab="events-amenity" canViewChildExitDashboard={canViewChildExitDashboard} />} />
        <Route path="/amenity-access" element={<ResidentVisitorsAccessPage communityId={user.communityId} initialTab="events-amenity" canViewChildExitDashboard={canViewChildExitDashboard} />} />
        <Route path="/community-hub" element={<ResidentCommunityExtPage initialTab="forum" canViewPantry={canViewPantry} />} />
        <Route path="/insurance" element={<ResidentInsuranceHubPage />} />
        <Route path="/society-dues" element={<ResidentDuesPage />} />
        <Route path="/upi-payments" element={<ResidentPaymentsAiPage initialTab="upi" />} />
        <Route path="/ai-chat" element={<ResidentPaymentsAiPage initialTab="ai-chat" />} />
        <Route path="/mkit" element={<ResidentPaymentsAiPage initialTab="mkit" />} />
        <Route path="/household" element={<ResidentHouseholdDailyHelpPage initialTab="unit-vehicles" />} />
        <Route path="/daily-help" element={<ResidentHouseholdDailyHelpPage initialTab="daily-help" />} />
        <Route path="/personal-finance" element={<ResidentPersonalFinancePage canViewSimulations={platformAdmin} />} />
        <Route path="/travel" element={<ResidentTravelHubPage canViewMovies={platformAdmin} />} />
        <Route path="/health" element={<ResidentHealthHubPage memberName={user.fullName || undefined} />} />
        <Route path="/health-safety" element={<ResidentHealthSafetyPage />} />
        <Route path="/group-buying" element={<ResidentMarketplaceExtPage initialTab="group-buying" canViewMarketplace={canViewMarketplace} />} />
        <Route path="/bazaar" element={<ResidentMarketplaceExtPage initialTab="bazaar" canViewMarketplace={canViewMarketplace} />} />
        <Route path="/" element={<ResidentOverviewPage name={user.fullName || ''} community={user.communityName || '#' + user.communityId} unitLabel={unitLabel || undefined} canViewEvents={canViewEvents} canViewFacilities={canViewFacilities} canViewBookings={canViewBookings} />} />
        <Route path="/social" element={<ResidentSocialPage />} />
        <Route path="/chat" element={<ResidentChatPage userId={Number(user.userId)} communityId={user.communityId} />} />
        <Route path="/chat/:id" element={<ResidentChatPage userId={Number(user.userId)} communityId={user.communityId} />} />
        <Route path="/calendar" element={<ResidentCalendarPage canManageEvents={canManageEvents} canManageSports={canManageSports} />} />
        <Route path="/notices" element={<ResidentNoticesPage />} />
        <Route path="/deals" element={<ResidentDealsPage initialTab="offers" onTabChange={(next: DealsTab) => navigate(next === 'offers' ? '/deals' : `/deals/${next}`)} />} />
        <Route path="/offers" element={<ResidentDealsPage initialTab="offers" onTabChange={(next: DealsTab) => navigate(next === 'offers' ? '/deals' : `/deals/${next}`)} />} />
        <Route path="/my-claims" element={<ResidentDealsPage initialTab="claims" onTabChange={(next: DealsTab) => navigate(next === 'offers' ? '/deals' : `/deals/${next}`)} />} />
        <Route path="/deals/claims" element={<ResidentDealsPage initialTab="claims" onTabChange={(next: DealsTab) => navigate(next === 'offers' ? '/deals' : `/deals/${next}`)} />} />
        <Route path="/deals/demand" element={<ResidentDealsPage initialTab="demand" onTabChange={(next: DealsTab) => navigate(next === 'offers' ? '/deals' : `/deals/${next}`)} />} />
        <Route path="/deals/loyalty" element={<ResidentDealsPage initialTab="loyalty" onTabChange={(next: DealsTab) => navigate(next === 'offers' ? '/deals' : `/deals/${next}`)} />} />
        <Route path="/fresh" element={<ResidentFreshPage />} />
        <Route path="/discover" element={<ResidentSearchDiscoveryPage />} />
        <Route path="/kyc" element={<ResidentKycPage communityId={user.communityId} />} />
        <Route path="/property" element={<ResidentPropertyPage />} />
        <Route path="/resident-tools" element={<ResidentServicesHubPage memberName={user.fullName || undefined} />} />
        <Route path="/events" element={canViewEvents ? <ResidentCommunityPage kind="events" canRegister={canRegister} communityId={user.communityId} /> : <FeatureUnavailable title="Events" />} />
        <Route path="/events/live/:eventId" element={canViewEvents ? <EventLiveStreamPage /> : <FeatureUnavailable title="Events" />} />
        <Route path="/facilities" element={canViewFacilities ? <ResidentCommunityPage kind="facilities" /> : <FeatureUnavailable title="Facilities" />} />
        <Route path="/bookings" element={canViewBookings ? <ResidentBookingsPage userId={user.userId} communityId={user.communityId} canViewSlots={canViewBookings} canBook={canBook} /> : <FeatureUnavailable title="Bookings" />} />
        <Route path="/helpdesk" element={canViewHelpdesk ? <ResidentHelpdeskPage canCreate={canCreateTicket} /> : <FeatureUnavailable title="Helpdesk" />} />
        <Route path="/activities" element={canViewActivities ? <ResidentActivitiesPage key={user.communityId} communityId={user.communityId} userId={user.userId} /> : <FeatureUnavailable title="My activities" />} />
        <Route path="/analytics" element={<ResidentAnalyticsPage key={user.communityId} />} />
        <Route path="/analytics/:module" element={<ResidentAnalyticsPage key={user.communityId} />} />
        <Route path="/analytics/:module/:page" element={<ResidentAnalyticsPage key={user.communityId} />} />
        <Route path="/my-mana" element={<ResidentAccountPage user={user} />} />
        <Route path="/settings/notifications" element={<ResidentAccountPage user={user} />} />
        <Route path="/privacy" element={<ResidentAccountPage user={user} />} />
        <Route path="/privacy-settings" element={<ResidentAccountPage user={user} />} />
        <Route path="/my-data" element={<ResidentAccountPage user={user} />} />
        <Route path="/my-access" element={<Navigate to="/my-mana" replace />} />
        <Route path="/workforce" element={<ResidentWorkforcePage />} />
        <Route path="/procurement" element={<ResidentProcurementPage />} />
        <Route path="/jewellery" element={<ResidentVerticalsPage initialTab="jewellery" />} />
        <Route path="/interiors" element={<ResidentVerticalsPage initialTab="interiors" />} />
        <Route path="/food" element={<ResidentVerticalsPage initialTab="food" />} />
        <Route path="/food/home-chefs" element={<ResidentVerticalsPage initialTab="food" />} />
        <Route path="/food/recipes" element={<ResidentVerticalsPage initialTab="food" />} />
        <Route path="/food/dining" element={<ResidentVerticalsPage initialTab="food" />} />
        <Route path="/food/catering" element={<ResidentVerticalsPage initialTab="food" />} />
        <Route path="/pets" element={<ResidentVerticalsPage initialTab="pets-vehicles" />} />
        <Route path="/vehicle-care" element={<ResidentVerticalsPage initialTab="pets-vehicles" />} />
        <Route path="/kitty-party" element={<ResidentCirclesPage />} />
        <Route path="/wallet" element={<ResidentMoneyMobilityPage />} />
        <Route path="/mobility" element={<ResidentMoneyMobilityPage />} />
        <Route path="/vouchers" element={<ResidentMoneyMobilityPage />} />
        <Route path="/wellness" element={<ResidentWellnessPage />} />
        <Route path="/wellness/tracker" element={<ResidentWellnessPage />} />
        <Route path="/wellness/food-journal" element={<ResidentWellnessPage />} />
        <Route path="/wellness/water" element={<ResidentWellnessPage />} />
        <Route path="/wellness/challenges" element={<ResidentWellnessPage />} />
        <Route path="/wellness-basket" element={<ResidentWellnessPage />} />
        <Route path="/sports" element={<ResidentSportsPage communityId={user.communityId} initialTab="tournaments" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/sports/tournaments" element={<ResidentSportsPage communityId={user.communityId} initialTab="tournaments" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/sports/sessions" element={<ResidentSportsPage communityId={user.communityId} initialTab="sessions" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/sports/schedule" element={<ResidentSportsPage communityId={user.communityId} initialTab="sessions" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/sports/trainers" element={<ResidentSportsPage communityId={user.communityId} initialTab="trainers" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/sports/fan-picks" element={<ResidentSportsPage communityId={user.communityId} initialTab="fan-picks" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/sports/challenges" element={<ResidentSportsPage communityId={user.communityId} initialTab="challenges" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/sports/rankings" element={<ResidentSportsPage communityId={user.communityId} initialTab="rankings" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/sports/my-sports" element={<ResidentSportsPage communityId={user.communityId} initialTab="profile" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/sports/live" element={<ResidentSportsPage communityId={user.communityId} initialTab="live" onTabChange={(next: SportsTab) => navigate(next === 'tournaments' ? '/sports' : next === 'profile' ? '/sports/my-sports' : `/sports/${next}`)} />} />
        <Route path="/governance" element={<ResidentGovernancePage initialTab="proposals" onTabChange={(next: GovernanceTab) => navigate(next === 'proposals' ? '/governance' : `/governance/${next}`)} />} />
        <Route path="/governance/voting" element={<ResidentGovernancePage initialTab="voting" onTabChange={(next: GovernanceTab) => navigate(next === 'proposals' ? '/governance' : `/governance/${next}`)} />} />
        <Route path="/governance/meetings" element={<ResidentGovernancePage initialTab="meetings" onTabChange={(next: GovernanceTab) => navigate(next === 'proposals' ? '/governance' : `/governance/${next}`)} />} />
        <Route path="/governance/bylaws" element={<ResidentGovernancePage initialTab="bylaws" onTabChange={(next: GovernanceTab) => navigate(next === 'proposals' ? '/governance' : `/governance/${next}`)} />} />
        <Route path="/cpn" element={<ResidentCpnPage initialTab="feed" onTabChange={(next: CpnTab) => navigate(next === 'feed' ? '/cpn' : `/cpn/${next}`)} />} />
        <Route path="/cpn/jobs" element={<ResidentCpnPage initialTab="jobs" onTabChange={(next: CpnTab) => navigate(next === 'feed' ? '/cpn' : `/cpn/${next}`)} />} />
        <Route path="/cpn/mentors" element={<ResidentCpnPage initialTab="mentors" onTabChange={(next: CpnTab) => navigate(next === 'feed' ? '/cpn' : `/cpn/${next}`)} />} />
        <Route path="/cpn/profile" element={<ResidentCpnPage initialTab="profile" onTabChange={(next: CpnTab) => navigate(next === 'feed' ? '/cpn' : `/cpn/${next}`)} />} />
        <Route path="/academy" element={canViewAcademy ? <ResidentAcademyPage user={user} /> : <FeatureUnavailable title="Community Academy" />} />
        <Route path="/education" element={<ResidentEducationPage initialTab="parent" />} />
        <Route path="/school-bus" element={<ResidentEducationPage initialTab="bus" />} />
        <Route path="/academy/my-learning" element={canViewAcademy ? <ResidentAcademyPage user={user} /> : <FeatureUnavailable title="Community Academy" />} />
        <Route path="/academy/teaching" element={canViewAcademy ? <ResidentAcademyPage user={user} /> : <FeatureUnavailable title="Community Academy" />} />
        <Route path="/marketplace" element={<MarketplaceRouteGate user={user} />}>
          <Route index element={<MarketplaceIndex />} />
          <Route path="stores" element={<StoresPage />} />
          <Route path="store/:sellerId" element={<StorePage />} />
          <Route path="wishlist" element={<WishlistPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="sell" element={<ResidentMarketplaceExtPage initialTab="sell" />} />
          <Route path="create" element={<ResidentMarketplaceExtPage initialTab="sell" />} />
          <Route path="my-listings" element={<ResidentMarketplaceExtPage initialTab="sell" />} />
          <Route path="donations" element={<ResidentMarketplaceExtPage initialTab="donations" />} />
          <Route path="lost-found" element={<ResidentMarketplaceExtPage initialTab="lost-found" />} />
          <Route path="group-orders" element={<ResidentMarketplaceExtPage initialTab="group-buying" />} />
          <Route path=":listingId" element={<ListingDetailPage />} />
        </Route>
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/register" element={<Navigate to="/" replace />} />
        <Route path="*" element={
          <Card>
            <CardContent className="space-y-4 p-6">
              <Badge variant="outline">Not found</Badge>
              <PageHeader title="Page not found" description="This route is not available in the resident portal." />
              <div>
                <Button onClick={() => navigate('/')}>Back to Overview</Button>
              </div>
            </CardContent>
          </Card>
        } />
      </Routes>
      </ResidentShell>
      <MobileBottomNav activeGroup={resolveMobileBottomGroup(location.pathname)} onNavigate={(href) => navigate(href)} />
      <NodModuleDrawerButton
        variant="floating"
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        activeModule={resolveNodModuleContext('resident', location.pathname)}
        modules={nodModules}
        reviewerName={user.fullName || user.email}
        guardrails={nodProfile.guardrails}
      />
    </>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
  const [selectedCommunity, setSelectedCommunity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    sessionStatusRef.current = session.status;
  }, [session.status]);

  useEffect(() => {
    return onUnauthorized(() => {
      if (sessionStatusRef.current !== 'ready' && sessionStatusRef.current !== 'community-choice' && sessionStatusRef.current !== 'unassigned') return;
      sessionStatusRef.current = 'signed-out';
      setSessionNotice('Your session expired. Please sign in again.');
      setSession({ status: 'signed-out' });
    });
  }, []);

  async function establishSession(user: StoredUser) {
    if (user.communityId !== undefined && user.communityId !== null) {
      setSession({ status: 'ready', user });
      return;
    }
    const { communities } = await auth.myCommunities();
    if (communities.length === 1) {
      await auth.switchCommunity(communities[0].communityId);
      setSession({ status: 'ready', user: await auth.getMe() });
    } else if (communities.length > 1) {
      setSession({ status: 'community-choice', user, communities });
      setSelectedCommunity(String(communities[0].communityId));
    } else {
      setSession({ status: 'unassigned', user });
    }
  }

  useEffect(() => {
    let active = true;
    auth.getMe()
      .then(async (user) => { if (active) await establishSession(user); })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ManaApiError && cause.status === 401) setSession({ status: 'signed-out' });
        else setSession({ status: 'error', message: messageOf(cause) });
      });
    return () => { active = false; };
  }, []);

  async function handleCommunitySelect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCommunity) return;
    setBusy(true);
    setError('');
    try {
      await auth.switchCommunity(Number(selectedCommunity));
      await establishSession(await auth.getMe());
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try { await auth.logout(); } catch { /* clear the local view even if the server session already expired */ }
    setSessionNotice('');
    setSession({ status: 'signed-out' });
    setBusy(false);
  }

  if (isPublicExplorePath(window.location.pathname)) {
    return <PublicExplorePortal />;
  }

  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;

  if (session.status === 'error') {
    return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6">
      <PageHeader title="Could not verify your session" description={session.message} />
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </CardContent></Card></main>;
  }

  if (session.status === 'signed-out') {
    const initialMode = window.location.pathname.startsWith('/register') ? 'signup-details' : 'login';
    return (
      <ResidentAuthPage
        auth={auth}
        initialMode={initialMode}
        notice={sessionNotice || undefined}
        onAuthenticated={async () => {
          setSessionNotice('');
          await establishSession(await auth.getMe());
        }}
      />
    );
  }

  if (session.status === 'community-choice') {
    return <main className="mx-auto grid min-h-screen max-w-md place-items-center p-6"><Card className="w-full"><CardContent className="space-y-5 p-6">
      <PageHeader title="Choose a community" description="Your account has access to more than one Mana community." />
      <form className="space-y-4" onSubmit={handleCommunitySelect}>
        <label className="block space-y-1.5 text-sm font-medium">Community
          <select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={selectedCommunity} onChange={(event) => setSelectedCommunity(event.target.value)}>
            {session.communities.map((community) => <option key={community.communityId} value={community.communityId}>{community.communityName || 'Community ' + community.communityId}</option>)}
          </select>
        </label>
        {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        <Button type="submit" disabled={busy}>{busy ? 'Opening…' : 'Open community'}</Button>
      </form>
    </CardContent></Card></main>;
  }

  if (session.status === 'unassigned') {
    return <StandaloneMyManaHub user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
  }

  const user = session.user;
  const subject: AccessSubject = user;
  return <PortalAccessProvider
    portal="resident"
    subject={subject}
    fallback={<main className="grid min-h-screen place-items-center"><Spinner label="Verifying resident workspace access" /></main>}
    denied={(decision) => <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Resident workspace unavailable" description={decision.message} /><Button variant="outline" onClick={() => void handleLogout()} disabled={busy}>Sign out</Button></CardContent></Card></main>}
  >
    <BrowserRouter><ResidentWorkspace key={user.userId + ':' + user.communityId} user={user} onLogout={() => void handleLogout()} busy={busy} /></BrowserRouter>
  </PortalAccessProvider>;
}
