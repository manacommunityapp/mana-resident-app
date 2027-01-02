import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { unavailableReason } from '../../lib/availability';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from '../../lib/loadProblems';
import { LoadProblemsBanner } from '../../components/LoadProblemsBanner';

const ext = createPortalModulesApi(api);

export type MarketplaceExtTab = 'sell' | 'donations' | 'lost-found' | 'group-buying' | 'auctions' | 'bazaar';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function ResidentMarketplaceExtPage({
  initialTab = 'group-buying',
  canViewMarketplace = false,
}: {
  initialTab?: MarketplaceExtTab;
  canViewMarketplace?: boolean;
}) {
  const [tab, setTab] = useState<MarketplaceExtTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const [donations, setDonations] = useState<PortalRecord[]>([]);
  const [lostFound, setLostFound] = useState<PortalRecord[]>([]);
  const [groupOrders, setGroupOrders] = useState<PortalRecord[]>([]);
  const [deals, setDeals] = useState<PortalRecord[]>([]);
  const [demand, setDemand] = useState<PortalRecord[]>([]);
  const [auctions, setAuctions] = useState<PortalRecord[]>([]);
  const [auctionsError, setAuctionsError] = useState<string | null>(null);
  const [bazaarEvents, setBazaarEvents] = useState<PortalRecord[]>([]);
  const [stalls, setStalls] = useState<PortalRecord[]>([]);

  const [listingTitle, setListingTitle] = useState('');
  const [listingPrice, setListingPrice] = useState('');
  const [listingDesc, setListingDesc] = useState('');
  const [donationTitle, setDonationTitle] = useState('');
  const [donationCategory, setDonationCategory] = useState('HOUSEHOLD');
  const [lostTitle, setLostTitle] = useState('');
  const [lostType, setLostType] = useState('LOST');
  const [lostLocation, setLostLocation] = useState('');
  const [demandTitle, setDemandTitle] = useState('');
  const [demandCategory, setDemandCategory] = useState('GROCERIES');
  const [bidAmount, setBidAmount] = useState<Record<string, string>>({});

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        canViewMarketplace ? ext.listMarketplaceDonations() : Promise.resolve([]),
        canViewMarketplace ? ext.listLostFoundItems() : Promise.resolve([]),
        canViewMarketplace ? ext.listMarketplaceGroupOrders() : Promise.resolve([]),
        ext.listGroupBuyingDeals(),
        ext.listGroupBuyingDemand(),
        ext.listAuctions(),
        ext.listBazaarEvents(),
      ]);
      const names = [...(canViewMarketplace ? ['donations', 'lost & found', 'group orders'] : []), 'group buying deals', 'demand board', 'bazaar events'];
      const tracked = [...(canViewMarketplace ? [results[0], results[1], results[2]] : []), results[3], results[4], results[6]];
      setProblems(findLoadProblems(names, tracked));
      if (results[0].status === 'fulfilled') setDonations(results[0].value);
      if (results[1].status === 'fulfilled') setLostFound(results[1].value);
      if (results[2].status === 'fulfilled') setGroupOrders(results[2].value);
      if (results[3].status === 'fulfilled') setDeals(results[3].value);
      if (results[4].status === 'fulfilled') setDemand(results[4].value);
      if (results[5].status === 'fulfilled') {
        setAuctions(results[5].value);
        setAuctionsError(null);
      } else {
        setAuctions([]);
        setAuctionsError(unavailableReason(results[5].reason, 'Live Auctions'));
      }
      if (results[6].status === 'fulfilled') setBazaarEvents(results[6].value);
    } finally {
      setLoading(false);
    }
  }, [canViewMarketplace]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(label: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: label });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishListing(e: FormEvent) {
    e.preventDefault();
    if (!listingTitle.trim()) return;
    await runAction('Listing published to community marketplace.', async () => {
      await api.post('/marketplace/listings', {
        title: listingTitle.trim(),
        price: Number(listingPrice) || 0,
        description: listingDesc.trim(),
        category: 'GENERAL',
      });
      setListingTitle('');
      setListingPrice('');
      setListingDesc('');
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marketplace Hub, Group Buying & Bazaar"
        description="Post items for sale, manage donations, report lost & found, join group buys, bid in auctions, and browse bazaar stalls."
      />

      {notice && (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      )}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['group-buying', 'Group Buying & Orders'],
            ['sell', 'Sell & My Listings'],
            ['donations', 'Donations'],
            ['lost-found', 'Lost & Found'],
            ['auctions', 'Live Auctions'],
            ['bazaar', 'Bazaar Events'],
          ] as Array<[MarketplaceExtTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="grid min-h-40 place-items-center"><Spinner label="Loading marketplace workflows" /></div>
      ) : null}

      {!loading && tab === 'sell' && (
        <Card>
          <CardHeader><CardTitle>Create Classified Listing</CardTitle></CardHeader>
          <CardContent>
            <form className="grid gap-3 md:grid-cols-3" onSubmit={handlePublishListing}>
              <Input placeholder="Item title" value={listingTitle} onChange={(e) => setListingTitle(e.target.value)} required />
              <Input type="number" placeholder="Price (INR)" value={listingPrice} onChange={(e) => setListingPrice(e.target.value)} />
              <Input placeholder="Condition / notes" value={listingDesc} onChange={(e) => setListingDesc(e.target.value)} />
              <div className="md:col-span-3">
                <Button type="submit" disabled={busy}>Publish Listing</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {!loading && tab === 'donations' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Offer Community Donation</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Item name" value={donationTitle} onChange={(e) => setDonationTitle(e.target.value)} className="max-w-xs" />
              <Input placeholder="Category" value={donationCategory} onChange={(e) => setDonationCategory(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !donationTitle.trim()} onClick={() => void runAction('Donation posted.', async () => {
                await ext.createMarketplaceDonation({ title: donationTitle.trim(), category: donationCategory.trim() });
                setDonationTitle('');
              })}>Post Donation</Button>
            </CardContent>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            {donations.length === 0 ? <EmptyState title="No donations yet" description="Posted donations will appear here." /> : donations.map((item, idx) => (
              <Card key={String(item.id ?? idx)}><CardContent className="flex items-center justify-between p-4">
                <div><p className="font-semibold">{textOf(item, 'title', 'itemName')}</p><p className="text-xs text-slate-500">{textOf(item, 'category', 'description')}</p></div>
                <Badge>{textOf(item, 'status')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'lost-found' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Report Lost or Found Item</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <select className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={lostType} onChange={(e) => setLostType(e.target.value)}>
                <option value="LOST">Lost</option>
                <option value="FOUND">Found</option>
              </select>
              <Input placeholder="Item description" value={lostTitle} onChange={(e) => setLostTitle(e.target.value)} className="max-w-xs" />
              <Input placeholder="Location (e.g. Clubhouse Gate)" value={lostLocation} onChange={(e) => setLostLocation(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !lostTitle.trim()} onClick={() => void runAction('Lost & found entry reported.', async () => {
                await ext.createLostFoundItem({ type: lostType, title: lostTitle.trim(), location: lostLocation.trim() });
                setLostTitle(''); setLostLocation('');
              })}>Submit Report</Button>
            </CardContent>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            {lostFound.length === 0 ? <EmptyState title="No lost & found reports" description="Items reported by neighbors appear here." /> : lostFound.map((item, idx) => (
              <Card key={String(item.id ?? idx)}><CardContent className="flex items-center justify-between p-4">
                <div><p className="font-semibold">{textOf(item, 'title', 'itemName')}</p><p className="text-xs text-slate-500">{textOf(item, 'location', 'description')}</p></div>
                <Badge variant={textOf(item, 'type') === 'FOUND' ? 'success' : 'warning'}>{textOf(item, 'type', 'status')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'group-buying' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Request Collective Deal (Demand Board)</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="What should neighbors buy together?" value={demandTitle} onChange={(e) => setDemandTitle(e.target.value)} className="max-w-md" />
              <select aria-label="Category" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={demandCategory} onChange={(e) => setDemandCategory(e.target.value)}>
                <option value="GROCERIES">Groceries</option>
                <option value="ELECTRONICS">Electronics</option>
                <option value="HOME">Home and furniture</option>
                <option value="SERVICES">Services</option>
                <option value="OTHER">Other</option>
              </select>
              <Button disabled={busy || !demandTitle.trim()} onClick={() => void runAction('Demand request posted.', async () => {
                await ext.createGroupBuyingDemand({ title: demandTitle.trim(), category: demandCategory });
                setDemandTitle('');
              })}>Request Group Deal</Button>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {deals.map((deal, idx) => (
              <Card key={String(deal.id ?? idx)}>
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold">{textOf(deal, 'title', 'productName')}</p>
                    <p className="text-xs text-slate-500">Deal price: INR {textOf(deal, 'dealPrice', 'price')} · MOQ {textOf(deal, 'targetQuantity', 'minParticipants')}</p>
                  </div>
                  <Button size="sm" disabled={busy || deal.id == null} onClick={() => deal.id != null && void runAction('Joined group buy deal.', () => ext.joinGroupBuyingDeal(String(deal.id), { quantity: 1 }))}>Join</Button>
                </CardContent>
              </Card>
            ))}
            {groupOrders.map((order, idx) => (
              <Card key={'go-' + String(order.id ?? idx)}>
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold">{textOf(order, 'title', 'itemName')}</p>
                    <p className="text-xs text-slate-500">Marketplace Group Order</p>
                  </div>
                  <Badge>{textOf(order, 'status')}</Badge>
                </CardContent>
              </Card>
            ))}
          </div>

          {demand.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Neighbor Demand Requests</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {demand.map((row, idx) => (
                  <div key={String(row.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <span>{textOf(row, 'title', 'itemName')}</span>
                    <Button size="sm" variant="outline" disabled={busy || row.id == null} onClick={() => row.id != null && void runAction('Upvoted demand request.', () => ext.upvoteGroupBuyingDemand(String(row.id)))}>
                      Upvote ({textOf(row, 'upvotes', 'voteCount')})
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {!loading && tab === 'auctions' && (
        auctionsError ? (
          <Card><CardContent className="p-6"><EmptyState title="Live Auctions unavailable" description={auctionsError} /></CardContent></Card>
        ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {auctions.length === 0 ? <EmptyState title="No active auctions" description="Live community item auctions will show up here." /> : auctions.map((auc, idx) => {
            const rawId = auc.id != null ? String(auc.id) : null;
            const key = rawId ?? `auc-${idx}`;
            return (
              <Card key={key}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{textOf(auc, 'title', 'itemName')}</p>
                    <Badge>{textOf(auc, 'status')}</Badge>
                  </div>
                  <p className="text-sm text-slate-600">Current bid: INR {textOf(auc, 'currentBid', 'startingPrice')}</p>
                  <div className="flex gap-2">
                    <Input type="number" placeholder="Bid INR" value={bidAmount[key] ?? ''} onChange={(e) => setBidAmount((prev) => ({ ...prev, [key]: e.target.value }))} />
                    <Button size="sm" disabled={busy || !rawId || !bidAmount[key]} onClick={() => rawId && void runAction('Bid submitted.', () => ext.placeAuctionBid(rawId, { amount: Number(bidAmount[key]) }))}>Place Bid</Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        )
      )}

      {!loading && tab === 'bazaar' && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {bazaarEvents.length === 0 ? <EmptyState title="No bazaar events" description="Scheduled community flea markets and stalls appear here." /> : bazaarEvents.map((ev, idx) => (
              <Card key={String(ev.id ?? idx)}>
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-semibold">{textOf(ev, 'title', 'name')}</p>
                    <p className="text-xs text-slate-500">{textOf(ev, 'eventDate', 'venue')}</p>
                  </div>
                  <Button size="sm" variant="outline" disabled={ev.id == null} onClick={async () => {
                    if (ev.id == null) return;
                    const rows = await ext.listBazaarStalls(String(ev.id));
                    setStalls(rows);
                  }}>View Stalls</Button>
                </CardContent>
              </Card>
            ))}
          </div>
          {stalls.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Bazaar Stalls</CardTitle></CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-3">
                {stalls.map((s, idx) => (
                  <div key={String(s.id ?? idx)} className="rounded-lg border p-3 text-sm">
                    <p className="font-semibold">{textOf(s, 'stallName', 'vendorName')}</p>
                    <p className="text-xs text-slate-500">Booth #{textOf(s, 'stallNumber', 'id')}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
