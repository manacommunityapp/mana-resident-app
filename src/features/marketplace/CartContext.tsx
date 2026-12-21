import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createMarketplaceApi, type MarketplaceCoupon, type MarketplaceOrder, type MarketplaceOrderRequest } from '@manacommunityapp/api-sdk';
import { api } from '../../lib/api';

export interface CartItem {
  id: string | number;
  title: string;
  price: number;
  category?: string;
  imageUrl?: string;
  sellerId?: number;
  sellerName?: string;
  quantity: number;
  maxQuantity?: number;
}

export type DeliveryMethod = 'FLAT_PICKUP' | 'CLUBHOUSE' | 'GATE_SECURITY' | 'DOORSTEP_DELIVERY';
export type PaymentMode = 'COMMUNITY_WALLET' | 'CASH_ON_HANDOVER';
export interface CheckoutResult { orders: MarketplaceOrder[]; failedSellers: string[] }

interface CartValue {
  items: CartItem[];
  addItem(item: Omit<CartItem, 'quantity'>, quantity?: number): boolean;
  removeItem(id: string | number): void;
  updateQuantity(id: string | number, quantity: number): void;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  totalItems: number;
  coupon: MarketplaceCoupon | null;
  applyCoupon(code: string): Promise<boolean>;
  removeCoupon(): void;
  deliveryMethod: DeliveryMethod;
  setDeliveryMethod(method: DeliveryMethod): void;
  deliveryAddress: string;
  setDeliveryAddress(value: string): void;
  deliveryNotes: string;
  setDeliveryNotes(value: string): void;
  paymentMode: PaymentMode;
  setPaymentMode(mode: PaymentMode): void;
  message: string;
  checkout(walletAvailable: boolean): Promise<CheckoutResult | null>;
  checkingOut: boolean;
  clearCart(): void;
}

const CartContext = createContext<CartValue | null>(null);
const marketplace = createMarketplaceApi(api);
const CART_STORAGE_PREFIX = 'mana_marketplace_cart';

