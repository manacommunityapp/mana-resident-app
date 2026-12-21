import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createCommunityFacilitiesApi, type PageResponse, type ResidentFacilityBooking } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

const facilitiesApi = createCommunityFacilitiesApi(api);

function dateLabel(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
}

export default function ResidentBookingsPage() {
  const [result, setResult] = useState<PageResponse<ResidentFacilityBooking> | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try { setResult(await facilitiesApi.getMyBookings(page, 10)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Your bookings could not be loaded.'); }
    finally { setLoading(false); }
  }, [page]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function cancel(booking: ResidentFacilityBooking) {
    if (!window.confirm('Cancel this booking? The backend may apply a cancellation fee and calculate a refund based on its policy.')) return;
    setBusyId(booking.id); setError('');
    try {
      await facilitiesApi.cancelMyBooking(booking.id, 'Cancelled by resident');
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The booking could not be cancelled.'); }
    finally { setBusyId(null); }
  }

  return <div className="space-y-5">
    <PageHeader title="My facility bookings" description="View bookings made with your Mana account in the active community." />
    {error ? <Card><CardContent className="space-y-3 p-5"><p role="alert" className="text-sm text-red-700">{error}</p><Button size="sm" variant="outline" onClick={() => void refresh()}>Try again</Button></CardContent></Card> : null}
    {loading ? <Card><CardContent className="grid min-h-36 place-items-center p-5"><Spinner label="Loading your bookings" /></CardContent></Card> : !error && !result?.content.length ? <Card><CardContent className="p-5 text-sm text-slate-600">You have no facility bookings yet.</CardContent></Card> : null}
    {!loading && !error && result?.content.length ? <Card><CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-3">Facility</th><th className="p-3">Date and time</th><th className="p-3">Booking</th><th className="p-3">Payment</th><th className="p-3">Amount</th><th className="p-3">Action</th></tr></thead><tbody>{result.content.map((booking) => { const status = booking.status.toUpperCase(); const cancellable = !['CANCELLED', 'CHECKED_IN', 'COMPLETED'].includes(status); return <tr key={booking.id} className="border-b last:border-0"><td className="p-3"><div className="font-medium">{booking.resourceName}</div><div className="text-xs text-slate-500">{booking.resourceCategory || ''}</div></td><td className="p-3">{dateLabel(booking.bookingDate)}<div className="text-xs text-slate-500">{booking.startTime || '—'}–{booking.endTime || '—'}</div></td><td className="p-3"><div>{booking.bookingNumber || `#${booking.id}`}</div><div className="text-xs text-slate-500">{booking.status}{booking.approvalStatus ? ` · ${booking.approvalStatus}` : ''}</div>{status === 'CANCELLED' && booking.cancellationFee != null ? <div className="text-xs text-slate-500">Fee ₹{Number(booking.cancellationFee).toLocaleString()}; refund ₹{Number(booking.refundAmount || 0).toLocaleString()}</div> : null}</td><td className="p-3">{booking.paymentStatus || '—'}</td><td className="p-3">{booking.totalAmount == null ? '—' : `₹${Number(booking.totalAmount).toLocaleString()}`}</td><td className="p-3">{cancellable ? <Button size="sm" variant="outline" disabled={busyId === booking.id} onClick={() => void cancel(booking)}>{busyId === booking.id ? 'Cancelling…' : 'Cancel booking'}</Button> : '—'}</td></tr>; })}</tbody></table></div><div className="flex items-center justify-between border-t p-3"><span className="text-sm text-slate-500">Page {page + 1} of {Math.max(result.totalPages, 1)}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={loading || page === 0} onClick={() => setPage((value) => value - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={loading || page + 1 >= result.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div></CardContent></Card> : null}
    <p className="text-xs text-slate-500">Cancellations are checked against booking ownership by the backend. The backend calculates any fee and refund.</p>
  </div>;
}
