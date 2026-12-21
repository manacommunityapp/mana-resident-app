import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { createMarketplaceApi, type MarketplaceCategory, type MarketplaceListing, type PageResponse } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, EmptyState, FormField, Input, PageHeader, Select, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { useCart } from './CartContext';

const marketplace = createMarketplaceApi(api);
const emptyPage: PageResponse<MarketplaceListing> = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 12, empty: true };

function money(value: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

export default function MarketplacePage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const cart = useCart();
  const search = params.get('q') || '';
  const [searchInput, setSearchInput] = useState(search);
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(emptyPage);
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [wishlistIds, setWishlistIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { setSearchInput(search); }, [search]);

  useEffect(() => {
    let active = true;
    marketplace.getCategories().then((items) => { if (active) setCategories(items.filter((item) => item.active)); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([marketplace.getListings({ search, category: category || undefined, page, size: 12 }), marketplace.getWishlist()])
      .then(([listings, wishlist]) => {
        if (!active) return;
        setResult(listings);
        setWishlistIds(new Set(wishlist.map((item) => item.listingId)));
        setError('');
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load marketplace listings.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, category, page]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(0);
    const next = new URLSearchParams(params);
    if (searchInput.trim()) next.set('q', searchInput.trim());
    else next.delete('q');
    setParams(next);
  }

  async function toggleWishlist(item: MarketplaceListing) {
    setError('');
    try {
      if (wishlistIds.has(item.id)) {
        await marketplace.removeFromWishlist(item.id);
        setWishlistIds((current) => { const next = new Set(current); next.delete(item.id); return next; });
      } else {
        await marketplace.addToWishlist(item.id);
        setWishlistIds((current) => new Set(current).add(item.id));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update your wishlist.');
    }
  }

  function addToCart(item: MarketplaceListing) {
    cart.addItem({
      id: item.id,
      title: item.title,
      price: item.price,
      category: item.category,
      imageUrl: item.imageUrls[0],
      sellerId: item.seller.id,
      sellerName: item.seller.fullName,
      maxQuantity: item.availableQuantity,
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Marketplace" description="Discover listings available in your selected community." />
      <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto]" onSubmit={submitSearch}>
        <FormField label="Search listings"><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by name or description" /></FormField>
        <FormField label="Category">
          <Select value={category} onChange={(event) => { setCategory(event.target.value); setPage(0); }}>
            <option value="">All categories</option>
            {categories.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
          </Select>
        </FormField>
        <div className="flex items-end"><Button type="submit">Search</Button></div>
      </form>
      {cart.message ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{cart.message}</p> : null}
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {loading ? <div className="grid min-h-64 place-items-center"><Spinner label="Loading marketplace listings" /></div> : result.content.length === 0 ? (
        <Card><CardContent className="p-6"><EmptyState title="No listings found" description="Try a different search or category." /></CardContent></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {result.content.map((item) => (
            <Card key={item.id} className="overflow-hidden">
              {item.imageUrls[0] ? <button className="block w-full" onClick={() => navigate('/marketplace/' + item.id)}><img src={item.imageUrls[0]} alt="" className="h-48 w-full object-cover" /></button> : null}
              <CardContent className="space-y-3 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-500">{item.category} · {item.seller.fullName}</p>
                <button className="text-left font-semibold hover:underline" onClick={() => navigate('/marketplace/' + item.id)}>{item.title}</button>
                <p className="text-lg font-bold">{money(item.price)} <span className="text-sm font-normal text-slate-500">/ {item.priceUnit}</span></p>
                {item.availableQuantity !== undefined ? <p className="text-xs text-slate-500">{item.availableQuantity} available</p> : null}
                <div className="flex gap-2">
                  <Button className="flex-1" disabled={item.status !== 'ACTIVE' || item.availableQuantity === 0} onClick={() => addToCart(item)}>Add to cart</Button>
                  <Button variant="outline" disabled={item.status !== 'ACTIVE'} onClick={() => void toggleWishlist(item)}>{wishlistIds.has(item.id) ? 'Saved' : 'Save'}</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {!loading && result.totalPages > 1 ? <div className="flex items-center justify-between">
        <Button variant="outline" disabled={page <= 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</Button>
        <span className="text-sm text-slate-500">Page {page + 1} of {result.totalPages}</span>
        <Button variant="outline" disabled={page + 1 >= result.totalPages} onClick={() => setPage((value) => Math.min(result.totalPages - 1, value + 1))}>Next</Button>
      </div> : null}
    </div>
  );
}
