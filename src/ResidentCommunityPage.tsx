import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createCommunityEventsApi, createCommunityFacilitiesApi, type CommunityEventSummary, type CommunityFacilitySummary } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

const eventsApi = createCommunityEventsApi(api);
const facilitiesApi = createCommunityFacilitiesApi(api);
type DirectoryKind = 'events' | 'facilities';

export default function ResidentCommunityPage({ kind }: { kind: DirectoryKind }) {
  const [events, setEvents] = useState<CommunityEventSummary[]>([]);
  const [facilities, setFacilities] = useState<CommunityFacilitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (kind === 'events') setEvents(await eventsApi.getUpcomingEvents());
      else setFacilities(await facilitiesApi.getFacilities());
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Community information could not be loaded.'); }
    finally { setLoading(false); }
  }, [kind]);
  useEffect(() => { void refresh(); }, [refresh]);

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageHeader title={kind === 'events' ? 'Community events' : 'Community facilities'} description={kind === 'events' ? 'Upcoming events in your active community.' : 'Facilities available in your active community.'} /><Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>Refresh</Button></div>
    {error ? <Card><CardContent className="p-5"><p role="alert" className="text-sm text-red-700">{error}</p></CardContent></Card> : null}
    {loading ? <Card><CardContent className="grid min-h-36 place-items-center p-5"><Spinner label={`Loading community ${kind}`} /></CardContent></Card> : kind === 'events' ? events.length === 0 ? <Card><CardContent className="p-5 text-sm text-slate-600">There are no upcoming events at this time.</CardContent></Card> : <div className="grid gap-4 md:grid-cols-2">{events.map((event) => <Card key={event.id}><CardContent className="space-y-2 p-5"><div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{event.title}</h2><time className="shrink-0 text-sm text-slate-500">{event.startDate ? new Date(event.startDate).toLocaleDateString() : 'Date pending'}</time></div><p className="text-sm text-slate-600">{event.location || event.venue || event.category || event.type || 'Community event'}</p>{event.status ? <p className="text-xs uppercase tracking-wide text-slate-500">{event.status}</p> : null}</CardContent></Card>)}</div> : facilities.length === 0 ? <Card><CardContent className="p-5 text-sm text-slate-600">No facilities are listed for this community.</CardContent></Card> : <div className="grid gap-4 md:grid-cols-2">{facilities.map((facility) => <Card key={facility.id}><CardContent className="space-y-2 p-5"><div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{facility.name}</h2><span className="text-xs text-slate-500">{facility.status || 'Listed'}</span></div><p className="text-sm text-slate-600">{facility.categoryName || facility.description || 'Community facility'}</p><p className="text-sm text-slate-500">{[facility.location, facility.building, facility.floor].filter(Boolean).join(' · ') || 'Location not specified'}</p>{facility.openTime || facility.closeTime ? <p className="text-sm text-slate-500">Hours: {facility.openTime || '—'}–{facility.closeTime || '—'}</p> : null}</CardContent></Card>)}</div>}
    <p className="text-xs text-slate-500">Event registration and facility booking are not available until their resident permission and payment workflows are mapped.</p>
  </div>;
}
