import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createCommunityEventsApi, type ResidentEventRegistration } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

const events = createCommunityEventsApi(api);

function when(date?: string | null, time?: string | null) {
  if (!date) return 'Schedule to be announced';
  const parsed = new Date(date);
  const label = Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  return time ? `${label} · ${time}` : label;
}

export default function ResidentActivitiesPage() {
  const [registrations, setRegistrations] = useState<ResidentEventRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try { setRegistrations(await events.getMyRegistrations()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Your event registrations could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageHeader title="My activities" description="Event and activity registrations linked to your Mana account." /><Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>Refresh</Button></div>
    {error ? <Card><CardContent className="p-5"><p role="alert" className="text-sm text-red-700">{error}</p></CardContent></Card> : null}
    {loading ? <Card><CardContent className="grid min-h-36 place-items-center p-5"><Spinner label="Loading your registrations" /></CardContent></Card> : !error && registrations.length === 0 ? <Card><CardContent className="p-5 text-sm text-slate-600">You do not have any event registrations yet.</CardContent></Card> : null}
    {!loading && !error && registrations.length ? <div className="grid gap-4 md:grid-cols-2">{registrations.map((registration) => <Card key={registration.id}><CardContent className="space-y-3 p-5"><div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{registration.activityTitle}</h2><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold">{registration.status}</span></div><p className="text-sm text-slate-600">{when(registration.eventDate, registration.eventTime)}</p><p className="text-sm text-slate-600">{registration.venue || registration.category || 'Community activity'}</p><div className="flex flex-wrap gap-x-5 gap-y-1 border-t pt-3 text-xs text-slate-500"><span>Participants: {registration.devoteeCount || 1}</span><span>Payment: {registration.paymentStatus || '—'}</span><span>Fee: {registration.bookingFee == null ? '—' : `₹${Number(registration.bookingFee).toLocaleString()}`}</span></div></CardContent></Card>)}</div> : null}
    <p className="text-xs text-slate-500">Registration, payment and cancellation actions are not offered here until their resident workflow is mapped end to end.</p>
  </div>;
}
