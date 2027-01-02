import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  NotificationBanner,
  Spinner,
} from '@manacommunityapp/ui-kit';
import {
  createCommunityEventsApi,
  createCommunityFacilitiesApi,
  createPortalModulesApi,
  type CommunityEventSummary,
  type CommunityFacilitySummary,
  type PortalRecord,
  type ResidentFacilityBooking,
} from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';
import { totalOwed, type Bill } from './lib/dues';

const eventsApi = createCommunityEventsApi(api);
const facilitiesApi = createCommunityFacilitiesApi(api);
const ext = createPortalModulesApi(api);

interface NoticeSummary {
  id: number;
  title: string;
  body?: string;
  category?: string | null;
  priority?: string | null;
  pinned?: boolean;
  createdAt?: string | null;
}

function displayDate(value?: string | null) {
  if (!value) return 'Date to be announced';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function eventDateParts(value?: string | null): { month: string; day: string } {
  if (!value) return { month: 'TBD', day: '—' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { month: 'EVT', day: '•' };
  return {
    month: date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase(),
    day: String(date.getDate()).padStart(2, '0'),
  };
}

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') return String(val);
  }
  return '';
}

function formatInr(value: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

export default function ResidentOverviewPage({
  name,
  community,
  unitLabel,
  canViewEvents,
  canViewFacilities,
  canViewBookings = false,
}: {
  name: string;
  community: string;
  unitLabel?: string;
  canViewEvents: boolean;
  canViewFacilities: boolean;
  canViewBookings?: boolean;
}) {
  const [events, setEvents] = useState<CommunityEventSummary[]>([]);
  const [facilities, setFacilities] = useState<CommunityFacilitySummary[]>([]);
  const [bookings, setBookings] = useState<ResidentFacilityBooking[]>([]);
  const [notices, setNotices] = useState<NoticeSummary[]>([]);
  const [pendingVisitors, setPendingVisitors] = useState<PortalRecord[]>([]);
  const [myVisitors, setMyVisitors] = useState<PortalRecord[]>([]);
  const [duesOwed, setDuesOwed] = useState<number | null>(null);

  const [eventError, setEventError] = useState('');
  const [facilityError, setFacilityError] = useState('');
  const [noticesError, setNoticesError] = useState('');
  const [loading, setLoading] = useState(true);
  const [visitorBusyId, setVisitorBusyId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [
      eventResult,
      facilityResult,
      bookingResult,
      noticeResult,
      pendingResult,
      visitorsResult,
      billsResult,
    ] = await Promise.allSettled([
      canViewEvents ? eventsApi.getUpcomingEvents() : Promise.resolve([] as CommunityEventSummary[]),
      canViewFacilities ? facilitiesApi.getFacilities() : Promise.resolve([] as CommunityFacilitySummary[]),
      canViewBookings ? facilitiesApi.getMyBookings(0, 5) : Promise.resolve({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 5, empty: true }),
      api.get<NoticeSummary[] | null>('/v1/notices'),
      ext.listPendingVisitors(),
      ext.listMyVisitors(),
      api.get<Bill[] | null>('/finance/maintenance/bills/pending'),
    ]);

    if (eventResult.status === 'fulfilled') {
      setEvents(eventResult.value);
      setEventError('');
    } else {
      setEventError(eventResult.reason instanceof Error ? eventResult.reason.message : 'Events are unavailable right now.');
    }

    if (facilityResult.status === 'fulfilled') {
      setFacilities(facilityResult.value);
      setFacilityError('');
    } else {
      setFacilityError(facilityResult.reason instanceof Error ? facilityResult.reason.message : 'Facilities are unavailable right now.');
    }

    if (bookingResult.status === 'fulfilled') {
      setBookings(bookingResult.value.content ?? []);
    } else {
      setBookings([]);
    }

    if (noticeResult.status === 'fulfilled') {
      setNotices(Array.isArray(noticeResult.value) ? noticeResult.value : []);
      setNoticesError('');
    } else {
      setNotices([]);
      setNoticesError(noticeResult.reason instanceof Error ? noticeResult.reason.message : 'Announcements are unavailable right now.');
    }

    setPendingVisitors(pendingResult.status === 'fulfilled' && Array.isArray(pendingResult.value) ? pendingResult.value : []);
    setMyVisitors(visitorsResult.status === 'fulfilled' && Array.isArray(visitorsResult.value) ? visitorsResult.value : []);
    setDuesOwed(billsResult.status === 'fulfilled' && Array.isArray(billsResult.value) ? totalOwed(billsResult.value) : null);

    setProblems(
      findLoadProblems(
        ['bookings', 'pending visitors', 'my visitors', 'dues'],
        [bookingResult, pendingResult, visitorsResult, billsResult],
      ),
    );
    setLoading(false);
  }, [canViewEvents, canViewFacilities, canViewBookings]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleVisitorAction(id: string, approve: boolean) {
    setVisitorBusyId(id);
    setActionMessage(null);
    try {
      if (approve) {
        await ext.approveVisitor(id);
        setActionMessage({ variant: 'success', text: 'Visitor entry approved.' });
      } else {
        await ext.rejectVisitor(id);
        setActionMessage({ variant: 'success', text: 'Visitor request declined / left at gate.' });
      }
      await refresh();
    } catch (err) {
      setActionMessage({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Could not update visitor approval.',
      });
    } finally {
      setVisitorBusyId(null);
    }
  }

  const activeFacilities = facilities.filter((item) => item.status?.toUpperCase() !== 'INACTIVE');
  const nextEvent = events[0];
  const nextBooking = bookings.find((b) => ['CONFIRMED', 'PENDING', 'CHECKED_IN'].includes(b.status?.toUpperCase() ?? '')) ?? bookings[0];
  const pendingGateVisitor = pendingVisitors[0];

  return (
    <div className="space-y-3">
      <LoadProblemsBanner problems={problems} onRetry={() => void refresh()} />
      {/* Compact Hero Welcome Card */}
      <section className="flex flex-col justify-between gap-3 rounded-lg border border-[#C3C6D7] bg-[#FAF8FF] px-3.5 py-2.5 shadow-[0_1px_2px_0_rgba(15,23,42,0.04)] md:flex-row md:items-center">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAF5] px-2 py-0.5 text-[10px] leading-[14px] font-semibold uppercase tracking-wider text-[#00513B]">
              <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00D09C] opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#00D09C]" />
              </span>
              Verified resident · Live
            </span>
            {nextEvent ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] leading-[14px] font-semibold text-[#684000]">
                {nextEvent.title} · {displayDate(nextEvent.startDate)}
              </span>
            ) : null}
          </div>

          <h1 className="font-heading text-[16px] leading-[22px] font-bold tracking-[-0.01em] text-[#131B2E]">
            Welcome{name ? `, ${name}` : ''}
          </h1>
          <p className="text-[11px] leading-[15px] text-[#434655]">
            Here is what needs your attention today at <span className="font-semibold text-[#131B2E]">{community}</span>
            {unitLabel ? ` · ${unitLabel}` : ''}.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" className="h-8 border-[#C3C6D7] px-3 text-[11px]" onClick={() => void refresh()} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </Button>
          <Link
            to="/visitors"
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[0.5rem] bg-[#004AC6] px-3.5 text-[11px] font-semibold text-white shadow-[0_4px_14px_0_rgba(37,99,235,0.25)] transition-colors hover:bg-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6]"
          >
            + Invite visitor
          </Link>
        </div>
      </section>

      {actionMessage ? (
        <NotificationBanner variant={actionMessage.variant} onDismiss={() => setActionMessage(null)}>
          {actionMessage.text}
        </NotificationBanner>
      ) : null}

      {/* 4-Column Summary KPI Cards */}
      <section aria-label="Community summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="card-hover-lift flex flex-col justify-between gap-1.5 rounded-lg border border-[#C3C6D7] bg-white p-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <span className="text-[10px] leading-[14px] font-semibold uppercase tracking-wider text-[#434655]">Active workspace</span>
              <h2 className="mt-0.5 truncate font-heading text-[14px] leading-[20px] font-bold text-[#131B2E]">{community}</h2>
            </div>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.5rem] bg-[#DBE1FF] text-[#0053DB]" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18" /><path d="M5 21V7l7-4v18" /><path d="M19 21V11l-7-4" /></svg>
            </span>
          </div>
          <p className="truncate text-[11px] leading-[15px] text-[#434655]">{unitLabel || 'Resident workspace'}</p>
        </article>

        <article className="card-hover-lift flex flex-col justify-between gap-1.5 rounded-lg border border-[#C3C6D7] bg-white p-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <span className="text-[10px] leading-[14px] font-semibold uppercase tracking-wider text-[#434655]">Visitors &amp; gate</span>
              <h2 className="mt-0.5 font-heading text-[14px] leading-[20px] font-bold text-[#131B2E] tabular-nums">
                {loading
                  ? '…'
                  : pendingVisitors.length > 0
                    ? `${pendingVisitors.length} awaiting`
                    : `${myVisitors.length} logged`}
              </h2>
            </div>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.5rem] bg-[#FEF3C7] text-[#855300]" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 12h6" /><path d="M12 9v6" /></svg>
            </span>
          </div>
          <Link to="/visitors" className="text-[11px] font-medium text-[#004AC6] hover:underline">
            {pendingVisitors.length > 0 ? 'Review gate approval →' : 'Manage gate & parcels →'}
          </Link>
        </article>

        {canViewEvents ? (
          <article className="card-hover-lift flex flex-col justify-between gap-1.5 rounded-lg border border-[#C3C6D7] bg-white p-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="text-[10px] leading-[14px] font-semibold uppercase tracking-wider text-[#434655]">Upcoming events</span>
                <h2 className="mt-0.5 font-heading text-[14px] leading-[20px] font-bold text-[#131B2E] tabular-nums">
                  {loading ? '…' : `${events.length} scheduled`}
                </h2>
              </div>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.5rem] bg-[#DBE1FF] text-[#0053DB]" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
              </span>
            </div>
            <p className="truncate text-[11px] leading-[15px] text-[#434655]">
              {nextEvent?.title ? `Next: ${nextEvent.title}` : 'Community calendar'}
            </p>
          </article>
        ) : null}

        {canViewFacilities ? (
          <article className="card-hover-lift flex flex-col justify-between gap-1.5 rounded-lg border border-[#C3C6D7] bg-white p-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="text-[10px] leading-[14px] font-semibold uppercase tracking-wider text-[#434655]">Available facilities</span>
                <h2 className="mt-0.5 font-heading text-[14px] leading-[20px] font-bold text-[#131B2E] tabular-nums">
                  {loading ? '…' : `${activeFacilities.length} open`}
                </h2>
              </div>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.5rem] bg-[#E6FAF5] text-[#006247]" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /><path d="M12 8v8" /></svg>
              </span>
            </div>
            <p className="truncate text-[11px] leading-[15px] text-[#434655]">
              {nextBooking ? `Next: ${nextBooking.resourceName}` : 'Clubhouse, courts & halls'}
            </p>
          </article>
        ) : null}
      </section>

      {/* Quick Shortcuts (4-card compact grid) */}
      <section aria-label="Quick shortcuts" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-[14px] leading-[19px] font-semibold text-[#131B2E]">Quick shortcuts</h2>
          <Link to="/resident-tools" className="text-[11px] font-medium text-[#004AC6] hover:underline">
            All modules →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/health"
            className="card-hover-lift flex flex-col justify-between gap-1.5 rounded-lg border border-[#C3C6D7] bg-white p-3 hover:border-[#004AC6]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-heading text-[13px] leading-[18px] font-semibold text-[#131B2E]">Health Hub</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.5rem] bg-[#DBE1FF] text-[#0053DB]" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
              </span>
            </div>
            <p className="text-[11px] leading-[15px] text-[#434655]">Lab reports, biomarkers &amp; privacy consent</p>
          </Link>

          <Link
            to="/sports"
            className="card-hover-lift flex flex-col justify-between gap-1.5 rounded-lg border border-[#C3C6D7] bg-white p-3 hover:border-[#00D09C]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-heading text-[13px] leading-[18px] font-semibold text-[#131B2E]">Sports &amp; Leagues</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.5rem] bg-[#E6FAF5] text-[#006247]" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" /><path d="M4 22h16" /><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" /><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" /><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" /></svg>
              </span>
            </div>
            <p className="text-[11px] leading-[15px] text-[#434655]">Tournaments, trainers &amp; live court slots</p>
          </Link>

          <Link
            to="/fresh"
            className="card-hover-lift flex flex-col justify-between gap-1.5 rounded-lg border border-[#C3C6D7] bg-white p-3 hover:border-[#00D09C]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-heading text-[13px] leading-[18px] font-semibold text-[#131B2E]">Mana Fresh</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.5rem] bg-[#E6FAF5] text-[#006247]" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" /></svg>
              </span>
            </div>
            <p className="text-[11px] leading-[15px] text-[#434655]">Daily produce, milk &amp; subscriptions</p>
          </Link>

          <Link
            to="/society-dues"
            className="card-hover-lift flex flex-col justify-between gap-1.5 rounded-lg border border-[#C3C6D7] bg-white p-3 hover:border-[#855300]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-heading text-[13px] leading-[18px] font-semibold text-[#131B2E]">Dues &amp; UPI Pay</span>
              {duesOwed === null ? (
                <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#684000]">
                  Bills
                </span>
              ) : duesOwed > 0 ? (
                <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#684000] tabular-nums">
                  {formatInr(duesOwed)}
                </span>
              ) : (
                <span className="rounded-full bg-[#E6FAF5] px-2 py-0.5 text-[10px] font-semibold text-[#00513B]">
                  All paid
                </span>
              )}
            </div>
            <p className="text-[11px] leading-[15px] text-[#434655]">Maintenance bills, wallet &amp; UPI receipts</p>
          </Link>
        </div>
      </section>

      {/* Main 12-Col Split Workspace */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Left Column (7 cols) */}
        <section aria-label="Events and announcements" className="space-y-3 lg:col-span-7">
          {canViewEvents ? (
            <Card className="rounded-lg border-[#C3C6D7] shadow-[0_1px_2px_0_rgba(15,23,42,0.04)]">
              <CardHeader className="flex-row items-center justify-between gap-3 px-3.5 py-2.5">
                <div>
                  <CardTitle className="text-[14px] leading-[19px]">Upcoming community events</CardTitle>
                  <p className="mt-0.5 text-[11px] leading-[15px] text-[#434655]">Open registrations and neighborhood gatherings</p>
                </div>
                <Link className="text-[11px] font-medium text-[#004AC6] hover:underline" to="/events">
                  View directory →
                </Link>
              </CardHeader>
              <CardContent className="px-3.5 pb-3 pt-0">
                {loading ? (
                  <div className="grid min-h-24 place-items-center">
                    <Spinner label="Loading upcoming events" />
                  </div>
                ) : eventError ? (
                  <div className="space-y-2.5">
                    <NotificationBanner variant="error">{eventError}</NotificationBanner>
                    <Button size="sm" variant="outline" onClick={() => void refresh()}>
                      Retry
                    </Button>
                  </div>
                ) : events.length === 0 ? (
                  <EmptyState title="No upcoming events" description="Check back soon or browse community facilities and activities." />
                ) : (
                  <ul className="divide-y divide-[#C3C6D7]/70">
                    {events.slice(0, 4).map((event) => {
                      const parts = eventDateParts(event.startDate);
                      return (
                        <li className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0" key={event.id}>
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-[0.5rem] bg-[#DBE1FF] text-[#003EA8]">
                              <span className="text-[9px] font-semibold uppercase leading-none">{parts.month}</span>
                              <span className="font-mono text-[13px] font-semibold leading-tight tabular-nums">{parts.day}</span>
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-[12px] leading-[16px] font-semibold text-[#131B2E]">{event.title}</div>
                              <div className="mt-0.5 truncate text-[11px] leading-[15px] text-[#434655]">
                                {event.location || event.venue || event.category || 'Community event'}
                              </div>
                            </div>
                          </div>
                          {event.status ? <Badge variant="outline">{event.status}</Badge> : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}

          {/* Recent Notices */}
          <Card className="rounded-lg border-[#C3C6D7] shadow-[0_1px_2px_0_rgba(15,23,42,0.04)]">
            <CardHeader className="flex-row items-center justify-between gap-3 px-3.5 py-2.5">
              <div>
                <CardTitle className="text-[14px] leading-[19px]">Recent notices</CardTitle>
                <p className="mt-0.5 text-[11px] leading-[15px] text-[#434655]">Official circulars and community alerts</p>
              </div>
              <Link className="text-[11px] font-medium text-[#004AC6] hover:underline" to="/notices">
                All notices →
              </Link>
            </CardHeader>
            <CardContent className="px-3.5 pb-3 pt-0">
              {loading ? (
                <div className="grid min-h-20 place-items-center">
                  <Spinner label="Loading recent notices" />
                </div>
              ) : noticesError ? (
                <div className="space-y-2.5">
                  <NotificationBanner variant="error">{noticesError}</NotificationBanner>
                  <Button size="sm" variant="outline" onClick={() => void refresh()}>
                    Retry
                  </Button>
                </div>
              ) : notices.length === 0 ? (
                <EmptyState title="No recent notices" description="Published society circulars and alerts will appear here." />
              ) : (
                <ul className="divide-y divide-[#C3C6D7]/70">
                  {notices.slice(0, 3).map((item) => {
                    const p = item.priority?.toUpperCase();
                    const variant = p === 'URGENT' ? 'danger' : p === 'HIGH' ? 'warning' : 'success';
                    const label = p === 'URGENT' ? 'Urgent' : p === 'HIGH' ? 'Advisory' : item.category || 'Active';
                    return (
                      <li key={item.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <div className="truncate text-[12px] leading-[16px] font-semibold text-[#131B2E]">{item.title}</div>
                          <div className="mt-0.5 truncate text-[11px] leading-[15px] text-[#434655]">
                            {item.body || (item.createdAt ? displayDate(item.createdAt) : 'Community notice')}
                          </div>
                        </div>
                        <Badge variant={variant} className="shrink-0">
                          {label}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Right Column (5 cols) */}
        <section aria-label="Gate and bookings" className="space-y-3 lg:col-span-5">
          <Card className="rounded-lg border-[#C3C6D7] shadow-[0_1px_2px_0_rgba(15,23,42,0.04)]">
            <CardContent className="space-y-2.5 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] leading-[14px] font-semibold uppercase tracking-wider text-[#434655]">
                    {pendingGateVisitor ? 'Main Gate · Action needed' : 'Main Gate & Visitors'}
                  </span>
                  <h2 className="mt-0.5 truncate font-heading text-[14px] leading-[19px] font-bold text-[#131B2E]">
                    {pendingGateVisitor
                      ? textOf(pendingGateVisitor, 'name', 'visitorName') || 'Visitor at gate'
                      : 'No pending gate approvals'}
                  </h2>
                </div>
                {pendingGateVisitor ? (
                  <Badge variant="warning">Awaiting approval</Badge>
                ) : (
                  <Badge variant="success">Clear</Badge>
                )}
              </div>

              {pendingGateVisitor ? (
                <>
                  <p className="text-[11px] leading-[16px] text-[#434655]">
                    {textOf(pendingGateVisitor, 'purpose', 'notes') || 'Visitor waiting for entry confirmation'}{' '}
                    {textOf(pendingGateVisitor, 'phone') ? (
                      <span className="font-mono font-medium text-[#131B2E] tabular-nums">
                        · {textOf(pendingGateVisitor, 'phone')}
                      </span>
                    ) : null}
                  </p>
                  <div className="flex items-center justify-end gap-2 border-t border-[#C3C6D7]/70 pt-2.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 border-[#C3C6D7] text-[11px]"
                      disabled={visitorBusyId !== null}
                      onClick={() => void handleVisitorAction(String(pendingGateVisitor.id ?? 0), false)}
                    >
                      Leave at gate
                    </Button>
                    <Button
                      size="sm"
                      className="h-8 bg-[#004AC6] text-[11px] text-white hover:bg-[#2563EB]"
                      disabled={visitorBusyId !== null}
                      onClick={() => void handleVisitorAction(String(pendingGateVisitor.id ?? 0), true)}
                    >
                      {visitorBusyId === String(pendingGateVisitor.id ?? 0) ? 'Updating…' : 'Approve entry'}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-2 border-t border-[#C3C6D7]/70 pt-2.5">
                  <span className="text-[11px] leading-[15px] text-[#434655]">
                    {myVisitors.length > 0 ? `${myVisitors.length} recent visitor records` : 'Pre-approve guests or deliveries anytime.'}
                  </span>
                  <Link to="/visitors" className="shrink-0 text-[11px] font-medium text-[#004AC6] hover:underline">
                    Open Visitors →
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          {canViewBookings ? (
            <Card className="rounded-lg border-[#C3C6D7] shadow-[0_1px_2px_0_rgba(15,23,42,0.04)]">
              <CardContent className="space-y-2.5 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] leading-[14px] font-semibold uppercase tracking-wider text-[#434655]">
                      Next facility booking
                    </span>
                    <h2 className="mt-0.5 truncate font-heading text-[14px] leading-[19px] font-bold text-[#131B2E]">
                      {nextBooking ? nextBooking.resourceName : 'No active bookings'}
                    </h2>
                  </div>
                  {nextBooking ? (
                    <Badge variant={nextBooking.status?.toUpperCase() === 'CONFIRMED' ? 'success' : 'warning'}>
                      {nextBooking.status}
                    </Badge>
                  ) : null}
                </div>

                {nextBooking ? (
                  <div className="rounded-[0.5rem] border border-[#C3C6D7] bg-[#F2F3FF] p-2.5">
                    <p className="text-[12px] leading-[16px] font-semibold text-[#131B2E]">
                      {displayDate(nextBooking.bookingDate)} ·{' '}
                      <span className="font-mono tabular-nums">
                        {nextBooking.startTime || '—'}–{nextBooking.endTime || '—'}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] leading-[15px] text-[#434655]">
                      {nextBooking.resourceCategory || 'Community facility'} ·{' '}
                      <span className="font-mono font-semibold text-[#006247] tabular-nums">
                        {nextBooking.totalAmount == null || Number(nextBooking.totalAmount) === 0
                          ? 'Free'
                          : formatInr(Number(nextBooking.totalAmount))}
                      </span>
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] leading-[15px] text-[#434655]">
                    Reserve badminton courts, clubhouse halls, or shared rooms.
                  </p>
                )}

                <div className="flex items-center justify-between gap-3 border-t border-[#C3C6D7]/70 pt-2.5">
                  <Link to="/facilities" className="text-[11px] font-medium text-[#004AC6] hover:underline">
                    Browse facilities
                  </Link>
                  <Link
                    to="/bookings"
                    className="inline-flex h-8 items-center justify-center rounded-[0.5rem] bg-[#E6FAF5] px-3 text-[11px] font-semibold text-[#00513B] transition-opacity hover:opacity-90"
                  >
                    {nextBooking ? 'Manage booking' : 'Book a facility'}
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {canViewFacilities ? (
            <Card className="rounded-lg border-[#C3C6D7] shadow-[0_1px_2px_0_rgba(15,23,42,0.04)]">
              <CardHeader className="flex-row items-center justify-between gap-3 px-3.5 py-2.5">
                <div>
                  <CardTitle className="text-[14px] leading-[19px]">Community facilities</CardTitle>
                  <p className="mt-0.5 text-[11px] leading-[15px] text-[#434655]">Shared amenities open for booking</p>
                </div>
                <Link className="text-[11px] font-medium text-[#004AC6] hover:underline" to="/facilities">
                  All facilities →
                </Link>
              </CardHeader>
              <CardContent className="px-3.5 pb-3 pt-0">
                {loading ? (
                  <div className="grid min-h-20 place-items-center">
                    <Spinner label="Loading community facilities" />
                  </div>
                ) : facilityError ? (
                  <div className="space-y-2.5">
                    <NotificationBanner variant="error">{facilityError}</NotificationBanner>
                    <Button size="sm" variant="outline" onClick={() => void refresh()}>
                      Retry
                    </Button>
                  </div>
                ) : facilities.length === 0 ? (
                  <EmptyState title="No facilities listed" description="No shared facilities are configured for this community yet." />
                ) : (
                  <ul className="divide-y divide-[#C3C6D7]/70">
                    {facilities.slice(0, 4).map((facility) => (
                      <li className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0" key={facility.id}>
                        <div className="min-w-0">
                          <div className="truncate text-[12px] leading-[16px] font-semibold text-[#131B2E]">{facility.name}</div>
                          <div className="mt-0.5 truncate text-[11px] leading-[15px] text-[#434655]">
                            {facility.categoryName || facility.location || facility.building || 'Community facility'}
                          </div>
                        </div>
                        <Badge variant={facility.status?.toUpperCase() === 'ACTIVE' ? 'success' : 'default'}>
                          {facility.status || 'Available'}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </section>
      </div>
    </div>
  );
}
