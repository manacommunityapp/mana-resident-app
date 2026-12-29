import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { createCommunityEventsApi, createCommunityFacilitiesApi, type CommunityEventSummary, type CommunityFacilitySummary } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

const eventsApi = createCommunityEventsApi(api);
const facilitiesApi = createCommunityFacilitiesApi(api);

function displayDate(value?: string | null) {
  if (!value) return 'Date to be announced';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function ResidentOverviewPage({
  name,
  community,
  canViewEvents,
  canViewFacilities,
}: {
  name: string;
  community: string;
  canViewEvents: boolean;
  canViewFacilities: boolean;
}) {
  const [events, setEvents] = useState<CommunityEventSummary[]>([]);
  const [facilities, setFacilities] = useState<CommunityFacilitySummary[]>([]);
  const [eventError, setEventError] = useState('');
  const [facilityError, setFacilityError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [eventResult, facilityResult] = await Promise.allSettled([
      canViewEvents ? eventsApi.getUpcomingEvents() : Promise.resolve([] as CommunityEventSummary[]),
      canViewFacilities ? facilitiesApi.getFacilities() : Promise.resolve([] as CommunityFacilitySummary[]),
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
    setLoading(false);
  }, [canViewEvents, canViewFacilities]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const activeFacilities = facilities.filter((item) => item.status?.toUpperCase() !== 'INACTIVE');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <PageHeader
              title={`Welcome${name ? `, ${name}` : ''}`}
              description={`Here is what needs your attention today at ${community}.`}
            />
            <Badge variant="success">Active residence</Badge>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button size="md" variant="outline" onClick={() => void refresh()} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </Button>
          <Link
            to="/visitors"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] shadow-sm transition-colors hover:bg-[var(--mana-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2"
          >
            Invite visitor
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active workspace" value="Resident" helper="Community super-app" />
        <StatCard label="Residence" value={community} helper="Selected community" />
        {canViewEvents ? (
          <StatCard
            label="Upcoming events"
            value={<span className="tabular-nums">{loading ? '…' : String(events.length)}</span>}
            helper={events[0]?.title ? `Next: ${events[0].title}` : 'Community calendar'}
          />
        ) : null}
        {canViewFacilities ? (
          <StatCard
            label="Available facilities"
            value={<span className="tabular-nums">{loading ? '…' : String(activeFacilities.length)}</span>}
            helper="Clubhouse, courts & halls"
          />
        ) : null}
      </div>

      <section aria-label="Quick shortcuts" className="grid gap-5 xl:grid-cols-2">
        <Card className="card-hover-lift">
          <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <Badge variant="primary">Health &amp; privacy</Badge>
              <h2 className="font-heading text-lg font-semibold text-[var(--foreground)]">Mana Health Hub &amp; Biomarkers</h2>
              <p className="text-sm text-[var(--muted-foreground)]">
                Manage personal health records, lab report extraction, biomarker trends, medicines, sharing consents, and your AI Health Assistant.
              </p>
            </div>
            <Link
              to="/health"
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--mana-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              Open Health Hub
            </Link>
          </CardContent>
        </Card>

        <Card className="card-hover-lift">
          <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <Badge variant="info" className="bg-[var(--secondary)] text-[var(--secondary-foreground)]">Sports &amp; clubs</Badge>
              <h2 className="font-heading text-lg font-semibold text-[var(--foreground)]">Sports &amp; Tournaments</h2>
              <p className="text-sm text-[var(--muted-foreground)]">
                Explore community tournaments, training sessions, coaches, live matches, and your player profile &amp; badges.
              </p>
            </div>
            <Link
              to="/sports"
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-[var(--mana-secondary)] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              Open Sports
            </Link>
          </CardContent>
        </Card>
      </section>

      <section aria-label="Community updates" className="grid gap-5 xl:grid-cols-2">
        {canViewEvents ? (
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Upcoming events</CardTitle>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">Community gatherings and workshops</p>
              </div>
              <Link className="text-sm font-semibold text-[var(--primary)] hover:underline" to="/events">
                All events →
              </Link>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="grid min-h-28 place-items-center">
                  <Spinner label="Loading upcoming events" />
                </div>
              ) : eventError ? (
                <div className="space-y-3">
                  <NotificationBanner variant="error">{eventError}</NotificationBanner>
                  <Button size="sm" variant="outline" onClick={() => void refresh()}>
                    Retry
                  </Button>
                </div>
              ) : events.length === 0 ? (
                <EmptyState title="No upcoming events" description="Check back soon or browse community facilities and activities." />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {events.slice(0, 5).map((event) => (
                    <li className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0" key={event.id}>
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--foreground)]">{event.title}</div>
                        <div className="mt-0.5 text-sm text-[var(--muted-foreground)]">
                          {event.location || event.venue || event.category || 'Community event'}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <time className="font-mono text-xs font-medium text-[var(--muted-foreground)] tabular-nums">
                          {displayDate(event.startDate)}
                        </time>
                        {event.status ? <Badge variant="outline">{event.status}</Badge> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}

        {canViewFacilities ? (
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Community facilities</CardTitle>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">Shared amenities open for booking</p>
              </div>
              <Link className="text-sm font-semibold text-[var(--primary)] hover:underline" to="/facilities">
                All facilities →
              </Link>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="grid min-h-28 place-items-center">
                  <Spinner label="Loading community facilities" />
                </div>
              ) : facilityError ? (
                <div className="space-y-3">
                  <NotificationBanner variant="error">{facilityError}</NotificationBanner>
                  <Button size="sm" variant="outline" onClick={() => void refresh()}>
                    Retry
                  </Button>
                </div>
              ) : facilities.length === 0 ? (
                <EmptyState title="No facilities listed" description="No shared facilities are configured for this community yet." />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {facilities.slice(0, 5).map((facility) => (
                    <li className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0" key={facility.id}>
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--foreground)]">{facility.name}</div>
                        <div className="mt-0.5 text-sm text-[var(--muted-foreground)]">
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
  );
}
