import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { createMarketplaceApi, type MarketplaceCategory, type MarketplaceListing, type PageResponse } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, EmptyState, FormField, Input, NotificationBanner, PageHeader, Select, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { useCart } from './CartContext';
import { readMarketplaceSearch } from './search-state';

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
  const [category, setCategory] = useState(params.get('category') || '');
  const [minPrice, setMinPrice] = useState(params.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(params.get('maxPrice') || '');
  const [sort, setSort] = useState(params.get('sort') || 'newest');
  const listingSearch = readMarketplaceSearch(params);
  const page = listingSearch.page;
  const [result, setResult] = useState(emptyPage);
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [wishlistIds, setWishlistIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setSearchInput(search);
    setCategory(params.get('category') || '');
    setMinPrice(params.get('minPrice') || '');
    setMaxPrice(params.get('maxPrice') || '');
    setSort(params.get('sort') || 'newest');
  }, [params, search]);

  useEffect(() => {
    let active = true;
    marketplace.getCategories().then((items) => { if (active) setCategories(items.filter((item) => item.active)); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setResult(emptyPage);
    Promise.all([marketplace.getListings(readMarketplaceSearch(params)), marketplace.getWishlist()])
      .then(([listings, wishlist]) => {
        if (!active) return;
        setResult(listings);
        setWishlistIds(new Set(wishlist.map((item) => item.listingId)));
        setError('');
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load marketplace listings.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, params, page]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams(params);
    next.delete('page');
    if (searchInput.trim()) next.set('q', searchInput.trim());
    else next.delete('q');
    if (category) next.set('category', category);
    else next.delete('category');
    if (minPrice.trim()) next.set('minPrice', minPrice.trim());
    else next.delete('minPrice');
    if (maxPrice.trim()) next.set('maxPrice', maxPrice.trim());
    else next.delete('maxPrice');
    if (sort !== 'newest') next.set('sort', sort);
    else next.delete('sort');
    setParams(next);
  }

  function changePage(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage > 0) next.set('page', String(nextPage));
    else next.delete('page');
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

  const hasActiveFilters = Boolean(search || params.get('category') || params.get('minPrice') || params.get('maxPrice') || (params.get('sort') && params.get('sort') !== 'newest') || listingSearch.sellerId);

  function resetFilters() {
    setParams(new URLSearchParams());
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader title="Marketplace" description="Discover listings available in your selected community." />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('/marketplace/wishlist')}>Wishlist</Button>
          <Button variant="outline" size="sm" onClick={() => navigate('/marketplace/cart')}>Cart ({cart.items.length})</Button>
        </div>
      </div>
      <Card><CardContent className="p-4">
        <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6" onSubmit={submitSearch}>
          <FormField label="Search listings"><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by name or description" /></FormField>
          <FormField label="Category">
            <Select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All categories</option>
              {categories.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Minimum price"><Input type="number" min="0" inputMode="numeric" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} placeholder="₹0" /></FormField>
          <FormField label="Maximum price"><Input type="number" min="0" inputMode="numeric" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="No limit" /></FormField>
          <FormField label="Sort by"><Select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </Select></FormField>
          <div className="flex items-end gap-2">
            <Button type="submit" className="flex-1">Apply</Button>
            {hasActiveFilters ? <Button type="button" variant="outline" onClick={resetFilters}>Reset</Button> : null}
          </div>
        </form>
      </CardContent></Card>
      {listingSearch.sellerId ? <div className="flex items-center gap-3 text-sm">
        <Badge variant="primary">Seller #{listingSearch.sellerId}</Badge>
        <Button variant="outline" size="sm" onClick={() => {
          const next = new URLSearchParams(params);
          next.delete('sellerId');
          next.delete('page');
          setParams(next);
        }}>Show all sellers</Button>
      </div> : null}
      {cart.message ? <NotificationBanner variant="success">{cart.message}</NotificationBanner> : null}
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? <div className="grid min-h-64 place-items-center"><Spinner label="Loading marketplace listings" /></div> : error && result.content.length === 0 ? null : result.content.length === 0 ? (
        <Card><CardContent className="p-6"><EmptyState title="No listings found" description="Try a different search or reset your active filters." /></CardContent></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {result.content.map((item) => (
            <Card key={item.id} className="card-hover-lift flex flex-col overflow-hidden">
              {item.imageUrls[0] ? <button type="button" className="block w-full overflow-hidden bg-[var(--muted)]" onClick={() => navigate('/marketplace/' + item.id)}><img src={item.imageUrls[0]} alt="" className="h-48 w-full object-cover" /></button> : null}
              <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">{item.category} · {item.seller.fullName}</p>
                  <button type="button" className="text-left font-heading text-base font-semibold text-[var(--foreground)] hover:text-[var(--primary)] hover:underline" onClick={() => navigate('/marketplace/' + item.id)}>{item.title}</button>
                  <p className="font-mono text-lg font-bold text-[var(--foreground)] tabular-nums">{money(item.price)} <span className="font-sans text-sm font-normal text-[var(--muted-foreground)]">/ {item.priceUnit}</span></p>
                  {item.availableQuantity !== undefined ? <p className="text-xs text-[var(--muted-foreground)] tabular-nums">{item.availableQuantity} available</p> : null}
                </div>
                <div className="flex gap-2 pt-1">
                  <Button className="flex-1" disabled={item.status !== 'ACTIVE' || item.availableQuantity === 0} onClick={() => addToCart(item)}>Add to cart</Button>
                  <Button variant="outline" disabled={item.status !== 'ACTIVE'} onClick={() => void toggleWishlist(item)}>{wishlistIds.has(item.id) ? 'Saved' : 'Save'}</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {!loading && !error && (result.totalPages > 1 || page > 0) ? <div className="flex items-center justify-between">
        <Button variant="outline" disabled={page <= 0} onClick={() => changePage(Math.max(0, page - 1))}>Previous</Button>
        <span className="text-sm text-[var(--muted-foreground)] tabular-nums">Page {page + 1} of {Math.max(1, result.totalPages)}</span>
        <Button variant="outline" disabled={page + 1 >= result.totalPages} onClick={() => changePage(Math.min(result.totalPages - 1, page + 1))}>Next</Button>
      </div> : null}
    </div>
  );
}
