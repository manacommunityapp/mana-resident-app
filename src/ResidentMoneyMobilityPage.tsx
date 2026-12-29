import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type { BbpsBillerSummary, SchoolBusSummary, SmartMeterSummary, VoucherSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Select, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { buildStatementPath, CHARGE_CATEGORY_OPTIONS, resolveBillChargeLines, type MaintenanceBillItem } from './lib/maintenanceBills';

const eco = createEcosystemApi(api);
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'Please try again.');

export default function ResidentMoneyMobilityPage() {
  // null means the reading could not be loaded, which is not the same as zero.
  const [balance, setBalance] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [topUpAmt, setTopUpAmt] = useState('500');
  const [billers, setBillers] = useState<BbpsBillerSummary[] | null>(null);
  const [vouchers, setVouchers] = useState<VoucherSummary[]>([]);
  const [buses, setBuses] = useState<SchoolBusSummary[]>([]);
  const [meters, setMeters] = useState<SmartMeterSummary[]>([]);
  const [pendingBills, setPendingBills] = useState<MaintenanceBillItem[]>([]);
  const [paidBills, setPaidBills] = useState<MaintenanceBillItem[]>([]);
  const [billsTab, setBillsTab] = useState<'pending' | 'history'>('pending');
  const [statementCategory, setStatementCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [w, bb, v, sb, sm, pb, hb] = await Promise.all([
        eco.getManaPayWallet().catch(() => null),
        eco.getBbpsBillers().catch(() => null),
        eco.getVouchers().catch(() => []),
        eco.getSchoolBuses().catch(() => []),
        eco.getSmartMeters().catch(() => []),
        api.get<MaintenanceBillItem[]>('/finance/maintenance/bills/pending').catch(() => []),
        api.get<MaintenanceBillItem[]>('/finance/maintenance/bills/history').catch(() => []),
      ]);
      setBalance(w ? Number(w.balance) : null);
      setBillers(bb);
      setVouchers(Array.isArray(v) ? v : []);
      setBuses(Array.isArray(sb) ? sb : []);
      setMeters(Array.isArray(sm) ? sm : []);
      setPendingBills(Array.isArray(pb) ? pb : []);
      setPaidBills(Array.isArray(hb) ? hb : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function downloadMaintenanceFile(path: string, filename: string) {
    setBusy(true);
    setError('');
    try {
      const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
      const res = await fetch(`${base}${path}`, {
        credentials: 'include',
        headers: { 'X-Mana-Portal': 'resident', 'X-Platform': 'web' },
      });
      if (!res.ok) throw new Error(`Download failed (${res.status}).`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice(`Downloaded ${filename}.`);
    } catch (cause) {
      setError(`Could not download ${filename}. ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  async function doTopUp(event: FormEvent) {
    event.preventDefault();
    const amt = Number(topUpAmt);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const topUp = await eco.topUpWallet(amt);
      setNotice(`Top-up request #${topUp.id} for ₹${topUp.amount} created. It is not paid yet, so your balance has not changed.`);
    } catch (cause) {
      setError(`Could not create the top-up. ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mana Pay, Utilities & Mobility"
        description="Wallet top-ups, BBPS utility billers, school bus tracking, smart meters, and vouchers."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Mana Pay Balance" value={balance == null ? 'Unavailable' : `₹${balance.toLocaleString()}`} />
        <StatCard label="Pending Maintenance Bills" value={String(pendingBills.length)} />
        <StatCard label="BBPS Billers" value={String(billers?.length ?? 'Unavailable')} />
        <StatCard label="School Buses / Meters" value={`${buses.length} / ${meters.length}`} />
      </div>

      <Card><CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Society Maintenance Bills &amp; Itemized Statement</h2>
            <p className="text-xs text-slate-500">View per-head charge breakdowns, download PDF invoices/receipts, or export a category-filtered CSV statement.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select aria-label="Filter statement charge category" value={statementCategory} onChange={(e) => setStatementCategory(e.target.value)}>
              {CHARGE_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value || 'ALL'} value={opt.value}>{opt.label}</option>
              ))}
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void downloadMaintenanceFile(
                buildStatementPath(statementCategory),
                `maintenance-statement${statementCategory ? '-' + statementCategory.toLowerCase() : ''}.csv`,
              )}
            >
              Export Statement CSV
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={billsTab === 'pending' ? 'primary' : 'outline'} onClick={() => setBillsTab('pending')}>
            Pending ({pendingBills.length})
          </Button>
          <Button size="sm" variant={billsTab === 'history' ? 'primary' : 'outline'} onClick={() => setBillsTab('history')}>
            Paid History ({paidBills.length})
          </Button>
          {pendingBills.length > 0 ? <Link to="/society-dues" className="text-sm font-medium text-[var(--primary)] underline">Pay these bills</Link> : null}
        </div>
        {loading ? <Spinner label="Loading maintenance bills" /> : (() => {
          const rows = billsTab === 'pending' ? pendingBills : paidBills;
          if (rows.length === 0) {
            return <p className="text-sm text-slate-500">{billsTab === 'pending' ? 'No pending society maintenance dues.' : 'No paid maintenance bills recorded yet.'}</p>;
          }
          return (
            <div className="space-y-3">
              {rows.map((bill) => {
                const lines = resolveBillChargeLines(bill);
                const docPath = billsTab === 'pending'
                  ? `/finance/maintenance/invoices/${encodeURIComponent(bill.id)}/pdf`
                  : `/finance/maintenance/receipt/${encodeURIComponent(bill.id)}/pdf`;
                const docName = billsTab === 'pending' ? `invoice-${bill.id}.pdf` : `receipt-${bill.id}.pdf`;
                return (
                  <div key={bill.id} className="rounded-lg border border-slate-200 p-4 text-sm space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold">{bill.billNumber || `Bill #${bill.id}`}</span>
                        {bill.monthYear ? <span className="ml-2 text-xs text-slate-500">{bill.monthYear}</span> : null}
                        {bill.dueDate ? <span className="ml-2 text-xs text-slate-500">Due {bill.dueDate}</span> : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={bill.status === 'PAID' ? 'success' : 'warning'}>{bill.status}</Badge>
                        <span className="font-semibold">₹{Number(bill.totalAmount ?? 0).toLocaleString()}</span>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void downloadMaintenanceFile(docPath, docName)}>
                          {billsTab === 'pending' ? 'Invoice PDF' : 'Receipt PDF'}
                        </Button>
                      </div>
                    </div>
                    {lines.length > 0 ? (
                      <ul className="grid gap-1 rounded bg-slate-50 p-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
                        {lines.map((line, i) => (
                          <li key={`${line.item}-${i}`} className="flex items-center justify-between gap-2">
                            <span className="text-slate-600">{line.item}</span>
                            <span className="font-medium">₹{Number(line.amount).toLocaleString()}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {bill.dueAmount != null && Number(bill.dueAmount) > 0 && billsTab === 'pending' ? (
                      <p className="text-xs text-amber-700">
                        Outstanding: ₹{Number(bill.dueAmount).toLocaleString()}
                        {bill.arrears && Number(bill.arrears) > 0 ? ` (prior arrears: ₹${Number(bill.arrears).toLocaleString()})` : ''}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </CardContent></Card>

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Top up Mana Pay Wallet</h2>
        <form className="flex flex-wrap gap-2" onSubmit={doTopUp}>
          <Input type="number" min="10" placeholder="Amount ₹" value={topUpAmt} onChange={(e) => setTopUpAmt(e.target.value)} />
          <Button size="sm" type="submit" disabled={busy}>Request top-up</Button>
        </form>
      </CardContent></Card>

      {loading ? <Spinner label="Loading wallet & mobility" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">School Buses & Mobility</h2>
            {buses.length === 0 ? <p className="text-sm text-slate-500">No buses assigned to this community.</p> : buses.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{b.busNumber}</strong> · {b.routeName || 'Main Route'}</span>
                <Badge variant="success">{b.status || 'ON_ROUTE'}</Badge>
              </div>
            ))}
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Available Vouchers</h2>
            {vouchers.length === 0 ? <p className="text-sm text-slate-500">No active vouchers right now.</p> : vouchers.map((v) => (
              <div key={v.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{v.title}</strong> ({v.code}) · ₹{v.discountValue}</span>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void eco.claimVoucher(v.id).then(() => setNotice(`Claimed voucher ${v.code}.`), (cause) => setError(`Could not claim the voucher. ${errorText(cause)}`))}>Claim</Button>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