function loadCart(storageKey: string): CartItem[] {
  try {
    const value = window.localStorage.getItem(storageKey);
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function orderable(item: Pick<CartItem, 'id' | 'sellerId'>): boolean {
  return typeof item.sellerId === 'number' && Number.isInteger(Number(item.id)) && String(item.id).trim() !== '';
}

export function CartProvider({ userId, communityId, children }: { userId: string; communityId: number; children: ReactNode }) {
  const storageKey = CART_STORAGE_PREFIX + '_' + encodeURIComponent(userId) + '_' + communityId;
  const [items, setItems] = useState<CartItem[]>(() => loadCart(storageKey));
  const [coupon, setCoupon] = useState<MarketplaceCoupon | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('FLAT_PICKUP');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH_ON_HANDOVER');
  const [message, setMessage] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  useEffect(() => {
    try { window.localStorage.setItem(storageKey, JSON.stringify(items)); } catch { /* storage may be disabled */ }
  }, [items, storageKey]);

  const totalItems = useMemo(() => items.reduce((total, item) => total + item.quantity, 0), [items]);
  const subtotal = useMemo(() => items.reduce((total, item) => total + item.price * item.quantity, 0), [items]);
  const sellerCount = new Set(items.map((item) => item.sellerId ?? 'seller:' + (item.sellerName ?? ''))).size;
  const feePerOrder = deliveryMethod === 'DOORSTEP_DELIVERY' ? 30 : deliveryMethod === 'GATE_SECURITY' ? 15 : 0;
  const rawDeliveryFee = feePerOrder * sellerCount;
  let deliveryFee = rawDeliveryFee;
  let discountAmount = 0;
  if (coupon?.discountType === 'PERCENTAGE') {
    const amount = subtotal * coupon.discountValue / 100;
    discountAmount = coupon.maxDiscount ? Math.min(amount, coupon.maxDiscount) : amount;
  } else if (coupon?.discountType === 'FIXED') {
    discountAmount = Math.min(subtotal, coupon.discountValue);
  } else if (coupon?.discountType === 'FREE_DELIVERY') {
    deliveryFee = 0;
    discountAmount = rawDeliveryFee;
  }
  const totalAmount = Math.max(0, subtotal - (coupon?.discountType === 'FREE_DELIVERY' ? 0 : discountAmount) + deliveryFee);

  function addItem(item: Omit<CartItem, 'quantity'>, quantity = 1): boolean {
    if (!orderable(item)) {
      setMessage('This item is not orderable yet.');
      return false;
    }
    const existing = items.find((entry) => String(entry.id) === String(item.id));
    const cap = item.maxQuantity ?? existing?.maxQuantity;
    const wanted = (existing?.quantity ?? 0) + quantity;
    if (cap !== undefined && wanted > cap) {
      setMessage(cap <= 0 ? item.title + ' is out of stock.' : 'Only ' + cap + ' of ' + item.title + ' available.');
      return false;
    }
    setItems((previous) => previous.some((entry) => String(entry.id) === String(item.id))
      ? previous.map((entry) => String(entry.id) === String(item.id) ? { ...entry, maxQuantity: cap, quantity: wanted } : entry)
      : [...previous, { ...item, quantity }]);
    setMessage('Added ' + item.title + ' to cart.');
    return true;
  }

  function removeItem(id: string | number) {
    setItems((previous) => previous.filter((item) => String(item.id) !== String(id)));
    setMessage('Item removed from cart.');
  }

  function updateQuantity(id: string | number, quantity: number) {
    if (quantity <= 0) { removeItem(id); return; }
    const item = items.find((entry) => String(entry.id) === String(id));
    if (item?.maxQuantity !== undefined && quantity > item.maxQuantity) {
      setMessage('Only ' + item.maxQuantity + ' of ' + item.title + ' available.');
      return;
    }
    setItems((previous) => previous.map((entry) => String(entry.id) === String(id) ? { ...entry, quantity } : entry));
  }

  function clearCart() {
    setItems([]);
    setCoupon(null);
  }

  async function applyCoupon(code: string): Promise<boolean> {
    const result = await marketplace.validateCoupon(code.trim().toUpperCase(), subtotal);
    if (!result.valid || !result.coupon) {
      setMessage(result.message || 'Invalid coupon code.');
      return false;
    }
    if (subtotal < result.coupon.minOrderAmount) {
      setMessage('Minimum order amount of ' + result.coupon.minOrderAmount + ' required for this coupon.');
      return false;
    }
    setCoupon(result.coupon);
    setMessage('Coupon ' + result.coupon.code + ' applied.');
    return true;
  }

  function removeCoupon() {
    setCoupon(null);
    setMessage('Coupon removed.');
  }

  async function checkout(walletAvailable: boolean): Promise<CheckoutResult | null> {
    setMessage('');
    if (items.length === 0) { setMessage('Your cart is empty.'); return null; }
    if (paymentMode === 'COMMUNITY_WALLET' && !walletAvailable) {
      setMessage('Mana Wallet is unavailable for this community. Choose cash on handover.');
      return null;
    }
    const orderItems = items.filter(orderable);
    if (orderItems.length !== items.length) {
      setItems(orderItems);
      setMessage('Removed sample items that cannot be ordered. Review the cart and try again.');
      return null;
    }

    setCheckingOut(true);
    const deliveryLabels: Record<DeliveryMethod, NonNullable<MarketplaceOrderRequest['deliveryMode']>> = {
      FLAT_PICKUP: 'CLUBHOUSE_PICKUP',
      CLUBHOUSE: 'CLUBHOUSE_PICKUP',
      GATE_SECURITY: 'GATE_HANDOVER',
      DOORSTEP_DELIVERY: 'DOORSTEP',
    };
    const paymentMethods: Record<PaymentMode, NonNullable<MarketplaceOrderRequest['paymentMethod']>> = {
      CASH_ON_HANDOVER: 'CASH_ON_HANDOVER',
      COMMUNITY_WALLET: 'WALLET',
    };
    const deliveryInfo = deliveryMethod.replaceAll('_', ' ') + ' | ' + deliveryAddress + (deliveryNotes ? ' (' + deliveryNotes + ')' : '');
    const bySeller = new Map<number, CartItem[]>();
    for (const item of orderItems) bySeller.set(item.sellerId!, [...(bySeller.get(item.sellerId!) ?? []), item]);

    const orders: MarketplaceOrder[] = [];
    const failedSellers: string[] = [];
    let couponSent = false;
    try {
      for (const [sellerId, sellerItems] of bySeller) {
        const sellerSubtotal = sellerItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
        const request: MarketplaceOrderRequest = {
          sellerId,
          items: sellerItems.map((item) => ({ listingId: Number(item.id), quantity: item.quantity, unitPrice: item.price })),
          totalAmount: sellerSubtotal,
          deliveryFee: feePerOrder,
          couponCode: coupon && !couponSent ? coupon.code : undefined,
          paymentMethod: paymentMethods[paymentMode],
          deliveryMode: deliveryLabels[deliveryMethod],
          deliveryAddress: deliveryInfo,
          notes: deliveryNotes || undefined,
        };
        try {
          const order = await marketplace.createOrder(request);
          orders.push(order);
          couponSent = couponSent || request.couponCode !== undefined;
          const completed = new Set(sellerItems.map((item) => String(item.id)));
          setItems((previous) => previous.filter((item) => !completed.has(String(item.id))));
        } catch {
          failedSellers.push(sellerItems[0].sellerName || 'a seller');
        }
      }
      if (couponSent) setCoupon(null);
      const parts = [];
      if (orders.length) parts.push(orders.length === 1 ? 'Order ' + orders[0].orderNumber + ' placed.' : orders.length + ' orders placed.');
      if (failedSellers.length) parts.push('Could not place order for ' + failedSellers.join(', ') + '. Their items remain in your cart.');
      setMessage(parts.join(' '));
      return orders.length || failedSellers.length ? { orders, failedSellers } : null;
    } finally {
      setCheckingOut(false);
    }
  }

  return <CartContext.Provider value={{
    items, addItem, removeItem, updateQuantity, subtotal, deliveryFee, discountAmount, totalAmount, totalItems,
    coupon, applyCoupon, removeCoupon, deliveryMethod, setDeliveryMethod, deliveryAddress, setDeliveryAddress,
    deliveryNotes, setDeliveryNotes, paymentMode, setPaymentMode, message, checkout, checkingOut, clearCart,
  }}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
}
