import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, CardContent, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { createCommunityEventsApi, createCommunityFacilitiesApi, type CommunityEventSummary, type CommunityFacilitySummary } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

const eventsApi = createCommunityEventsApi(api);
const facilitiesApi = createCommunityFacilitiesApi(api);

function displayDate(value?: string | null) {
  if (!value) return 'Date to be announced';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function ResidentOverviewPage({ name, community, canViewEvents, canViewFacilities }: { name: string; community: string; canViewEvents: boolean; canViewFacilities: boolean }) {
  const [events, setEvents] = useState<CommunityEventSummary[]>([]);
  const [facilities, setFacilities] = useState<CommunityFacilitySummary[]>([]);
  const [eventError, setEventError] = useState('');
  const [facilityError, setFacilityError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [eventResult, facilityResult] = await Promise.allSettled([canViewEvents ? eventsApi.getUpcomingEvents() : Promise.resolve([] as CommunityEventSummary[]), canViewFacilities ? facilitiesApi.getFacilities() : Promise.resolve([] as CommunityFacilitySummary[])]);
    if (eventResult.status === 'fulfilled') { setEvents(eventResult.value); setEventError(''); }
    else setEventError(eventResult.reason instanceof Error ? eventResult.reason.message : 'Events are unavailable right now.');
    if (facilityResult.status === 'fulfilled') { setFacilities(facilityResult.value); setFacilityError(''); }
    else setFacilityError(facilityResult.reason instanceof Error ? facilityResult.reason.message : 'Facilities are unavailable right now.');
    setLoading(false);
  }, [canViewEvents, canViewFacilities]);
  useEffect(() => { void refresh(); }, [refresh]);

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageHeader title={`Welcome${name ? `, ${name}` : ''}`} description="A quick view of what is happening in your community." /><Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>Refresh</Button></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Workspace" value="Resident" />
      <StatCard label="Community" value={community} />
      {canViewEvents && <StatCard label="Upcoming events" value={loading ? '…' : String(events.length)} />}
      {canViewFacilities && <StatCard label="Available facilities" value={loading ? '…' : String(facilities.filter((item) => item.status?.toUpperCase() !== 'INACTIVE').length)} />}
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-semibold">Mana Health Hub &amp; Biomarkers</h2>
          <p className="mt-1 text-sm text-slate-600">Manage personal health records, lab report extraction, biomarker trends, medicines, sharing consents, and your AI Health Assistant.</p>
        </div>
        <Link className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800" to="/health">Open Health Hub</Link>
      </CardContent></Card>
      <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-semibold">Sports &amp; Tournaments</h2>
          <p className="mt-1 text-sm text-slate-600">Explore community tournaments, training sessions, coaches, live matches, and your player profile &amp; badges.</p>
        </div>
        <Link className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700" to="/sports">Open Sports</Link>
      </CardContent></Card>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      {canViewEvents && <Card><CardContent className="p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Upcoming events</h2><Link className="text-sm font-medium text-emerald-700" to="/events">All events</Link></div>{loading ? <Spinner label="Loading upcoming events" /> : eventError ? <p role="status" className="text-sm text-slate-600">{eventError}</p> : events.length === 0 ? <p className="text-sm text-slate-600">There are no upcoming events yet.</p> : <ul className="divide-y">{events.slice(0, 5).map((event) => <li className="py-3 first:pt-0 last:pb-0" key={event.id}><div className="flex items-start justify-between gap-3"><div><div className="font-medium">{event.title}</div><div className="mt-1 text-sm text-slate-600">{event.location || event.venue || event.category || 'Community event'}</div></div><time className="shrink-0 text-sm text-slate-500">{displayDate(event.startDate)}</time></div></li>)}</ul>}</CardContent></Card>}
      {canViewFacilities && <Card><CardContent className="p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Community facilities</h2><Link className="text-sm font-medium text-emerald-700" to="/facilities">All facilities</Link></div>{loading ? <Spinner label="Loading community facilities" /> : facilityError ? <p role="status" className="text-sm text-slate-600">{facilityError}</p> : facilities.length === 0 ? <p className="text-sm text-slate-600">No facilities are listed for this community.</p> : <ul className="divide-y">{facilities.slice(0, 5).map((facility) => <li className="py-3 first:pt-0 last:pb-0" key={facility.id}><div className="flex items-start justify-between gap-3"><div><div className="font-medium">{facility.name}</div><div className="mt-1 text-sm text-slate-600">{facility.categoryName || facility.location || facility.building || 'Community facility'}</div></div><span className="text-xs text-slate-500">{facility.status || 'Available'}</span></div></li>)}</ul>}</CardContent></Card>}
    </div>
  </div>;
}
