import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  NotificationBanner,
  PageHeader,
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { unavailableReason } from './lib/availability';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';

export type DealsTab = 'offers' | 'claims' | 'demand' | 'loyalty';

type AnyRec = Record<string, unknown>;

const TABS: { id: DealsTab; label: string }[] = [
  { id: 'offers', label: 'Offers & Flash Sales' },
  { id: 'claims', label: 'My Claims' },
  { id: 'demand', label: 'Demand Pools' },
  { id: 'loyalty', label: 'Loyalty & Rewards' },
];

function asList(value: unknown): AnyRec[] {
  if (Array.isArray(value)) return value as AnyRec[];
  if (value && typeof value === 'object') {
    const obj = value as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

export default function ResidentDealsPage({
  initialTab = 'offers',
  onTabChange,
}: {
  initialTab?: DealsTab;
  onTabChange?: (tab: DealsTab) => void;
}) {
  const [tab, setTab] = useState<DealsTab>(initialTab);
  const [offers, setOffers] = useState<AnyRec[]>([]);
  const [flashSales, setFlashSales] = useState<AnyRec[]>([]);
  const [claims, setClaims] = useState<AnyRec[]>([]);
  const [pools, setPools] = useState<AnyRec[]>([]);
  const [loyaltyPrograms, setLoyaltyPrograms] = useState<AnyRec[]>([]);
  const [loyaltyInfo, setLoyaltyInfo] = useState<AnyRec | null>(null);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const selectTab = (next: DealsTab) => {
    setTab(next);
    onTabChange?.(next);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [oRes, fsRes, cRes, pRes, lpRes, liRes] = await Promise.allSettled([
      api.get<unknown>('/offers'),
      api.get<unknown>('/commerce/flash-sales/active'),
      api.get<unknown>('/offers/my-claims'),
      api.get<unknown>('/offers/demand'),
      api.get<unknown>('/food/loyalty/programs'),
      api.get<unknown>('/food/loyalty/my-info'),
    ]);
    setProblems(findLoadProblems(['offers', 'flash sales', 'my claims', 'demand pools', 'loyalty info'], [oRes, fsRes, cRes, pRes, liRes]));
    if (oRes.status === 'fulfilled') setOffers(asList(oRes.value));
    if (fsRes.status === 'fulfilled') setFlashSales(asList(fsRes.value));
    if (cRes.status === 'fulfilled') setClaims(asList(cRes.value));
    if (pRes.status === 'fulfilled') setPools(asList(pRes.value));
    if (lpRes.status === 'fulfilled') {
      setLoyaltyPrograms(asList(lpRes.value));
      setLoyaltyError(null);
    } else {
      setLoyaltyPrograms([]);
      setLoyaltyError(unavailableReason(lpRes.reason, 'Loyalty & Rewards'));
    }
    if (liRes.status === 'fulfilled' && liRes.value && typeof liRes.value === 'object') {
      const val = liRes.value as AnyRec;
      setLoyaltyInfo(val.data && typeof val.data === 'object' ? (val.data as AnyRec) : val);
    } else {
      setLoyaltyInfo(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function runAction(successText: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: successText });
      await loadAll();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Action failed. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Offers, Deals & Rewards"
          description="Claim local business offers, catch active flash sales, join community demand pools, and track loyalty points."
        />
        <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading || busy}>
          Refresh
        </Button>
      </div>

      {notice ? (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      ) : null}

      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Local offers" value={loading ? '…' : String(offers.length)} />
        <StatCard label="Flash sales" value={loading ? '…' : String(flashSales.length)} />
        <StatCard label="My claims" value={loading ? '…' : String(claims.length)} />
        <StatCard label="Demand pools" value={loading ? '…' : String(pools.length)} />
      </div>

      <div role="tablist" aria-label="Deals sections" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(item.id)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                active
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card><CardContent className="grid min-h-40 place-items-center p-6"><Spinner label="Loading offers and deals" /></CardContent></Card>
      ) : null}

      {!loading && tab === 'offers' ? (
        <div className="space-y-5">
          {flashSales.length > 0 ? (
            <Card>
              <CardHeader><CardTitle>Active Flash Sales ({flashSales.length})</CardTitle></CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2">
                {flashSales.map((fs, idx) => (
                  <div key={String(fs.id ?? idx)} className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{textOf(fs, 'title', 'name', 'productName')}</p>
                      <p className="text-xs text-[var(--muted-foreground)]">{textOf(fs, 'discountLabel', 'discountPercentage', 'description')}</p>
                    </div>
                    <Badge variant="warning">Flash</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {offers.length === 0 ? (
            <Card><CardContent className="p-6"><EmptyState title="No local offers yet" description="Deals published by verified community partners will appear here." /></CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {offers.map((offer, idx) => {
                const offerId = Number(offer.id);
                return (
                  <Card key={String(offerId || idx)}>
                    <CardContent className="space-y-2.5 p-5 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-semibold">{textOf(offer, 'title', 'name')}</h2>
                        <Badge variant="success">{textOf(offer, 'discountText', 'discountLabel', 'offerType')}</Badge>
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {textOf(offer, 'businessName', 'vendorName', 'categoryName')}
                      </p>
                      {offer.description ? <p className="text-[var(--foreground)]/80">{String(offer.description)}</p> : null}
                      {offerId ? (
                        <Button size="sm" disabled={busy} onClick={() => void runAction('Offer claimed! Check My Claims for your code.', () => api.post(`/offers/${offerId}/claim`))}>
                          Claim offer
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === 'claims' ? (
        claims.length === 0 ? (
          <Card><CardContent className="p-6"><EmptyState title="No claimed offers yet" description="Claim a local deal to get your redemption voucher here." /></CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {claims.map((claim, idx) => {
              const claimId = Number(claim.id);
              const status = textOf(claim, 'status').toUpperCase();
              const code = textOf(claim, 'redemptionCode', 'code');
              return (
                <Card key={String(claimId || idx)}>
                  <CardContent className="space-y-2.5 p-5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{textOf(claim, 'offerTitle', 'title', 'businessName')}</h2>
                      <Badge variant={status === 'REDEEMED' ? 'default' : 'success'}>{status}</Badge>
                    </div>
                    {code !== '—' ? (
                      <p className="font-mono text-xs text-[var(--primary)]">Code: <strong>{code}</strong></p>
                    ) : null}
                    {claimId && status !== 'REDEEMED' ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Voucher marked as redeemed.', () => api.post(`/offers/claims/${claimId}/redeem`))}>
                        Mark redeemed
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {!loading && tab === 'demand' ? (
        pools.length === 0 ? (
          <Card><CardContent className="p-6"><EmptyState title="No demand pools yet" description="Join neighbors requesting bulk discounts or new local services here." /></CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {pools.map((pool, idx) => {
              const poolId = Number(pool.id);
              return (
                <Card key={String(poolId || idx)}>
                  <CardContent className="space-y-2.5 p-5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{textOf(pool, 'title', 'name')}</h2>
                      <Badge variant="default">{textOf(pool, 'supporterCount', 'supportCount', 'votes')} interested</Badge>
                    </div>
                    {pool.description ? <p className="text-[var(--muted-foreground)]">{String(pool.description)}</p> : null}
                    {poolId ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Updated demand pool interest.', () => api.post(`/offers/demand/${poolId}/join`))}>
                        I&apos;m interested
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {!loading && tab === 'loyalty' ? (
        <div className="space-y-4">
          {loyaltyInfo ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Points balance" value={textOf(loyaltyInfo, 'pointsBalance', 'points', 'balance')} />
              <StatCard label="Tier" value={textOf(loyaltyInfo, 'tier', 'tierName', 'level')} />
              <StatCard label="Lifetime earned" value={textOf(loyaltyInfo, 'lifetimePoints', 'totalEarned')} />
            </div>
          ) : null}

          <Card>
            <CardHeader><CardTitle>Loyalty Programs ({loyaltyPrograms.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {loyaltyError ? (
                <EmptyState title="Loyalty & Rewards unavailable" description={loyaltyError} />
              ) : loyaltyPrograms.length === 0 ? (
                <EmptyState title="No loyalty programs active" description="Partner reward programs appear here once launched." />
              ) : (
                loyaltyPrograms.map((prog, idx) => (
                  <div key={String(prog.id ?? idx)} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{textOf(prog, 'name', 'title')}</p>
                      <p className="text-xs text-[var(--muted-foreground)]">{textOf(prog, 'description', 'rewardRule')}</p>
                    </div>
                    <Badge variant="success">{textOf(prog, 'status') === '—' ? 'Active' : textOf(prog, 'status')}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
