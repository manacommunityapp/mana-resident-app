import { useCallback, useEffect, useState } from 'react';
import {
  createProcurementHubApi,
  type BulkBuyCampaign,
  type ProcurementSupplierProduct,
  type ProcurementSupplierProfile,
} from '@manacommunityapp/api-sdk';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  PageHeader,
  Spinner,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const procApi = createProcurementHubApi(api);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const fmt = (n?: number | null) => money.format(Number(n ?? 0));

export default function ResidentProcurementPage() {
  const [tab, setTab] = useState<'bulkbuy' | 'suppliers'>('bulkbuy');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [campaigns, setCampaigns] = useState<BulkBuyCampaign[]>([]);
  const [suppliers, setSuppliers] = useState<ProcurementSupplierProfile[]>([]);
  const [products, setProducts] = useState<ProcurementSupplierProduct[]>([]);
  const [qtyMap, setQtyMap] = useState<Record<number, string>>({});
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [camps, sups, prods] = await Promise.all([
        procApi.getBulkBuyCampaigns().catch(() => []),
        procApi.getSuppliers({ verified: true, search: search.trim() || undefined }).catch(() => []),
        procApi.getAllProducts({ search: search.trim() || undefined }).catch(() => []),
      ]);
      setCampaigns(camps.filter((c) => c.status === 'ACTIVE' || c.status === 'COMMITTED'));
      setSuppliers(sups);
      setProducts(prods);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load BulkBuy and suppliers.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { void load(); }, [load]);

  async function commit(campaignId: number) {
    const qty = Number(qtyMap[campaignId] || 1);
    if (!Number.isFinite(qty) || qty < 1) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await procApi.commitToCampaign(campaignId, qty);
      setNotice('Your BulkBuy commitment has been recorded.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not commit to campaign.');
    } finally {
      setBusy(false);
    }
  }

  async function cancelCommitment(campaignId: number) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await procApi.cancelCampaignCommitment(campaignId);
      setNotice('Commitment cancelled.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel commitment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Mana BulkBuy & Local Suppliers"
          description="Pool household and business orders with neighbours to unlock wholesale price tiers."
        />
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading || busy}>Refresh</Button>
      </div>

      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={tab === 'bulkbuy' ? 'primary' : 'outline'} onClick={() => setTab('bulkbuy')}>
          BulkBuy Campaigns ({campaigns.length})
        </Button>
        <Button size="sm" variant={tab === 'suppliers' ? 'primary' : 'outline'} onClick={() => setTab('suppliers')}>
          Verified Suppliers ({suppliers.length})
        </Button>
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading community buying pools" /></div> : tab === 'bulkbuy' ? (
        campaigns.length === 0 ? <EmptyState title="No active BulkBuy pools" description="Active community and cross-community bulk buying campaigns appear here." /> : (
          <div className="grid gap-4 md:grid-cols-2">
            {campaigns.map((c) => {
              const pct = c.minOrderQuantity > 0 ? Math.min(100, Math.round((c.currentQuantity / c.minOrderQuantity) * 100)) : 0;
              return (
                <Card key={c.id}><CardContent className="space-y-3 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold">{c.title}</h3>
                    <div className="flex gap-1">
                      {c.crossCommunity && <Badge variant="success">Multi-Community</Badge>}
                      <Badge>{c.status}</Badge>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600">{c.productName} · {c.currentQuantity}/{c.minOrderQuantity} {c.unit} ({pct}% of minimum)</p>
                  <p className="text-sm font-semibold text-emerald-700">
                    Current tier: {fmt(c.currentEffectivePrice)} / {c.unit}
                    {c.retailPrice ? <span className="ml-2 font-normal text-slate-500 line-through">{fmt(c.retailPrice)}</span> : null}
                  </p>
                  {c.myCommitmentQuantity ? (
                    <div className="flex items-center justify-between rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                      <span>You committed {c.myCommitmentQuantity} {c.unit}</span>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void cancelCommitment(c.id)}>Leave</Button>
                    </div>
                  ) : null}
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      placeholder={`Qty (${c.unit})`}
                      value={qtyMap[c.id] || '5'}
                      onChange={(e) => setQtyMap((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    />
                    <Button disabled={busy} onClick={() => void commit(c.id)}>
                      {c.myCommitmentQuantity ? 'Update Qty' : 'Join Pool'}
                    </Button>
                  </div>
                </CardContent></Card>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2">
            <Input placeholder="Search suppliers or wholesale products..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <Button variant="outline" onClick={() => void load()}>Search</Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {suppliers.map((s) => (
              <Card key={s.id}><CardContent className="space-y-1 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">{s.businessName}</h3>
                  <Badge variant="success">Verified</Badge>
                </div>
                <p className="text-sm text-slate-600">{s.city || 'Local'} · {s.categories || 'General'}</p>
                <p className="text-xs text-slate-500">On-time {s.onTimeRate}% · {s.totalOrders} orders</p>
              </CardContent></Card>
            ))}
          </div>
          {products.length > 0 && (
            <div className="grid gap-3 md:grid-cols-3">
              {products.map((p) => (
                <Card key={p.id}><CardContent className="space-y-1 p-4">
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-sm text-emerald-700">{fmt(p.wholesalePrice)} / {p.unit}</p>
                  <p className="text-xs text-slate-500">MOQ {p.moq} {p.unit} · Lead {p.leadTimeDays}d</p>
                </CardContent></Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
