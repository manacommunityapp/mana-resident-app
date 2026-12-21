import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { createMarketplaceApi, type MarketplaceCheckoutOptions } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, FormField, Input, PageHeader, Select } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { useCart } from './CartContext';

const marketplace = createMarketplaceApi(api);
function money(value: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

export default function CartPage() {
  const cart = useCart();
  const navigate = useNavigate();
  const [options, setOptions] = useState<MarketplaceCheckoutOptions | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [busyCoupon, setBusyCoupon] = useState(false);
  const [checkoutOptionsMessage, setCheckoutOptionsMessage] = useState('');

  useEffect(() => {
    let active = true;
    marketplace.getCheckoutOptions().then((value) => { if (active) setOptions(value); })
      .catch(() => { if (active) setCheckoutOptionsMessage('Payment options are unavailable. Cash on handover remains available.'); });
    return () => { active = false; };
  }, []);

  const walletAvailable = Boolean(options?.gatewayOptions.includes('MANA_PAY'));

  async function applyCoupon() {
    setBusyCoupon(true);
    await cart.applyCoupon(couponInput);
    setBusyCoupon(false);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Shopping cart" description="Review items and choose delivery and payment for your orders." />
      {cart.message ? <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm">{cart.message}</p> : null}
      {checkoutOptionsMessage ? <p role="status" className="text-sm text-amber-700">{checkoutOptionsMessage}</p> : null}
      {cart.items.length === 0 ? (
        <Card><CardContent className="space-y-3 p-6"><p>Your cart is empty.</p><Button variant="outline" onClick={() => navigate('/marketplace/wishlist')}>Go to wishlist</Button></CardContent></Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
          <div className="space-y-3">
            {cart.items.map((item) => (
              <Card key={String(item.id)}><CardContent className="flex flex-wrap items-center gap-4 p-4">
                {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-16 w-16 rounded-lg object-cover" /> : null}
                <div className="min-w-48 flex-1"><h2 className="font-semibold">{item.title}</h2><p className="text-sm text-slate-500">{item.sellerName} · {money(item.price)}</p></div>
                <Input aria-label={'Quantity for ' + item.title} type="number" min="1" step="1" max={item.maxQuantity} value={item.quantity} className="w-24" onChange={(event) => cart.updateQuantity(item.id, Number(event.target.value))} />
                <Button variant="outline" onClick={() => cart.removeItem(item.id)}>Remove</Button>
              </CardContent></Card>
            ))}
            <Button variant="outline" onClick={cart.clearCart}>Clear cart</Button>
          </div>
          <Card><CardContent className="space-y-4 p-5">
            <h2 className="font-semibold">Order and delivery</h2>
            <FormField label="Delivery / pickup">
              <Select value={cart.deliveryMethod} onChange={(event) => cart.setDeliveryMethod(event.target.value as typeof cart.deliveryMethod)}>
                <option value="FLAT_PICKUP">Flat pickup · Free</option>
                <option value="CLUBHOUSE">Clubhouse handover · Free</option>
                <option value="GATE_SECURITY">Security gate · +₹15 per seller</option>
                <option value="DOORSTEP_DELIVERY">Doorstep · +₹30 per seller</option>
              </Select>
            </FormField>
            <FormField label="Delivery address"><Input value={cart.deliveryAddress} onChange={(event) => cart.setDeliveryAddress(event.target.value)} /></FormField>
            <FormField label="Delivery notes"><Input value={cart.deliveryNotes} onChange={(event) => cart.setDeliveryNotes(event.target.value)} /></FormField>
            <FormField label="Payment">
              <Select value={cart.paymentMode} onChange={(event) => cart.setPaymentMode(event.target.value as typeof cart.paymentMode)}>
                <option value="CASH_ON_HANDOVER">Cash on handover</option>
                {walletAvailable ? <option value="COMMUNITY_WALLET">Mana Wallet</option> : null}
              </Select>
            </FormField>
            <div className="flex gap-2">
              <Input aria-label="Coupon code" placeholder="Coupon code" value={couponInput} onChange={(event) => setCouponInput(event.target.value)} />
              <Button variant="outline" disabled={busyCoupon || !couponInput.trim()} onClick={() => void applyCoupon()}>{busyCoupon ? 'Checking…' : 'Apply'}</Button>
              {cart.coupon ? <Button variant="outline" onClick={cart.removeCoupon}>Remove</Button> : null}
            </div>
            <div className="space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{money(cart.subtotal)}</span></div>
              <div className="flex justify-between"><span>Delivery</span><span>{money(cart.deliveryFee)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span>-{money(cart.discountAmount)}</span></div>
              <div className="flex justify-between border-t pt-2 font-bold"><span>Total</span><span>{money(cart.totalAmount)}</span></div>
            </div>
            <Button className="w-full" disabled={cart.checkingOut || (cart.paymentMode === 'COMMUNITY_WALLET' && !walletAvailable)} onClick={() => void cart.checkout(walletAvailable)}>
              {cart.checkingOut ? 'Placing orders…' : 'Place order'}
            </Button>
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
