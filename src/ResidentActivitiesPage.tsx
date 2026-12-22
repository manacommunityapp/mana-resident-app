import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createCommunityEventsApi, createUnifiedPaymentApi, type MarketplaceCheckoutOptions, type ResidentEventRegistration } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import { supportsHostedGateway } from './lib/hostedCheckout';
import ReferencePaymentPanel from './ReferencePaymentPanel';

const events = createCommunityEventsApi(api);
const payments = createUnifiedPaymentApi(api);
type CommunityRegistration = ResidentEventRegistration & { community?: { id: number } | null };

function when(date?: string | null, time?: string | null) {
  if (!date) return 'Schedule to be announced';
  const parsed = new Date(date);
  const label = Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  return time ? `${label} · ${time}` : label;
}

function eligibleForOnlinePayment(registration: CommunityRegistration, communityId?: number) {
  // Proof-based payments use PENDING; those registrations must be reviewed by the office.
  // Sub-activity bookings have distinct payment and capacity rules.
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  return Boolean(communityId && registration.community?.id === communityId) &&
    /^(event-)?\d+$/.test(registration.activityId ?? '') &&
    registration.status === 'CONFIRMED' && registration.paymentStatus === 'INITIATED' &&
    Boolean(registration.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(registration.eventDate) && registration.eventDate >= today) &&
    Number.isFinite(Number(registration.bookingFee)) && Number(registration.bookingFee) > 0;
}

export default function ResidentActivitiesPage({ communityId, userId }: { communityId?: number; userId: string }) {
  const [registrations, setRegistrations] = useState<CommunityRegistration[]>([]);
  const [checkoutOptions, setCheckoutOptions] = useState<MarketplaceCheckoutOptions | null>(null);
  const [paymentId, setPaymentId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try { setRegistrations(await events.getMyRegistrations()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Your event registrations could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    let active = true;
    if (communityId) payments.getCheckoutOptions().then((options) => {
      if (active) setCheckoutOptions(options);
    }).catch(() => { /* registration history remains available */ });
    return () => { active = false; };
  }, [communityId]);

  const canPayOnline = Boolean(communityId && checkoutOptions?.gatewayOptions.some(supportsHostedGateway));
  const paymentRegistration = registrations.find((registration) => registration.id === paymentId && eligibleForOnlinePayment(registration, communityId));

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageHeader title="My activities" description="Event and activity registrations linked to your Mana account." /><Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading || !!paymentRegistration}>Refresh</Button></div>
    {error ? <Card><CardContent className="p-5"><p role="alert" className="text-sm text-red-700">{error}</p></CardContent></Card> : null}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {paymentRegistration && checkoutOptions && communityId && !error && <ReferencePaymentPanel
      key={paymentRegistration.id}
      referenceType="EVENT_REGISTRATION"
      referenceId={paymentRegistration.id}
      referenceLabel={paymentRegistration.activityTitle}
      amount={Number(paymentRegistration.bookingFee)}
      communityId={communityId}
      userId={userId}
      options={checkoutOptions}
      onClose={() => setPaymentId(null)}
      onPaid={() => { setPaymentId(null); setNotice('Payment confirmed by the backend. Refreshing registration status.'); void refresh(); }}
    />}
    {loading ? <Card><CardContent className="grid min-h-36 place-items-center p-5"><Spinner label="Loading your registrations" /></CardContent></Card> : !error && registrations.length === 0 ? <Card><CardContent className="p-5 text-sm text-slate-600">You do not have any event registrations yet.</CardContent></Card> : null}
    {!loading && !error && registrations.length ? <div className="grid gap-4 md:grid-cols-2">{registrations.map((registration) => <Card key={registration.id}>
      <CardContent className="space-y-3 p-5">
        <div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{registration.activityTitle}</h2><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold">{registration.status}</span></div>
        <p className="text-sm text-slate-600">{when(registration.eventDate, registration.eventTime)}</p>
        <p className="text-sm text-slate-600">{registration.venue || registration.category || 'Community activity'}</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1 border-t pt-3 text-xs text-slate-500"><span>Participants: {registration.devoteeCount || 1}</span><span>Payment: {registration.paymentStatus || '—'}</span><span>Fee: {registration.bookingFee == null ? '—' : `₹${Number(registration.bookingFee).toLocaleString()}`}</span></div>
        {canPayOnline && eligibleForOnlinePayment(registration, communityId) && <Button size="sm" disabled={!!paymentRegistration} onClick={() => { setPaymentId(registration.id); setNotice(''); }}>Pay or resume payment</Button>}
        {registration.paymentStatus === 'PENDING' && <p className="text-xs text-slate-500">Contact your community office for pending payment review.</p>}
      </CardContent>
    </Card>)}</div> : null}
  </div>;
}
