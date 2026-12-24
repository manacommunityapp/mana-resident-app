import { useCallback, useEffect, useState } from 'react';
import { createHubApi } from '@manacommunityapp/api-sdk';
import type { FreshOrderSummary, FreshProductSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const hubApi = createHubApi(api);
const CATEGORIES = ['ALL', 'VEGETABLES', 'FRUITS', 'CUT_VEGETABLES', 'FRESH_BATTERS', 'DAIRY', 'CHICKEN', 'SEAFOOD'];

export default function ResidentFreshPage() {
  const [category, setCategory] = useState('ALL');
  const [products, setProducts] = useState<FreshProductSummary[]>([]);
  const [orders, setOrders] = useState<FreshOrderSummary[]>([]);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [slot, setSlot] = useState('MORNING_6_8AM');
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catalog, myOrders] = await Promise.all([
        hubApi.getFreshCatalog(category === 'ALL' ? undefined : category),
        hubApi.getMyFreshOrders().catch(() => []),
      ]);
      setProducts(catalog);
      setOrders(myOrders);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load Mana Fresh catalog.');
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => { void load(); }, [load]);

  function adjustQty(productId: number, delta: number) {
    setCart((cur) => {
      const next = (cur[productId] ?? 0) + delta;
      if (next <= 0) {
        const copy = { ...cur };
        delete copy[productId];
        return copy;
      }
      return { ...cur, [productId]: next };
    });
  }

  const cartItems = Object.entries(cart).map(([productId, quantity]) => ({ productId: Number(productId), quantity }));
  const totalAmount = cartItems.reduce((sum, item) => {
    const prod = products.find((p) => p.id === item.productId);
    return sum + (prod ? prod.price * item.quantity : 0);
  }, 0);

  async function checkout() {
    if (cartItems.length === 0) return;
    setPlacing(true);
    setError('');
    setNotice('');
    try {
      await hubApi.placeFreshOrder(cartItems, slot);
      setCart({});
      setNotice('Mana Fresh order placed successfully.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not place Mana Fresh order.');
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mana Fresh"
        description="Farm-fresh produce, dairy, batters, and daily community baskets delivered to your door."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <Button key={cat} size="sm" variant={category === cat ? 'primary' : 'outline'} onClick={() => setCategory(cat)}>
            {cat.replaceAll('_', ' ')}
          </Button>
        ))}
      </div>

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {cartItems.length > 0 ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="text-sm font-medium">
              {cartItems.reduce((s, i) => s + i.quantity, 0)} items · Estimated ₹{totalAmount.toFixed(2)}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" value={slot} onChange={(e) => setSlot(e.target.value)}>
                <option value="MORNING_6_8AM">Morning 6–8 AM</option>
                <option value="EVENING_5_7PM">Evening 5–7 PM</option>
              </select>
              <Button size="sm" disabled={placing} onClick={() => void checkout()}>
                {placing ? 'Placing order…' : 'Place Fresh order'}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading Mana Fresh" /></div> : products.length === 0 ? (
        <EmptyState title="No Fresh products" description="No Mana Fresh products matched this category." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const qty = cart[product.id] ?? 0;
            return (
              <Card key={product.id}>
                <CardContent className="space-y-2 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold">{product.name}</h2>
                    {product.freshCategory ? <Badge>{product.freshCategory}</Badge> : null}
                  </div>
                  <p className="text-xs text-slate-500">{product.packSize || product.sku || 'Fresh pack'}</p>
                  <div className="flex items-center justify-between pt-2">
                    <span className="font-semibold text-emerald-800">₹{Number(product.price).toLocaleString()}</span>
                    {qty > 0 ? (
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => adjustQty(product.id, -1)}>-</Button>
                        <span className="text-sm font-medium">{qty}</span>
                        <Button size="sm" variant="outline" onClick={() => adjustQty(product.id, 1)}>+</Button>
                      </div>
                    ) : (
                      <Button size="sm" variant="outline" disabled={product.inStock === false} onClick={() => adjustQty(product.id, 1)}>
                        {product.inStock === false ? 'Out of stock' : 'Add'}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {orders.length > 0 ? (
        <Card>
          <CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Recent Fresh orders</h2>
            <ul className="divide-y text-sm">
              {orders.map((order) => (
                <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{order.orderNumber || `Order #${order.id}`}</span>
                  <div className="flex items-center gap-2">
                    <Badge>{order.status || 'PLACED'}</Badge>
                    {order.totalAmount != null ? <span>₹{Number(order.totalAmount).toLocaleString()}</span> : null}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
