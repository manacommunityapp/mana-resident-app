import { useCallback, useEffect, useMemo, useState } from 'react';
import { createFreshApi, createHubApi } from '@manacommunityapp/api-sdk';
import type {
  BreakfastComboSummary,
  DailyBasketDeliveryPass,
  DailyBasketSummary,
  FreshKitchenProduct,
  FreshOrderSummary,
  FreshServiceability,
  FreshStorefrontOrder,
  FreshStorefrontProduct,
  FreshSubscriptionSummary,
  FreshSubstitutionOffer,
} from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const freshApi = createFreshApi(api);
const hubApi = createHubApi(api);

const CATEGORIES = ['ALL', 'VEGETABLES', 'FRUITS', 'CUT_VEGETABLES', 'FRESH_BATTERS', 'CHICKEN', 'MUTTON', 'SEAFOOD', 'DAIRY'];
const WEEKDAYS = [
  { bit: 1, label: 'M' },
  { bit: 2, label: 'T' },
  { bit: 4, label: 'W' },
  { bit: 8, label: 'Th' },
  { bit: 16, label: 'F' },
  { bit: 32, label: 'Sa' },
  { bit: 64, label: 'Su' },
];

type Tab = 'storefront' | 'kitchen' | 'subscriptions' | 'orders';

interface CartEntry {
  vendorProductId: number;
  skuId: string;
  name: string;
  packSize: string;
  price: number;
  quantity: number;
}

