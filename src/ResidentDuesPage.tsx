import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { UnifiedPaymentOrder } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, EmptyState, Input, Modal, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { downloadFile } from './lib/downloadFile';
import { amountToPay, canPayOnline, isLate, owed, totalOwed, type Bill, type PaymentStart } from './lib/dues';
import { openHostedCheckout } from './lib/hostedCheckout';
import { localDate } from './lib/localDate';

const BASE = '/finance/maintenance';
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
type Notice = { variant: 'success' | 'error' | 'info'; text: string };

function day(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { dateStyle: 'medium' });
}
function textOf(cause: unknown): string {
  return cause instanceof Error && cause.message ? cause.message : 'Something went wrong. Please try again.';
}

function PayDialog({ bill, wallet, onClose, onPaid }: { bill: Bill; wallet: number | null; onClose(): void; onPaid(notice: Notice): void }) {
  const [amount, setAmount] = useState(String(owed(bill)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(pay: (value: number) => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await pay(amountToPay(bill, amount));
    } catch (cause) {
      setError(textOf(cause));
    } finally {
      setBusy(false);
    }
  }

  const fromWallet = () => run(async (value) => {
    if (wallet !== null && value > wallet) throw new Error(`Your wallet has ${money.format(wallet)}.`);
    const result = await api.post<{ receiptNumber?: string }>(`${BASE}/pay-wallet/${bill.id}`, { partAmount: value });
    onPaid({ variant: 'success', text: `${money.format(value)} was paid from your wallet.${result.receiptNumber ? ` Receipt ${result.receiptNumber}.` : ''}` });
  });

  const online = () => run(async (value) => {
    const start = await api.post<PaymentStart & { gateway?: string | null; paymentSessionId?: string | null }>(`${BASE}/pay/${bill.id}`, { amount: value });
    if (!canPayOnline(start)) throw new Error('Online payment is not set up for your community yet. Pay from your wallet or at the society office.');
    const gateway = start.gateway?.toUpperCase() === 'CASHFREE' ? 'CASHFREE' : 'RAZORPAY';
    const paid = await openHostedCheckout({
      gateway,
      gatewayOrderId: start.orderId,
      gatewayKeyId: start.key,
      paymentSessionId: start.paymentSessionId ?? undefined,
      grossAmount: start.amount ?? value,
      currency: start.currency || 'INR',
    } as UnifiedPaymentOrder);
    if (gateway === 'CASHFREE') {
      onPaid({ variant: 'info', text: 'Checkout closed. Refresh your dues to confirm the latest payment status.' });
      return;
    }
    if (!paid) throw new Error('The payment was not finished. Nothing was charged to this bill.');
    try {
      const result = await api.post<{ receiptNumber?: string }>(`${BASE}/verify`, {
        billId: bill.id, orderId: paid.razorpayOrderId, paymentId: paid.razorpayPaymentId, signature: paid.razorpaySignature, method: gateway, amount: start.amount ?? value,
      });
      onPaid({ variant: 'success', text: `${money.format(start.amount ?? value)} was paid.${result.receiptNumber ? ` Receipt ${result.receiptNumber}.` : ''}` });
    } catch (cause) {
      // The money has left the account by now, so paying again would charge twice.
      onPaid({ variant: 'error', text: `Your payment ${paid.razorpayPaymentId} went through, but the bill was not updated: ${textOf(cause)} Do not pay again. Give this payment number to the society office.` });
    }
  });

  return (
    <Modal open title={`Pay ${bill.monthYear || bill.billNumber || 'bill'}`} description={`${money.format(owed(bill))} is left to pay.`} closeOnBackdropClick={false} onClose={() => { if (!busy) onClose(); }}>
      <form className="space-y-4" onSubmit={(event: FormEvent) => { event.preventDefault(); void online(); }}>
        <label className="block text-sm"><span className="font-medium">Amount (₹)</span>
          <Input className="mt-1" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          <span className="mt-1 block text-xs text-slate-500">You can pay a part now and the rest later.</span>
        </label>
        {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          {wallet ? <Button type="button" variant="outline" disabled={busy} onClick={() => void fromWallet()}>Pay from wallet ({money.format(wallet)})</Button> : null}
          <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Pay online'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function ResidentDuesPage() {
  const [pending, setPending] = useState<Bill[] | null>(null);
  const [history, setHistory] = useState<Bill[] | null>(null);
  const [wallet, setWallet] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [paying, setPaying] = useState<Bill | null>(null);
  const [downloading, setDownloading] = useState('');

  const load = useCallback(async () => {
    const [open, past, balance] = await Promise.allSettled([
      api.get<Bill[] | null>(`${BASE}/bills/pending`),
      api.get<Bill[] | null>(`${BASE}/bills/history`),
      api.get<{ balance?: number | null } | null>(`${BASE}/wallet/balance`),
    ]);
    if (open.status === 'fulfilled') setPending(open.value ?? []);
    if (past.status === 'fulfilled') setHistory((past.value ?? []).filter((bill) => bill.status?.toUpperCase() === 'PAID'));
    // A community without wallets still has bills, so a missing balance is not a problem to report.
    setWallet(balance.status === 'fulfilled' ? balance.value?.balance ?? null : null);
    const failed = [open, past].find((result) => result.status === 'rejected');
    setError(failed?.status === 'rejected' ? textOf(failed.reason) : '');
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function save(key: string, path: string, name: string) {
    setDownloading(key);
    setNotice(null);
    try {
      await downloadFile(path, name, `${BASE}/bills/pending`);
    } catch (cause) {
      setNotice({ variant: 'error', text: textOf(cause) });
    } finally {
      setDownloading('');
    }
  }

  const today = localDate();
  if (loading) return <div className="grid min-h-64 place-items-center"><Spinner label="Loading your society dues" /></div>;
  const late = pending?.filter((bill) => isLate(bill, today)).length ?? 0;
  const nextDue = pending?.map((bill) => bill.dueDate ?? '').filter(Boolean).sort()[0];
  return (
    <div className="space-y-5">
      <PageHeader title="Society dues" description="Your maintenance bills, payments and receipts."
        actions={<Button size="sm" variant="outline" disabled={downloading !== '' || !(pending?.length || history?.length)} onClick={() => void save('statement', `${BASE}/bills/statement`, `society-dues-${today}.csv`)}>Download statement</Button>} />
      {notice ? <NotificationBanner variant={notice.variant}>{notice.text}</NotificationBanner> : null}
      {error ? <NotificationBanner variant="error"><span className="flex flex-wrap items-center gap-3">Some of your bills did not load: {error} <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button></span></NotificationBanner> : null}
      {pending ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="To pay" value={money.format(totalOwed(pending))} helper={late ? `${late} bill${late === 1 ? ' is' : 's are'} late` : undefined} />
          <StatCard label="Pay by" value={nextDue ? day(nextDue) : 'Nothing due'} />
          <StatCard label="Community wallet" value={wallet === null ? 'Not available' : money.format(wallet)} />
        </div>
      ) : null}

      {pending ? <section className="space-y-3">
        <h2 className="font-semibold">To pay</h2>
        {pending.length === 0 ? <EmptyState title="Nothing to pay" description="New bills from your society appear here." /> : pending.map((bill) => (
          <Card key={bill.id}><CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{bill.monthYear || 'Bill'} {isLate(bill, today) ? <Badge variant="danger">Late</Badge> : (bill.paidAmount ?? 0) > 0 ? <Badge variant="warning">Part paid</Badge> : null}</h3>
                <p className="text-sm text-slate-600">{bill.billNumber} · Pay by {day(bill.dueDate)}</p>
              </div>
              <p className="text-lg font-semibold">{money.format(owed(bill))}</p>
            </div>
            {bill.charges?.length ? <dl className="grid gap-1 text-sm">
              {bill.charges.map((charge, index) => <div key={index} className="flex justify-between gap-3"><dt className="text-slate-600">{charge.item}</dt><dd>{money.format(charge.amount)}</dd></div>)}
              {(bill.paidAmount ?? 0) > 0 ? <div className="flex justify-between gap-3"><dt className="text-slate-600">Already paid</dt><dd>−{money.format(bill.paidAmount!)}</dd></div> : null}
            </dl> : null}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" aria-label={`Pay ${bill.monthYear || bill.billNumber}`} onClick={() => { setNotice(null); setPaying(bill); }}>Pay</Button>
              <Button size="sm" variant="outline" disabled={downloading !== ''} aria-label={`Download bill for ${bill.monthYear || bill.billNumber}`} onClick={() => void save(bill.id, `${BASE}/invoices/${bill.id}/pdf`, `bill-${bill.billNumber || bill.id}.pdf`)}>Download bill</Button>
            </div>
          </CardContent></Card>
        ))}
      </section> : null}

      {history ? <section className="space-y-3">
        <h2 className="font-semibold">Paid</h2>
        {history.length === 0 ? <p className="text-sm text-slate-600">Bills you have paid appear here with their receipts.</p> : (
          <Card><CardContent className="divide-y p-0">
            {history.map((bill) => (
              <div key={bill.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <div><p className="font-medium">{bill.monthYear}</p><p className="text-slate-600">{bill.billNumber} · Paid {day(bill.paidAt)}</p></div>
                <div className="flex items-center gap-3"><span className="font-medium">{money.format(bill.totalAmount ?? 0)}</span>
                  <Button size="sm" variant="outline" disabled={downloading !== ''} aria-label={`Download receipt for ${bill.monthYear || bill.billNumber}`} onClick={() => void save(bill.id, `${BASE}/receipt/${bill.id}/pdf`, `receipt-${bill.billNumber || bill.id}.pdf`)}>Receipt</Button></div>
              </div>
            ))}
          </CardContent></Card>
        )}
      </section> : null}
      {paying ? <PayDialog key={paying.id} bill={paying} wallet={wallet} onClose={() => setPaying(null)} onPaid={(result) => { setPaying(null); setNotice(result); void load(); }} /> : null}
    </div>
  );
}
