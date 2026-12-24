import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createCommunityEventsApi, createCommunityFacilitiesApi, createUnifiedPaymentApi, type CommunityEventSummary, type CommunityFacilitySummary } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import { liveStreams, type LiveStreamSummary } from './lib/liveStreams';

const eventsApi = createCommunityEventsApi(api);
const facilitiesApi = createCommunityFacilitiesApi(api);
const paymentsApi = createUnifiedPaymentApi(api);
type DirectoryKind = 'events' | 'facilities';

export default function ResidentCommunityPage({ kind, canRegister = false, communityId }: { kind: DirectoryKind; canRegister?: boolean; communityId?: number }) {
  const [events, setEvents] = useState<CommunityEventSummary[]>([]);
  const [live, setLive] = useState<LiveStreamSummary[]>([]);
  const [registeredIds, setRegisteredIds] = useState<Set<number>>(new Set());
  const [facilities, setFacilities] = useState<CommunityFacilitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (kind === 'events') {
        // The event list must still open if the live list cannot be read.
        liveStreams.liveNow('event').then(setLive, () => setLive([]));
        const [upcoming, registrations] = await Promise.all([eventsApi.getUpcomingEvents(), eventsApi.getMyRegistrations()]);
        setEvents(upcoming);
        setRegisteredIds(new Set(registrations.filter((registration) => registration.status !== 'CANCELLED').map((registration) => {
          const match = /^(?:event-)?(\d+)$/.exec(registration.activityId ?? '');
          return match ? Number(match[1]) : NaN;
        }).filter(Number.isFinite)));
      }
      else setFacilities(await facilitiesApi.getFacilities());
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Community information could not be loaded.'); }
    finally { setLoading(false); }
  }, [kind]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function register(event: CommunityEventSummary) {
    if (!canRegister || busyId !== null || !isFreeEvent(event)) return;
    setBusyId(event.id); setError(''); setNotice('');
    try {
      await eventsApi.registerForEvent(event.id);
      setRegisteredIds((current) => new Set(current).add(event.id));
      setNotice(`You are registered for ${event.title}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not register for this event.'); }
    finally { setBusyId(null); }
  }

  async function registerPaid(event: CommunityEventSummary, amount: number) {
    if (!canRegister || busyId !== null || !communityId) return;
    setBusyId(event.id); setError(''); setNotice('');
    try {
      const order = await paymentsApi.createOrder({
        communityId,
        gateway: 'RAZORPAY',
        referenceType: 'EVENT_REGISTRATION',
        referenceId: event.id,
        amount,
        currency: 'INR',
      });
      setNotice(`Payment order ${order.receiptNumber || '#' + order.id} initiated for ${event.title} (${order.status}).`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not initiate paid event checkout.');
    } finally {
      setBusyId(null);
    }
  }

  function isFreeEvent(event: CommunityEventSummary) {
    const priced = event as CommunityEventSummary & { priceType?: string; price?: number | null };
    if (priced.priceType?.toUpperCase() === 'PAID') return false;
    if (priced.priceType?.toUpperCase() === 'FREE') return priced.price == null || Number(priced.price) === 0;
    return priced.price != null && Number(priced.price) === 0;
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageHeader title={kind === 'events' ? 'Community events' : 'Community facilities'} description={kind === 'events' ? 'Upcoming events in your active community.' : 'Facilities available in your active community.'} /><Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>Refresh</Button></div>
    {error ? <Card><CardContent className="p-5"><p role="alert" className="text-sm text-red-700">{error}</p></CardContent></Card> : null}
    {kind === 'events' && live.length > 0 ? <Card><CardContent className="space-y-3 p-5 pt-5">
      <h2 className="font-semibold">Live now</h2>
      <ul className="divide-y">{live.map((stream) => <li key={stream.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
        <span>{stream.title}</span><Link className="font-medium text-emerald-800 underline" to={`/events/live/${stream.id}`}>Watch<span className="sr-only"> {stream.title}</span></Link>
      </li>)}</ul>
    </CardContent></Card> : null}
    {notice ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
    {loading ? <Card><CardContent className="grid min-h-36 place-items-center p-5"><Spinner label={`Loading community ${kind}`} /></CardContent></Card> : kind === 'events' ? events.length === 0 ? <Card><CardContent className="p-5 text-sm text-slate-600">There are no upcoming events at this time.</CardContent></Card> : <div className="grid gap-4 md:grid-cols-2">{events.map((event) => {
      const details = event as CommunityEventSummary & { price?: number | null; priceType?: string };
      const full = event.capacity != null && event.capacity > 0 && (event.attendees ?? 0) >= event.capacity;
      const registered = registeredIds.has(event.id);
      const free = isFreeEvent(event);
      const paid = details.priceType?.toUpperCase() === 'PAID' || Number(details.price ?? 0) > 0;
      return <Card key={event.id}><CardContent className="space-y-3 p-5">
        <div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{event.title}</h2><time className="shrink-0 text-sm text-slate-500">{event.startDate ? new Date(event.startDate).toLocaleDateString() : 'Date pending'}</time></div>
        <p className="text-sm text-slate-600">{event.location || event.venue || event.category || event.type || 'Community event'}</p>
        {event.status ? <p className="text-xs uppercase tracking-wide text-slate-500">{event.status}</p> : null}
        <p className="text-sm text-slate-600">{paid ? (Number(details.price) > 0 ? `Paid event · ₹${Number(details.price).toLocaleString()}` : 'Paid event') : free ? 'Free event' : 'Pricing unavailable'}</p>
        {registered ? <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">You are registered</p> : free ? canRegister ? <Button size="sm" disabled={busyId !== null || full} onClick={() => void register(event)}>{busyId === event.id ? 'Registering…' : full ? 'Event full' : 'Register'}</Button> : <p className="text-xs text-slate-500">Registration permission required.</p> : paid && Number(details.price ?? 0) > 0 && canRegister && communityId ? <Button size="sm" disabled={busyId !== null || full} onClick={() => void registerPaid(event, Number(details.price))}>{busyId === event.id ? 'Starting checkout…' : full ? 'Event full' : `Pay ₹${Number(details.price).toLocaleString()} & Register`}</Button> : <p className="text-xs text-slate-500">{paid ? 'Paid sign-up requires payment permissions.' : 'Registration is unavailable until the event pricing is confirmed.'}</p>}
      </CardContent></Card>;
    })}</div> : facilities.length === 0 ? <Card><CardContent className="p-5 text-sm text-slate-600">No facilities are listed for this community.</CardContent></Card> : <div className="grid gap-4 md:grid-cols-2">{facilities.map((facility) => <Card key={facility.id}><CardContent className="space-y-2 p-5"><div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{facility.name}</h2><span className="text-xs text-slate-500">{facility.status || 'Listed'}</span></div><p className="text-sm text-slate-600">{facility.categoryName || facility.description || 'Community facility'}</p><p className="text-sm text-slate-500">{[facility.location, facility.building, facility.floor].filter(Boolean).join(' · ') || 'Location not specified'}</p>{facility.openTime || facility.closeTime ? <p className="text-sm text-slate-500">Hours: {facility.openTime || '—'}–{facility.closeTime || '—'}</p> : null}</CardContent></Card>)}</div>}
    {kind === 'events' ? <p className="text-xs text-slate-500">Free event registration is available here. Paid event registration remains in the event payment workflow.</p> : <p className="text-xs text-slate-500">Facility booking changes remain in the booking workflow.</p>}
  </div>;
}
