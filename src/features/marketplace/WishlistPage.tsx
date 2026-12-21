import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { createMarketplaceApi, type MarketplaceWishlistItem } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, EmptyState, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { useCart } from './CartContext';

const marketplace = createMarketplaceApi(api);

function money(value: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

export default function WishlistPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<MarketplaceWishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const cart = useCart();

  useEffect(() => {
    let active = true;
    marketplace.getWishlist()
      .then((data) => { if (active) setItems(data); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load wishlist.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function removeItem(item: MarketplaceWishlistItem) {
    setError('');
    try {
      await marketplace.removeFromWishlist(item.listingId);
      setItems((current) => current.filter((entry) => entry.listingId !== item.listingId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove this item.');
    }
  }

  function addToCart(item: MarketplaceWishlistItem) {
    cart.addItem({
      id: item.listingId,
      title: item.listingTitle,
      price: item.listingPrice,
      category: item.listingCategory,
      imageUrl: item.listingImageUrl || undefined,
      sellerId: item.sellerId,
      sellerName: item.sellerName,
    });
  }

  if (loading) return <div className="grid min-h-64 place-items-center"><Spinner label="Loading wishlist" /></div>;

  return (
    <div className="space-y-5">
      <PageHeader title="Wishlist" description="Saved marketplace listings in your selected community." />
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {cart.message ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{cart.message}</p> : null}
      {items.length === 0 ? (
        <Card><CardContent className="p-6"><EmptyState title="Your wishlist is empty" description="Listings you save from the marketplace will appear here." /></CardContent></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <Card key={item.id} className="overflow-hidden">
              {item.listingImageUrl ? <img src={item.listingImageUrl} alt="" className="h-44 w-full object-cover" /> : null}
              <CardContent className="space-y-3 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-500">{item.listingCategory} · {item.sellerName}</p>
                <button className="text-left font-semibold hover:underline" onClick={() => navigate(`/marketplace/${item.listingId}`)}>{item.listingTitle}</button>
                <p className="text-lg font-bold">{money(item.listingPrice)}</p>
                {item.listingStatus !== 'ACTIVE' ? <p className="text-sm text-amber-700">Listing status: {item.listingStatus}</p> : null}
                <div className="flex gap-2">
                  <Button className="flex-1" disabled={item.listingStatus !== 'ACTIVE'} onClick={() => addToCart(item)}>Add to cart</Button>
                  <Button variant="outline" onClick={() => void removeItem(item)}>Remove</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
