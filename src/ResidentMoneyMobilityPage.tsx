import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type { BbpsBillerSummary, SchoolBusSummary, SmartMeterSummary, VoucherSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);

export default function ResidentMoneyMobilityPage() {
  const [balance, setBalance] = useState(0);
  const [topUpAmt, setTopUpAmt] = useState('500');
  const [billers, setBillers] = useState<BbpsBillerSummary[]>([]);
  const [vouchers, setVouchers] = useState<VoucherSummary[]>([]);
  const [buses, setBuses] = useState<SchoolBusSummary[]>([]);
  const [meters, setMeters] = useState<SmartMeterSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [w, bb, v, sb, sm] = await Promise.all([
        eco.getManaPayWallet().catch(() => ({ balance: 0 })),
        eco.getBbpsBillers().catch(() => []),
        eco.getVouchers().catch(() => []),
        eco.getSchoolBuses().catch(() => []),
        eco.getSmartMeters().catch(() => []),
      ]);
      setBalance(Number(w?.balance ?? 0));
      setBillers(Array.isArray(bb) ? bb : []);
      setVouchers(Array.isArray(v) ? v : []);
      setBuses(Array.isArray(sb) ? sb : []);
      setMeters(Array.isArray(sm) ? sm : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function doTopUp(event: FormEvent) {
    event.preventDefault();
    const amt = Number(topUpAmt);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setBusy(true);
    try {
      const res = await eco.topUpWallet(amt);
      if (res?.balance != null) setBalance(Number(res.balance));
      else setBalance((b) => b + amt);
      setNotice(`Wallet topped up by ₹${amt}.`);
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
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Mana Pay Balance" value={`₹${balance.toLocaleString()}`} />
        <StatCard label="BBPS Billers" value={String(billers.length)} />
        <StatCard label="School Buses" value={String(buses.length)} />
        <StatCard label="Smart Meters" value={String(meters.length)} />
      </div>

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Top up Mana Pay Wallet</h2>
        <form className="flex flex-wrap gap-2" onSubmit={doTopUp}>
          <Input type="number" min="10" placeholder="Amount ₹" value={topUpAmt} onChange={(e) => setTopUpAmt(e.target.value)} />
          <Button size="sm" type="submit" disabled={busy}>Add money</Button>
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
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void eco.claimVoucher(v.id).then(() => setNotice(`Claimed voucher ${v.code}.`))}>Claim</Button>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
