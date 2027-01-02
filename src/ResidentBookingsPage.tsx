import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, DateField, Input, Modal, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createCommunityFacilitiesApi, createUnifiedPaymentApi, type MarketplaceCheckoutOptions, type CommunityFacilitySummary, type PageResponse, type ResidentFacilityBooking } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import FacilityAvailability from './FacilityAvailability';
import ReferencePaymentPanel from './ReferencePaymentPanel';
import { supportsHostedGateway } from './lib/hostedCheckout';

const facilitiesApi = createCommunityFacilitiesApi(api);
const payments = createUnifiedPaymentApi(api);
type BookableFacility = CommunityFacilitySummary & { paymentRequired?: boolean; termsAndConditions?: string | null; bookingDurationMinutes?: number | null; allowPayLater?: boolean; payLaterHours?: number | null };
type PayableBooking = ResidentFacilityBooking & { payLater?: boolean; holdExpiresAt?: string | null };

function dateLabel(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
}

function localDateInputValue() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export default function ResidentBookingsPage({ canBook = false, canViewSlots = false, communityId, userId }: { canBook?: boolean; canViewSlots?: boolean; communityId?: number; userId: string }) {
  const [result, setResult] = useState<PageResponse<PayableBooking> | null>(null);
  const [facilities, setFacilities] = useState<BookableFacility[]>([]);
  const [page, setPage] = useState(0);
  const [resourceId, setResourceId] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('19:00');
  const [purpose, setPurpose] = useState('');
  const [numberOfGuests, setNumberOfGuests] = useState('1');
  const [availabilityVersion, setAvailabilityVersion] = useState(0);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [payLater, setPayLater] = useState(false);
  const [checkoutOptions, setCheckoutOptions] = useState<MarketplaceCheckoutOptions | null>(null);
  const [paymentBooking, setPaymentBooking] = useState<PayableBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const availableFacilities = useMemo(() => facilities.filter((facility) => facility.status?.toUpperCase() === 'ACTIVE'), [facilities]);
  const selectedFacility = availableFacilities.find((facility) => String(facility.id) === resourceId);
  const canPayOnline = Boolean(communityId && checkoutOptions?.gatewayOptions.some(supportsHostedGateway));
  const paidResource = selectedFacility?.paymentRequired === true;
  const selectedBookable = selectedFacility?.paymentRequired === false || (paidResource && canPayOnline);
  const timeRangeValid = startTime < endTime;
  const guestCount = Number(numberOfGuests);
  const guestCountValid = Number.isInteger(guestCount) && guestCount > 0 && (selectedFacility?.capacity == null || guestCount <= selectedFacility.capacity);
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [bookings, resources] = await Promise.all([facilitiesApi.getMyBookings(page, 10), facilitiesApi.getFacilities()]);
      setResult(bookings);
      setFacilities(resources as BookableFacility[]);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Your bookings could not be loaded.'); }
    finally { setLoading(false); }
  }, [page]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    let active = true;
    setCheckoutOptions(null);
    if (communityId) payments.getCheckoutOptions().then((options) => {
      if (active) setCheckoutOptions(options);
    }).catch(() => { /* free booking remains available */ });
    return () => { active = false; };
  }, [communityId]);

  function canPayBooking(booking: PayableBooking) {
    return canPayOnline && ['PENDING', 'CONFIRMED', 'CHECKED_IN'].includes(booking.status) &&
      ['PENDING', 'INITIATED', 'FAILED'].includes(booking.paymentStatus ?? '') &&
      Number.isFinite(Number(booking.totalAmount)) && Number(booking.totalAmount) > 0;
  }

  const [pendingCancel, setPendingCancel] = useState<ResidentFacilityBooking | null>(null);
  const [pendingPaidSubmit, setPendingPaidSubmit] = useState(false);

  async function submitBookingRequest() {
    setCreating(true); setError(''); setNotice('');
    try {
      if (!selectedBookable) throw new Error('This facility cannot be booked with the available payment options.');
      if (!timeRangeValid) throw new Error('End time must be later than start time.');
      if (!guestCountValid) throw new Error(selectedFacility?.capacity == null ? 'Enter a valid guest count.' : `This facility allows up to ${selectedFacility.capacity} guests.`);
      const booking = await api.post<PayableBooking>('/resource-booking/bookings', {
        resourceId: Number(resourceId), bookingDate, startTime, endTime,
        purpose: purpose.trim() || undefined,
        numberOfGuests: Number(numberOfGuests),
        acceptedTerms,
        payLater: paidResource && payLater ? true : undefined,
      });
      if (paidResource && !payLater && canPayBooking(booking)) {
        setPaymentBooking(booking);
        setNotice('Booking created. Review the payment below.');
      } else if (paidResource) {
        setNotice('Booking requested. Review its payment status in the booking list.');
      } else {
        setNotice('Booking request submitted. The backend will apply availability and approval rules.');
      }
      setPurpose(''); setAcceptedTerms(false); setPayLater(false);
      setAvailabilityVersion((value) => value + 1);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The booking request could not be submitted.'); }
    finally { setCreating(false); }
  }

  async function createBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedBookable) { setError('This facility cannot be booked with the available payment options.'); return; }
    if (!timeRangeValid) { setError('End time must be later than start time.'); return; }
    if (!guestCountValid) { setError(selectedFacility?.capacity == null ? 'Enter a valid guest count.' : `This facility allows up to ${selectedFacility.capacity} guests.`); return; }
    if (paidResource) {
      setError(''); setNotice('');
      setPendingPaidSubmit(true);
      return;
    }
    await submitBookingRequest();
  }

  async function confirmCancel() {
    const booking = pendingCancel;
    if (!booking) return;
    setPendingCancel(null);
    setBusyId(booking.id); setError('');
    try {
      await facilitiesApi.cancelMyBooking(booking.id, 'Cancelled by resident');
      setAvailabilityVersion((value) => value + 1);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The booking could not be cancelled.'); }
    finally { setBusyId(null); }
  }

  return <div className="space-y-5">
    <PageHeader title="My facility bookings" description="View bookings made with your Mana account in the active community." />
    {error ? <Card><CardContent className="space-y-3 p-5"><NotificationBanner variant="error">{error}</NotificationBanner><Button size="sm" variant="outline" onClick={() => void refresh()}>Try again</Button></CardContent></Card> : null}
    {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}
    {paymentBooking && checkoutOptions && communityId ? <ReferencePaymentPanel key={paymentBooking.id} referenceType="AMENITY_BOOKING" referenceId={paymentBooking.id} referenceLabel={paymentBooking.bookingNumber || '#' + paymentBooking.id} amount={Number(paymentBooking.totalAmount)} communityId={communityId} userId={userId} options={checkoutOptions} onClose={() => setPaymentBooking(null)} onPaid={() => { setPaymentBooking(null); setNotice('Payment confirmed by the backend. Refreshing booking status.'); void refresh(); }} /> : null}
    {canBook ? <Card><CardContent className="space-y-4 p-5"><h2 className="font-semibold">Request a facility booking</h2>
      <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" onSubmit={(event) => void createBooking(event)}>
        <label className="space-y-1 text-sm">Facility<select required className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3" value={resourceId} onChange={(event) => { setResourceId(event.target.value); setAcceptedTerms(false); setPayLater(false); }}><option value="">Select an available facility</option>{availableFacilities.map((facility) => <option key={facility.id} value={facility.id} disabled={facility.paymentRequired !== false && !(facility.paymentRequired === true && canPayOnline)}>{facility.name}{facility.paymentRequired === true ? canPayOnline ? ' · paid' : ' · payment unavailable' : facility.paymentRequired === false ? '' : ' · payment rules unavailable'}</option>)}</select></label>
        <DateField label="Date" required min={localDateInputValue()} value={bookingDate} onChange={(event) => setBookingDate(event.target.value)} />
        <label className="space-y-1 text-sm">Guests<Input type="number" min="1" max={selectedFacility?.capacity ?? undefined} required value={numberOfGuests} onChange={(event) => setNumberOfGuests(event.target.value)} />{selectedFacility?.capacity ? <span className="block text-xs text-slate-500">Capacity: {selectedFacility.capacity}</span> : null}</label>
        {canViewSlots && selectedFacility && bookingDate && bookingDate >= localDateInputValue() ? <FacilityAvailability key={resourceId + ':' + bookingDate} resourceId={resourceId} date={bookingDate} refreshVersion={availabilityVersion} disabled={creating} onSelect={(start, end) => { setStartTime(start); setEndTime(end); }} /> : null}
        <label className="space-y-1 text-sm">Start time<Input type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
        <label className="space-y-1 text-sm">End time<Input type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} /></label>
        <label className="space-y-1 text-sm">Purpose (optional)<Input maxLength={500} value={purpose} onChange={(event) => setPurpose(event.target.value)} /></label>
        {selectedFacility?.termsAndConditions ? <p className="text-sm text-slate-600 sm:col-span-2 xl:col-span-3">{selectedFacility.termsAndConditions}</p> : null}
        <label className="flex items-start gap-2 text-sm sm:col-span-2 xl:col-span-3"><input type="checkbox" required checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} /><span>I accept the facility terms and understand availability and any applicable rules are confirmed by the backend.</span></label>
        {paidResource && <div className="space-y-2 text-sm sm:col-span-2 xl:col-span-3">
          <p className="text-slate-600">The server calculates the booking amount. Review the amount after the request and before payment.</p>
          {selectedFacility?.allowPayLater && <label className="flex items-center gap-2"><input type="checkbox" checked={payLater} onChange={(event) => setPayLater(event.target.checked)} />Pay later, subject to the facility's payment deadline</label>}
        </div>}
        <div><Button type="submit" disabled={creating || !resourceId || !selectedBookable || !timeRangeValid || !guestCountValid || Boolean(paymentBooking)}>{creating ? 'Submitting…' : paidResource && !payLater ? 'Request and review payment' : 'Request booking'}</Button></div>
      </form>
      <p className="text-xs text-slate-500">Paid facilities use community-configured hosted gateways when available. Slot conflicts, approvals, and applicable payment rules are checked by the backend.</p>
    </CardContent></Card> : <Card><CardContent className="p-4 text-sm text-slate-600">Your account does not have the permission required to request facility bookings.</CardContent></Card>}
    {loading ? <Card><CardContent className="grid min-h-36 place-items-center p-5"><Spinner label="Loading your bookings" /></CardContent></Card> : !error && !result?.content.length ? <Card><CardContent className="p-5 text-sm text-slate-600">You have no facility bookings yet.</CardContent></Card> : null}
    {!loading && !error && result?.content.length ? (
      <Card><CardContent className="p-0">
        {/* Mobile stacked records */}
        <div className="divide-y divide-[var(--border)] md:hidden">
          {result.content.map((booking) => {
            const status = booking.status.toUpperCase();
            const cancellable = ['PENDING', 'CONFIRMED', 'WAITLISTED'].includes(status);
            return (
              <div key={booking.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[var(--foreground)]">{booking.resourceName}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">{booking.bookingNumber || `#${booking.id}`}{booking.resourceCategory ? ` · ${booking.resourceCategory}` : ''}</div>
                  </div>
                  <Badge variant={status === 'CONFIRMED' || status === 'CHECKED_IN' ? 'success' : status === 'CANCELLED' ? 'danger' : 'warning'}>{booking.status}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-[var(--muted-foreground)]">
                  <div>
                    <span className="block font-medium text-[var(--foreground)]">{dateLabel(booking.bookingDate)}</span>
                    <span className="font-mono tabular-nums">{booking.startTime || '—'}–{booking.endTime || '—'}</span>
                  </div>
                  <div className="text-right">
                    <span className="block font-mono font-semibold text-[var(--foreground)] tabular-nums">{booking.totalAmount == null ? 'Free' : `₹${Number(booking.totalAmount).toLocaleString('en-IN')}`}</span>
                    <span>{booking.paymentStatus || '—'}</span>
                  </div>
                </div>
                {canPayBooking(booking) || cancellable ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {canPayBooking(booking) ? <Button size="sm" disabled={Boolean(paymentBooking)} onClick={() => setPaymentBooking(booking)}>Pay or resume</Button> : null}
                    {cancellable ? <Button size="sm" variant="outline" disabled={busyId !== null || Boolean(paymentBooking)} onClick={() => setPendingCancel(booking)}>{busyId === booking.id ? 'Cancelling…' : 'Cancel booking'}</Button> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]"><th className="p-3.5 font-semibold">Facility</th><th className="p-3.5 font-semibold">Date and time</th><th className="p-3.5 font-semibold">Booking</th><th className="p-3.5 font-semibold">Payment</th><th className="p-3.5 font-semibold">Amount</th><th className="p-3.5 font-semibold">Action</th></tr></thead><tbody className="divide-y divide-[var(--border)]">{result.content.map((booking) => { const status = booking.status.toUpperCase(); const cancellable = ['PENDING', 'CONFIRMED', 'WAITLISTED'].includes(status); return <tr key={booking.id}><td className="p-3.5"><div className="font-medium text-[var(--foreground)]">{booking.resourceName}</div><div className="text-xs text-[var(--muted-foreground)]">{booking.resourceCategory || ''}</div></td><td className="p-3.5">{dateLabel(booking.bookingDate)}<div className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">{booking.startTime || '—'}–{booking.endTime || '—'}</div></td><td className="p-3.5"><div className="font-mono text-xs font-medium tabular-nums">{booking.bookingNumber || `#${booking.id}`}</div><div className="mt-1 flex flex-wrap items-center gap-1.5"><Badge variant={status === 'CONFIRMED' || status === 'CHECKED_IN' ? 'success' : status === 'CANCELLED' ? 'danger' : 'warning'}>{booking.status}</Badge>{booking.approvalStatus ? <span className="text-xs text-[var(--muted-foreground)]">{booking.approvalStatus}</span> : null}</div>{status === 'CANCELLED' && booking.cancellationFee != null ? <div className="mt-1 text-xs text-[var(--muted-foreground)] tabular-nums">Fee ₹{Number(booking.cancellationFee).toLocaleString('en-IN')}; refund ₹{Number(booking.refundAmount || 0).toLocaleString('en-IN')}</div> : null}</td><td className="p-3.5">{booking.paymentStatus || '—'}{booking.holdExpiresAt && ['PENDING', 'INITIATED'].includes(booking.paymentStatus || '') ? <div className="text-xs text-[var(--muted-foreground)]">Payment deadline {booking.holdExpiresAt.replace('T', ' ')}</div> : null}</td><td className="p-3.5 font-mono font-medium tabular-nums">{booking.totalAmount == null ? '—' : `₹${Number(booking.totalAmount).toLocaleString('en-IN')}`}</td><td className="p-3.5"><div className="flex flex-wrap gap-2">{canPayBooking(booking) ? <Button size="sm" disabled={Boolean(paymentBooking)} onClick={() => setPaymentBooking(booking)}>Pay or resume</Button> : null}{cancellable ? <Button size="sm" variant="outline" disabled={busyId !== null || Boolean(paymentBooking)} onClick={() => setPendingCancel(booking)}>{busyId === booking.id ? 'Cancelling…' : 'Cancel booking'}</Button> : null}{!cancellable && !canPayBooking(booking) ? '—' : null}</div></td></tr>; })}</tbody></table></div>
        <div className="flex items-center justify-between border-t border-[var(--border)] p-3.5"><span className="text-sm text-[var(--muted-foreground)] tabular-nums">Page {page + 1} of {Math.max(result.totalPages, 1)}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={loading || page === 0} onClick={() => setPage((value) => value - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={loading || page + 1 >= result.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div>
      </CardContent></Card>
    ) : null}
    <p className="text-xs text-slate-500">Cancellations are checked against booking ownership by the backend. The backend calculates any fee and refund.</p>
    <Modal
      open={pendingPaidSubmit}
      onClose={() => { if (!creating) setPendingPaidSubmit(false); }}
      title="Confirm paid booking request"
      description="Request this paid booking and review the server-calculated amount before making payment."
      size="sm"
      footer={
        <>
          <Button variant="outline" disabled={creating} onClick={() => setPendingPaidSubmit(false)}>Cancel</Button>
          <Button disabled={creating} onClick={() => { setPendingPaidSubmit(false); void submitBookingRequest(); }}>Request booking</Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">You will review the payable total before opening checkout.</p>
    </Modal>
    <Modal
      open={Boolean(pendingCancel)}
      onClose={() => { if (busyId === null) setPendingCancel(null); }}
      title="Cancel booking"
      description="Cancel this booking? The backend may apply a cancellation fee and calculate a refund based on its policy."
      size="sm"
      footer={
        <>
          <Button variant="outline" disabled={busyId !== null} onClick={() => setPendingCancel(null)}>Keep booking</Button>
          <Button variant="danger" disabled={busyId !== null} onClick={() => void confirmCancel()}>Cancel booking</Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{pendingCancel ? `${pendingCancel.resourceName} (${pendingCancel.bookingNumber || '#' + pendingCancel.id})` : ''}</p>
    </Modal>
  </div>;
}
