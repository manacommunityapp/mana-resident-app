import { useEffect, useState } from 'react';
import { createUnifiedPaymentApi, type MarketplaceCheckoutOptions, type UnifiedPaymentOrder } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, Modal, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { openHostedCheckout, supportsHostedGateway, type HostedGateway } from './lib/hostedCheckout';

const payments = createUnifiedPaymentApi(api);
const money = (value: number | string) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR' }).format(Number(value));
const openStatuses = ['INITIATED', 'PENDING', 'EXPIRED'];
const paymentComplete = ['SUCCESS', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'];

function rawKey(order: UnifiedPaymentOrder, userId: string) {
  const prefix = 'u' + userId + '-';
  return order.idempotencyKey.startsWith(prefix) ? order.idempotencyKey.slice(prefix.length) : undefined;
}

export default function ReferencePaymentPanel({ referenceType, referenceId, referenceLabel, amount, communityId, userId, options, onClose, onPaid }: {
  referenceType: 'AMENITY_BOOKING' | 'EVENT_REGISTRATION';
  referenceId: number;
  referenceLabel: string;
  amount: number;
  communityId: number;
  userId: string;
  options: MarketplaceCheckoutOptions;
  onClose(): void;
  onPaid(): void;
}) {
  const gateways = options.gatewayOptions.filter(supportsHostedGateway);
  const [gateway, setGateway] = useState<HostedGateway | ''>(
    supportsHostedGateway(options.defaultGateway) && gateways.includes(options.defaultGateway) ? options.defaultGateway : gateways[0] ?? ''
  );
  const [history, setHistory] = useState<UnifiedPaymentOrder[]>([]);
  const [order, setOrder] = useState<UnifiedPaymentOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadHistory() {
    const rows = await payments.getOrdersForReference(referenceType, referenceId);
    const sorted = [...rows].sort((a, b) => b.id - a.id);
    setHistory(sorted);
    return sorted;
  }

  useEffect(() => {
    let active = true;
    payments.getOrdersForReference(referenceType, referenceId).then((rows) => {
      if (active) {
        setHistory([...rows].sort((a, b) => b.id - a.id));
        const open = rows.find((row) => openStatuses.includes(row.status));
        if (open && supportsHostedGateway(open.gateway)) setGateway(open.gateway);
      }
    }).catch(() => {
      if (active) setError('Could not load payment history. Try again before paying.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [referenceType, referenceId]);

  async function prepare() {
    if (!gateway || busy || !Number.isFinite(amount) || amount <= 0) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const rows = await loadHistory();
      if (rows.some((row) => paymentComplete.includes(row.status))) {
        setNotice('A previous payment has already been captured. Refresh the reservation status.');
        return;
      }
      const open = rows.filter((row) => openStatuses.includes(row.status));
      if (open.length > 1) throw new Error('Multiple unresolved payment attempts exist. Contact support before making another payment.');
      const existing = open[0];
      let selectedGateway = gateway;
      let idempotencyKey = (referenceType === 'AMENITY_BOOKING' ? 'amenity-' : 'event-registration-') + referenceId + '-after-' + (rows[0]?.id ?? 'first');
      if (existing) {
        if (!supportsHostedGateway(existing.gateway)) throw new Error('An existing payment uses another gateway. Complete it through that payment workflow.');
        selectedGateway = existing.gateway;
        const previousKey = rawKey(existing, userId);
        if (!previousKey && existing.status === 'EXPIRED') throw new Error('This expired payment cannot be resumed here. Contact support.');
        idempotencyKey = previousKey ?? '';
        if (existing.status === 'EXPIRED') {
          const verified = await payments.verifyPayment(existing.id);
          if (paymentComplete.includes(verified.status)) {
            setNotice('Payment was captured. Refresh the reservation status.');
            await loadHistory();
            return;
          }
          if (verified.status !== 'EXPIRED') throw new Error('Payment status changed. Refresh before continuing.');
        }
      }

      const prepared = await payments.createOrder({
        communityId,
        gateway: selectedGateway,
        referenceType,
        referenceId,
        amount,
        idempotencyKey: idempotencyKey || undefined,
      });
      if (prepared.referenceId !== referenceId || prepared.referenceType !== referenceType) {
        throw new Error('The payment order does not match this reservation.');
      }
      setOrder(prepared);
      await loadHistory();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not prepare payment.');
    } finally { setBusy(false); }
  }

  async function verify(id: number, verification?: Parameters<typeof payments.verifyPayment>[1]) {
    const verified = await payments.verifyPayment(id, verification);
    setOrder(verified);
    await loadHistory();
    if (verified.status === 'SUCCESS') {
      setNotice('Payment confirmed by the backend.');
      onPaid();
    } else {
      setNotice('Payment status: ' + verified.status.replaceAll('_', ' ') + '. Refresh before attempting another payment.');
    }
  }

  const [confirmPayOpen, setConfirmPayOpen] = useState(false);

  async function checkout() {
    if (!order || busy || !openStatuses.includes(order.status)) return;
    if (!supportsHostedGateway(order.gateway)) { setError('The backend returned an unsupported gateway.'); return; }
    setConfirmPayOpen(true);
  }

  async function confirmCheckout() {
    if (!order || busy || !openStatuses.includes(order.status)) return;
    setConfirmPayOpen(false);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      let verification: Parameters<typeof payments.verifyPayment>[1];
      try { verification = await openHostedCheckout(order); }
      catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Checkout could not be completed.');
      }
      await verify(order.id, verification);
    } catch (cause) {
      setOrder(null);
      setError(cause instanceof Error ? cause.message : 'Payment status is unavailable. Refresh before retrying.');
    } finally { setBusy(false); }
  }

  async function checkStatus() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const rows = await loadHistory();
      const latest = rows[0];
      if (!latest) { setNotice('No payment attempts yet.'); return; }
      if (latest.status === 'SUCCESS') { setNotice('Payment confirmed by the backend.'); onPaid(); return; }
      await verify(latest.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not check payment status.');
    } finally { setBusy(false); }
  }

  const captured = history.some((row) => paymentComplete.includes(row.status));
  const payable = order && supportsHostedGateway(order.gateway) && ['INITIATED', 'PENDING'].includes(order.status) &&
    Number.isFinite(Number(order.grossAmount)) && Number(order.grossAmount) > 0 &&
    (order.gateway === 'CASHFREE' ? Boolean(order.paymentSessionId) : Boolean(order.gatewayKeyId && order.gatewayOrderId));

  return <Card><CardContent className="space-y-4 p-5">
    <PageHeader title={'Payment for ' + referenceLabel} description="Review the server-calculated amount before opening the payment gateway." actions={<Button variant="outline" disabled={busy} onClick={onClose}>Close</Button>} />
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {loading ? <Spinner label="Loading payment history" /> : <>
      <p className="text-sm">Reservation amount: <strong>{money(amount)}</strong></p>
      {history.length > 0 && <div className="space-y-2 rounded-lg border border-slate-200 p-3">
        <h3 className="font-semibold">Payment attempts</h3>
        {history.slice(0, 5).map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>#{row.id} · {row.gateway} · {money(row.grossAmount)}</span>
          <Badge variant={row.status === 'SUCCESS' ? 'success' : 'default'}>{row.status.replaceAll('_', ' ')}</Badge>
        </div>)}
      </div>}
      {!captured && <>
        <label className="block max-w-sm space-y-1 text-sm">Payment gateway
          <select className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3" value={gateway} disabled={busy || openStatuses.some((status) => history.some((row) => row.status === status))} onChange={(event) => setGateway(event.target.value as HostedGateway)}>
            <option value="">Select gateway</option>
            {gateways.map((item) => <option key={item} value={item}>{item === 'CASHFREE' ? 'Cashfree' : 'Razorpay'}</option>)}
          </select>
        </label>
        {order && <dl className="grid gap-2 rounded-lg border border-slate-200 p-3 text-sm sm:grid-cols-3">
          <div><dt className="text-slate-500">Amount</dt><dd>{money(order.amount)}</dd></div>
          <div><dt className="text-slate-500">Convenience fee</dt><dd>{money(order.convenienceFeeAmount)}</dd></div>
          <div><dt className="text-slate-500">Total payable</dt><dd className="font-semibold">{money(order.grossAmount)}</dd></div>
        </dl>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy || !gateway} onClick={() => void prepare()}>{busy ? 'Working…' : 'Prepare or resume payment'}</Button>
          {payable && <Button disabled={busy} onClick={() => void checkout()}>Pay {money(order.grossAmount)}</Button>}
          <Button variant="outline" disabled={busy} onClick={() => void checkStatus()}>Check payment status</Button>
        </div>
      </>}
      {captured && <Button variant="outline" disabled={busy} onClick={() => void checkStatus()}>Refresh reservation payment status</Button>}
    </>}
    <p className="text-xs text-slate-500">Payment confirmation comes from the backend. If checkout closes or remains pending, check its status before retrying.</p>
    <Modal
      open={confirmPayOpen}
      onClose={() => { if (!busy) setConfirmPayOpen(false); }}
      title="Continue to payment gateway"
      description={order ? `Continue to ${order.gateway} to pay ${money(order.grossAmount)} for ${referenceLabel}?` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={() => setConfirmPayOpen(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void confirmCheckout()}>Continue</Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">You will be returned here for backend verification after checkout.</p>
    </Modal>
  </CardContent></Card>;
}
