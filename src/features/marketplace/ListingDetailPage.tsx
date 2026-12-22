import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { createMarketplaceApi, type MarketplaceListing } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { useCart } from './CartContext';

const marketplace = createMarketplaceApi(api);
function money(value: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

function ListingDetails({ listingId }: { listingId: string }) {
  const navigate = useNavigate();
  const cart = useCart();
  const [item, setItem] = useState<MarketplaceListing | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const id = Number(listingId);
    if (!/^\d+$/.test(listingId) || !Number.isSafeInteger(id) || id <= 0) {
      setError('Invalid listing link.');
      setLoading(false);
      return () => { active = false; };
    }
    Promise.all([marketplace.getListing(id), marketplace.getWishlist()])
      .then(([listing, wishlist]) => {
        if (!active) return;
        setItem(listing);
        setSaved(wishlist.some((entry) => entry.listingId === listing.id));
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load this listing.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [listingId]);

  async function toggleWishlist() {
    if (!item) return;
    setError('');
    try {
      if (saved) await marketplace.removeFromWishlist(item.id);
      else await marketplace.addToWishlist(item.id);
      setSaved(!saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update your wishlist.');
    }
  }

  if (loading) return <div className="grid min-h-64 place-items-center"><Spinner label="Loading listing" /></div>;
  if (!item) return <Card><CardContent className="p-6"><PageHeader title="Listing unavailable" description={error || 'This listing could not be found.'} /></CardContent></Card>;

  return (
    <div className="space-y-5">
      <Button variant="outline" onClick={() => navigate('/marketplace')}>Back to marketplace</Button>
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {cart.message ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{cart.message}</p> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          {item.imageUrls[0] ? <img src={item.imageUrls[0]} alt="" className="max-h-[32rem] w-full object-cover" /> : <div className="grid h-64 place-items-center text-slate-400">No listing image</div>}
          {item.imageUrls.length > 1 ? <div className="grid grid-cols-4 gap-2 p-3">{item.imageUrls.slice(1, 5).map((url) => <img key={url} src={url} alt="" className="h-20 w-full rounded-md object-cover" />)}</div> : null}
        </Card>
        <Card><CardContent className="space-y-4 p-6">
          <p className="text-xs uppercase tracking-wide text-slate-500">{item.category} · {item.seller.id > 0 ? <Link className="text-emerald-700 hover:underline" to={'/marketplace/store/' + item.seller.id}>{item.seller.fullName}</Link> : item.seller.fullName}</p>
          <PageHeader title={item.title} description={item.description || 'No description provided.'} />
          <p className="text-2xl font-bold">{money(item.price)} <span className="text-base font-normal text-slate-500">/ {item.priceUnit}</span></p>
          <p className="text-sm text-slate-500">Condition: {item.condition || 'Not specified'} · Location: {item.location || 'Community'}</p>
          {item.availableQuantity !== undefined ? <p className="text-sm">{item.availableQuantity} available</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button disabled={item.status !== 'ACTIVE' || item.availableQuantity === 0} onClick={() => cart.addItem({
              id: item.id,
              title: item.title,
              price: item.price,
              category: item.category,
              imageUrl: item.imageUrls[0],
              sellerId: item.seller.id,
              sellerName: item.seller.fullName,
              maxQuantity: item.availableQuantity,
            })}>Add to cart</Button>
            <Button variant="outline" disabled={item.status !== 'ACTIVE'} onClick={() => void toggleWishlist()}>{saved ? 'Remove from wishlist' : 'Add to wishlist'}</Button>
            <Button variant="outline" onClick={() => navigate('/marketplace/cart')}>View cart ({cart.totalItems})</Button>
          </div>
        </CardContent></Card>
      </div>
    </div>
  );
}

export default function ListingDetailPage() {
  const { listingId = '' } = useParams();
  return <ListingDetails key={listingId} listingId={listingId} />;
}
