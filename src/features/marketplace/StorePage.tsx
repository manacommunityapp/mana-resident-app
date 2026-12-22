import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { createMarketplaceApi, type MarketplaceListing, type PageResponse } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, EmptyState, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';

const marketplace = createMarketplaceApi(api);
const pageSize = 12;

function money(value: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

function StoreListings({ sellerId }: { sellerId: string }) {
  const id = Number(sellerId);
  const validId = /^\d+$/.test(sellerId) && Number.isSafeInteger(id) && id > 0;
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<PageResponse<MarketplaceListing> | null>(null);
  const [loading, setLoading] = useState(validId);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!validId) return;
    let active = true;
    setLoading(true);
    setError('');
    marketplace.getListings({ sellerId: id, page, size: pageSize })
      .then((listings) => { if (active) setResult(listings); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load this store.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, page, validId]);

  if (!validId) return <Card><CardContent className="p-6"><PageHeader title="Store unavailable" description="This store link is invalid." /></CardContent></Card>;

  const seller = result?.content[0]?.seller;
  return (
    <div className="space-y-5">
      <Link className="text-sm font-medium text-emerald-700 hover:underline" to="/marketplace">Back to marketplace</Link>
      <PageHeader title={seller?.fullName || 'Store'} description={result ? `${result.totalElements} listings in your selected community` : 'Browse this seller’s listings.'} />
      {loading ? <div className="grid min-h-64 place-items-center"><Spinner label="Loading store" /></div>
        : error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>
        : !result?.content.length ? <Card><CardContent className="p-6"><EmptyState title="No listings" description="This store has no listings available here." /></CardContent></Card>
        : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {result.content.map((item) => <Card key={item.id} className="overflow-hidden">
            {item.imageUrls[0] ? <img src={item.imageUrls[0]} alt="" className="h-48 w-full object-cover" /> : null}
            <CardContent className="space-y-3 p-4">
              <p className="text-xs text-slate-500">{item.category}</p>
              <Link className="font-semibold hover:underline" to={`/marketplace/${item.id}`}>{item.title}</Link>
              <p className="font-bold">{money(item.price)} <span className="text-sm font-normal">/ {item.priceUnit}</span></p>
            </CardContent>
          </Card>)}
        </div>}
      {!loading && !error && result && result.totalPages > 1 ? <div className="flex items-center justify-between">
        <Button variant="outline" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</Button>
        <span className="text-sm">Page {page + 1} of {result.totalPages}</span>
        <Button variant="outline" disabled={page + 1 >= result.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button>
      </div> : null}
    </div>
  );
}

export default function StorePage() {
  const { sellerId = '' } = useParams();
  return <StoreListings key={sellerId} sellerId={sellerId} />;
}