export default function ResidentFreshPage() {
  const [tab, setTab] = useState<Tab>('storefront');
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [pincode, setPincode] = useState('');
  const [serviceability, setServiceability] = useState<FreshServiceability | null>(null);
  const [catalog, setCatalog] = useState<FreshStorefrontProduct[]>([]);
  const [selectedSkus, setSelectedSkus] = useState<Record<number, string>>({});
  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [slot, setSlot] = useState('06:00_08:00');
  const [paymentMethod, setPaymentMethod] = useState<'WALLET' | 'COD' | 'RAZORPAY'>('WALLET');
  const [subDaysMask, setSubDaysMask] = useState(21);

  const [kitchenProducts, setKitchenProducts] = useState<FreshKitchenProduct[]>([]);
  const [combos, setCombos] = useState<BreakfastComboSummary[]>([]);
  const [basket, setBasket] = useState<DailyBasketSummary | null>(null);
  const [todayPass, setTodayPass] = useState<DailyBasketDeliveryPass | null>(null);
  const [pauseFrom, setPauseFrom] = useState('');
  const [pauseTo, setPauseTo] = useState('');

  const [subscriptions, setSubscriptions] = useState<FreshSubscriptionSummary[]>([]);
  const [substitutions, setSubstitutions] = useState<FreshSubstitutionOffer[]>([]);
  const [storefrontOrders, setStorefrontOrders] = useState<FreshStorefrontOrder[]>([]);
  const [legacyOrders, setLegacyOrders] = useState<FreshOrderSummary[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [svc, storeRes, subsPending, kProd, kCombos, myBasket, pass, mySubs, sfOrders, oldOrders] = await Promise.all([
        freshApi.resolveServiceability(pincode.trim() || undefined).catch(() => null),
        freshApi.getStorefrontCatalog({
          category: category === 'ALL' ? undefined : category,
          search: search.trim() || undefined,
        }).catch(async () => {
          const fallback = await hubApi.getFreshCatalog(category === 'ALL' ? undefined : category);
          return fallback.map((p) => ({
            id: p.id,
            name: p.name,
            sku: p.sku || `FRESH-${p.id}`,
            packSize: p.packSize || '1 pack',
            price: Number(p.price),
            freshCategory: p.freshCategory,
            availableStock: p.availableStock ?? 10,
            inStock: p.inStock ?? true,
            imageUrl: p.imageUrl,
            variants: [],
          }));
        }),
        freshApi.getMyPendingSubstitutions().catch(() => []),
        freshApi.getFreshKitchenProducts().catch(() => []),
        freshApi.getFreshKitchenCombos().catch(() => []),
        freshApi.getMyDailyBasket().catch(() => null),
        freshApi.getTodayDailyBasketPass().catch(() => null),
        freshApi.getMySubscriptions().catch(() => []),
        freshApi.getMyStorefrontOrders().catch(() => []),
        hubApi.getMyFreshOrders().catch(() => []),
      ]);
      setServiceability(svc);
      setCatalog(Array.isArray(storeRes) ? storeRes : []);
      setSubstitutions(Array.isArray(subsPending) ? subsPending : []);
      setKitchenProducts(Array.isArray(kProd) ? kProd : []);
      setCombos(Array.isArray(kCombos) ? kCombos : []);
      setBasket(myBasket);
      setTodayPass(pass);
      setSubscriptions(Array.isArray(mySubs) ? mySubs : []);
      setStorefrontOrders(Array.isArray(sfOrders) ? sfOrders : []);
      setLegacyOrders(Array.isArray(oldOrders) ? oldOrders : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load Mana Fresh.');
    } finally {
      setLoading(false);
    }
  }, [category, search, pincode]);

  useEffect(() => { void load(); }, [load]);

  const cartEntries = useMemo(() => Object.values(cart), [cart]);
  const cartTotal = useMemo(() => cartEntries.reduce((sum, entry) => sum + entry.price * entry.quantity, 0), [cartEntries]);
  const isServiceable = serviceability?.isServiceable ?? serviceability?.serviceable ?? true;

  function activeVariantFor(product: FreshStorefrontProduct) {
    const sku = selectedSkus[product.id];
    const variants = product.variants ?? [];
    if (variants.length === 0) {
      return { sku: product.sku, packSize: product.packSize, price: Number(product.price), inStock: product.inStock, availableStock: product.availableStock };
    }
    return variants.find((v) => v.sku === sku) ?? variants[0];
  }

  function adjustCart(product: FreshStorefrontProduct, delta: number) {
    const v = activeVariantFor(product);
    setCart((cur) => {
      const existing = cur[v.sku];
      const nextQty = (existing?.quantity ?? 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...cur };
        delete copy[v.sku];
        return copy;
      }
      return {
        ...cur,
        [v.sku]: {
          vendorProductId: product.id,
          skuId: v.sku,
          name: product.name,
          packSize: v.packSize,
          price: Number(v.price),
          quantity: nextQty,
        },
      };
    });
  }

  async function checkoutCart() {
    if (cartEntries.length === 0) return;
    if (!deliveryAddress.trim()) {
      setError('Enter your delivery address or tower/flat before checking out.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await freshApi.checkoutStorefront({
        items: cartEntries.map((e) => ({ vendorProductId: e.vendorProductId, skuId: e.skuId, quantity: e.quantity })),
        deliveryAddress: deliveryAddress.trim(),
        deliverySlot: slot,
        paymentMethod,
      });
      setCart({});
      setNotice(`Mana Fresh order #${String(res.orderNumber || res.orderId || '')} placed. Handover OTP: ${String(res.handoverOtp || 'Check Orders tab')}`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Checkout failed.');
    } finally {
      setBusy(false);
    }
  }

  async function createSubscriptionFromCart() {
    if (cartEntries.length === 0) return;
    if (!deliveryAddress.trim()) {
      setError('Enter your delivery address before starting a Fresh subscription.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await freshApi.createSubscription({
        deliveryDaysMask: subDaysMask || 127,
        deliverySlot: slot,
        deliveryAddress: deliveryAddress.trim(),
        items: cartEntries.map((e) => ({ vendorProductId: e.vendorProductId, skuId: e.skuId, quantity: e.quantity })),
      });
      setCart({});
      setNotice('Recurring Mana Fresh subscription created.');
      setTab('subscriptions');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create subscription.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubstitution(offerRef: string, decision: 'ACCEPT' | 'CANCEL_ITEM' | 'FULL_REFUND') {
    setBusy(true);
    setError('');
    try {
      await freshApi.respondSubstitution(offerRef, decision);
      setNotice(`Substitution offer ${offerRef} updated (${decision}).`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not respond to substitution offer.');
    } finally {
      setBusy(false);
    }
  }

  async function addToDailyBasket(productId: string) {
    setBusy(true);
    setError('');
    try {
      const mask = subDaysMask || 127;
      await api.post('/v1/daily-basket/items', {
        productId,
        quantity: 1,
        mon: (mask & 1) !== 0,
        tue: (mask & 2) !== 0,
        wed: (mask & 4) !== 0,
        thu: (mask & 8) !== 0,
        fri: (mask & 16) !== 0,
        sat: (mask & 32) !== 0,
        sun: (mask & 64) !== 0,
      });
      setNotice('Item added to your Daily Basket.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update Daily Basket.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleDailyBasketPause(pause: boolean) {
    setBusy(true);
    setError('');
    try {
      if (pause) {
        if (!pauseFrom || !pauseTo) {
          setError('Select pause start and end dates.');
          setBusy(false);
          return;
        }
        await api.post('/v1/daily-basket/pause', { pauseStartDate: pauseFrom, pauseEndDate: pauseTo, reason: 'Resident vacation pause' });
        setNotice(`Daily Basket paused from ${pauseFrom} to ${pauseTo}.`);
      } else {
        await freshApi.resumeDailyBasket();
        setNotice('Daily Basket resumed.');
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update Daily Basket status.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mana Fresh"
        description="Farm-fresh produce, Fresh Kitchen batters, Daily Basket subscriptions, and doorstep OTP delivery."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="space-y-0.5 text-sm">
            <div className="flex items-center gap-2 font-medium">
              <Badge variant={isServiceable ? 'success' : 'warning'}>{isServiceable ? 'Serviceable' : 'Outside zone'}</Badge>
              <span>{serviceability?.cityName ? `${serviceability.cityName} · ${serviceability.zoneName || ''}` : 'Community Fresh Delivery'}</span>
            </div>
            <p className="text-xs text-slate-500">
              {serviceability?.message || 'Check serviceability by postal code or community.'}
              {serviceability?.deliveryFee != null ? ` · Delivery fee ₹${serviceability.deliveryFee}` : ''}
              {serviceability?.freeDeliveryAbove != null ? ` (Free above ₹${serviceability.freeDeliveryAbove})` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input className="w-36" placeholder="Postal code" value={pincode} onChange={(e) => setPincode(e.target.value)} />
            <Button size="sm" variant="outline" onClick={() => void load()}>Check</Button>
          </div>
        </CardContent>
      </Card>

      {substitutions.map((offer) => (
        <NotificationBanner key={offer.offerRef} variant="warning">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <strong>Substitution needed ({offer.offerRef}):</strong> {offer.notificationMessage || `${offer.originalName} -> ${offer.substituteName}`}
            </div>
            <div className="flex gap-2">
              <Button size="sm" disabled={busy} onClick={() => void handleSubstitution(offer.offerRef, 'ACCEPT')}>Accept Swap</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleSubstitution(offer.offerRef, 'CANCEL_ITEM')}>Cancel Item</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleSubstitution(offer.offerRef, 'FULL_REFUND')}>Full Refund</Button>
            </div>
          </div>
        </NotificationBanner>
      ))}

      <div className="flex flex-wrap gap-2">
        {([
          ['storefront', 'Fresh Storefront'],
          ['kitchen', 'Fresh Kitchen & Daily Basket'],
          ['subscriptions', `Subscriptions (${subscriptions.length})`],
          ['orders', `Orders (${storefrontOrders.length + legacyOrders.length})`],
        ] as const).map(([key, label]) => (
          <Button key={key} size="sm" variant={tab === key ? 'primary' : 'outline'} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </div>

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading Mana Fresh" /></div> : tab === 'storefront' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input className="w-60" placeholder="Search vegetables, batters, dairy..." value={search} onChange={(e) => setSearch(e.target.value)} />
            {CATEGORIES.map((cat) => (
              <Button key={cat} size="sm" variant={category === cat ? 'primary' : 'outline'} onClick={() => setCategory(cat)}>
                {cat.replaceAll('_', ' ')}
              </Button>
            ))}
          </div>

          {cartEntries.length > 0 ? (
            <Card>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold">
                    Cart: {cartEntries.reduce((s, e) => s + e.quantity, 0)} items · Subtotal ₹{cartTotal.toFixed(2)}
                  </div>
                  <div className="flex items-center gap-1">
                    {WEEKDAYS.map((d) => {
                      const active = (subDaysMask & d.bit) !== 0;
                      return (
                        <Button key={d.bit} size="sm" variant={active ? 'primary' : 'outline'} onClick={() => setSubDaysMask((m) => active ? m & ~d.bit : m | d.bit)}>
                          {d.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Input placeholder="Tower / Flat / Delivery Address" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} />
                  <select className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" value={slot} onChange={(e) => setSlot(e.target.value)}>
                    <option value="06:00_08:00">Morning 6–8 AM</option>
                    <option value="08:00_10:00">Morning 8–10 AM</option>
                    <option value="17:00_19:00">Evening 5–7 PM</option>
                  </select>
                  <select className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'WALLET' | 'COD' | 'RAZORPAY')}>
                    <option value="WALLET">Mana Pay Wallet</option>
                    <option value="COD">Cash on Delivery</option>
                    <option value="RAZORPAY">Online (UPI / Card)</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy || !isServiceable} onClick={() => void checkoutCart()}>
                    {busy ? 'Submitting…' : 'Checkout Storefront Order'}
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy || !isServiceable} onClick={() => void createSubscriptionFromCart()}>
                    Start Recurring Subscription
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {catalog.length === 0 ? (
            <EmptyState title="No Fresh products" description="No Mana Fresh products matched this filter." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {catalog.map((product) => {
                const variant = activeVariantFor(product);
                const qty = cart[variant.sku]?.quantity ?? 0;
                return (
                  <Card key={product.id}>
                    <CardContent className="space-y-2 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-semibold">{product.name}</h2>
                        {product.freshCategory ? <Badge>{product.freshCategory}</Badge> : null}
                      </div>
                      <p className="text-xs text-slate-500">
                        {variant.packSize} · {variant.sku}
                        {product.shelfLifeHours ? ` · ${product.shelfLifeHours}h shelf life` : ''}
                      </p>
                      {product.variants && product.variants.length > 1 ? (
                        <select
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          value={variant.sku}
                          onChange={(e) => setSelectedSkus((cur) => ({ ...cur, [product.id]: e.target.value }))}
                        >
                          {product.variants.map((v) => (
                            <option key={v.sku} value={v.sku}>{v.variantName} ({v.packSize}) — ₹{v.price}</option>
                          ))}
                        </select>
                      ) : null}
                      <div className="flex items-center justify-between pt-2">
                        <span className="font-semibold text-emerald-800">₹{Number(variant.price).toLocaleString()}</span>
                        {qty > 0 ? (
                          <div className="flex items-center gap-2">
                            <Button size="sm" variant="outline" onClick={() => adjustCart(product, -1)}>-</Button>
                            <span className="text-sm font-medium">{qty}</span>
                            <Button size="sm" variant="outline" onClick={() => adjustCart(product, 1)}>+</Button>
                          </div>
                        ) : (
                          <Button size="sm" variant="outline" disabled={!variant.inStock} onClick={() => adjustCart(product, 1)}>
                            {variant.inStock ? 'Add' : 'Out of stock'}
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'kitchen' ? (
        <div className="space-y-4">
          {todayPass ? (
            <Card><CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div>
                <p className="text-sm font-semibold">Today&apos;s Daily Basket Pass: {todayPass.orderNumber}</p>
                <p className="text-xs text-slate-600">Handover OTP: <strong>{todayPass.handoverOtp}</strong> · Status: {todayPass.status}</p>
              </div>
              <Badge variant="success">QR: {todayPass.qrToken}</Badge>
            </CardContent></Card>
          ) : null}

          <Card><CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">My Daily Basket</h2>
                <p className="text-xs text-slate-500">Status: {basket?.status || 'NOT_CONFIGURED'} · Slot: {basket?.deliverySlot || '06:00_08:00'}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input className="w-36" type="date" value={pauseFrom} onChange={(e) => setPauseFrom(e.target.value)} />
                <Input className="w-36" type="date" value={pauseTo} onChange={(e) => setPauseTo(e.target.value)} />
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void toggleDailyBasketPause(true)}>Vacation Pause</Button>
                <Button size="sm" disabled={busy} onClick={() => void toggleDailyBasketPause(false)}>Resume</Button>
              </div>
            </div>
            {(basket?.items?.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">No recurring items in your Daily Basket yet.</p>
            ) : (
              <ul className="divide-y text-sm">
                {basket?.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between py-2">
                    <span>{item.productName || item.productId} × {item.quantity}</span>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void freshApi.removeDailyBasketItem(item.id).then(load)}>Remove</Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent></Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card><CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Fresh Kitchen Batters & Staples ({kitchenProducts.length})</h2>
              {kitchenProducts.map((kp) => (
                <div key={kp.productId} className="flex items-center justify-between rounded border p-3 text-sm">
                  <div>
                    <div className="font-medium">{kp.name}</div>
                    <div className="text-xs text-slate-500">{kp.category} · ₹{kp.price}</div>
                  </div>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void addToDailyBasket(kp.productId)}>Add to Basket</Button>
                </div>
              ))}
            </CardContent></Card>
            <Card><CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Breakfast Combos ({combos.length})</h2>
              {combos.map((combo) => (
                <div key={combo.comboCode} className="rounded border p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{combo.name}</span>
                    <Badge>₹{combo.basePrice}</Badge>
                  </div>
                  {combo.description ? <p className="text-xs text-slate-500">{combo.description}</p> : null}
                </div>
              ))}
            </CardContent></Card>
          </div>
        </div>
      ) : tab === 'subscriptions' ? (
        subscriptions.length === 0 ? (
          <EmptyState title="No Fresh subscriptions" description="Add produce or dairy from Storefront and click Start Recurring Subscription." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {subscriptions.map((sub) => (
              <Card key={sub.id}><CardContent className="space-y-2 p-5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Subscription #{sub.id}</span>
                  <Badge variant={sub.status === 'ACTIVE' ? 'success' : sub.status === 'PAUSED' ? 'warning' : 'default'}>{sub.status}</Badge>
                </div>
                <p className="text-xs text-slate-500">{sub.deliveryAddress} · Slot {sub.deliverySlot} · ₹{sub.dailyTotalAmount ?? 0}/delivery</p>
                {sub.lastSkippedOn ? <NotificationBanner variant="warning">Last skipped {sub.lastSkippedOn}: {sub.lastSkipReason}</NotificationBanner> : null}
                <ul className="text-xs text-slate-600">
                  {sub.items?.map((it, idx) => <li key={idx}>• {it.productName || `Product #${it.vendorProductId}`} × {it.quantity}</li>)}
                </ul>
                <div className="flex gap-2 pt-2">
                  {sub.status === 'ACTIVE' ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void freshApi.pauseSubscription(sub.id).then(load)}>Pause</Button> : null}
                  {sub.status === 'PAUSED' ? <Button size="sm" disabled={busy} onClick={() => void freshApi.resumeSubscription(sub.id).then(load)}>Resume</Button> : null}
                  {sub.status !== 'CANCELLED' ? <Button size="sm" variant="danger" disabled={busy} onClick={() => void freshApi.cancelSubscription(sub.id).then(load)}>Cancel</Button> : null}
                </div>
              </CardContent></Card>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {storefrontOrders.length > 0 ? (
            <Card><CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Mana Fresh Storefront Orders</h2>
              <ul className="divide-y text-sm">
                {storefrontOrders.map((order) => (
                  <li key={order.orderId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <span className="font-medium">{order.orderNumber}</span>
                      {order.handoverOtp ? <span className="ml-2 text-xs text-emerald-700">OTP: {order.handoverOtp}</span> : null}
                      <p className="text-xs text-slate-500">{order.deliveryAddress} · {order.deliverySlot}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge>{order.status}</Badge>
                      {order.totalAmount != null ? <span>₹{Number(order.totalAmount).toLocaleString()}</span> : null}
                      {(order.status === 'PENDING' || order.status === 'CONFIRMED') ? (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void freshApi.cancelStorefrontOrder(order.orderId).then(load)}>Cancel</Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent></Card>
          ) : null}
          {legacyOrders.length > 0 ? (
            <Card><CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Subscription & Direct Fresh Orders</h2>
              <ul className="divide-y text-sm">
                {legacyOrders.map((order) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>{order.orderNumber || `Order #${order.id}`}</span>
                    <div className="flex items-center gap-2">
                      <Badge>{order.status || 'PLACED'}</Badge>
                      {order.totalAmount != null ? <span>₹{Number(order.totalAmount).toLocaleString()}</span> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent></Card>
          ) : null}
          {storefrontOrders.length === 0 && legacyOrders.length === 0 ? (
            <EmptyState title="No Fresh orders yet" description="Orders from Mana Fresh Storefront or recurring subscriptions will appear here." />
          ) : null}
        </div>
      )}
    </div>
  );
}
