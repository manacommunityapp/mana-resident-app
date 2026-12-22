import type { RazorpayVerification, UnifiedPaymentOrder } from '@manacommunityapp/api-sdk';

type CashfreeCheckout = (options: { paymentSessionId: string; redirectTarget: '_modal' }) => Promise<unknown>;
type RazorpayOptions = {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  handler: (result: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => void;
  modal: { ondismiss: () => void };
};

type GatewayWindow = Window & {
  Cashfree?: (options: { mode: 'production' | 'sandbox' }) => { checkout: CashfreeCheckout };
  Razorpay?: new (options: RazorpayOptions) => { open(): void };
};

const gatewayWindow = window as GatewayWindow;
const loadingScripts = new Map<string, Promise<void>>();

function loadScript(url: string): Promise<void> {
  const existing = loadingScripts.get(url);
  if (existing) return existing;
  const pending = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      loadingScripts.delete(url);
      reject(new Error('Payment checkout could not be loaded. Please retry.'));
    };
    document.head.appendChild(script);
  });
  loadingScripts.set(url, pending);
  return pending;
}

export type HostedGateway = 'CASHFREE' | 'RAZORPAY';

function cashfreeMode() {
  const configured = import.meta.env.VITE_CASHFREE_MODE;
  return configured === 'production' || configured === 'sandbox' ? configured : null;
}

export function supportsHostedGateway(gateway: string): gateway is HostedGateway {
  return gateway === 'RAZORPAY' || (gateway === 'CASHFREE' && cashfreeMode() !== null);
}

export async function openHostedCheckout(order: UnifiedPaymentOrder): Promise<RazorpayVerification | undefined> {
  if (order.gateway === 'CASHFREE') {
    const mode = cashfreeMode();
    if (!mode || !order.paymentSessionId) throw new Error('Cashfree checkout is not configured for this deployment.');
    if (!gatewayWindow.Cashfree) await loadScript('https://sdk.cashfree.com/js/v3/cashfree.js');
    const cashfree = gatewayWindow.Cashfree;
    if (!cashfree) throw new Error('Cashfree checkout could not be initialized.');
    await cashfree({ mode }).checkout({ paymentSessionId: order.paymentSessionId, redirectTarget: '_modal' });
    return undefined;
  }

  if (order.gateway === 'RAZORPAY') {
    if (!order.gatewayKeyId || !order.gatewayOrderId) throw new Error('Razorpay checkout details are unavailable.');
    const amount = Math.round(Number(order.grossAmount) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0 || order.currency !== 'INR') throw new Error('Payment total is unavailable.');
    if (!gatewayWindow.Razorpay) await loadScript('https://checkout.razorpay.com/v1/checkout.js');
    const Razorpay = gatewayWindow.Razorpay;
    if (!Razorpay) throw new Error('Razorpay checkout could not be initialized.');
    return new Promise((resolve, reject) => {
      const checkout = new Razorpay({
        key: order.gatewayKeyId!,
        order_id: order.gatewayOrderId!,
        amount,
        currency: order.currency,
        name: 'Mana',
        handler: (result) => resolve({
          razorpayOrderId: result.razorpay_order_id,
          razorpayPaymentId: result.razorpay_payment_id,
          razorpaySignature: result.razorpay_signature,
        }),
        modal: { ondismiss: () => resolve(undefined) },
      });
      try { checkout.open(); } catch (cause) { reject(cause); }
    });
  }

  throw new Error('This payment gateway is not supported by the hosted checkout.');
}
