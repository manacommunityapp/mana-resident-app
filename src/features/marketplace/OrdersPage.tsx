import { useEffect, useState } from 'react';
import { createMarketplaceApi, ManaApiError, type MarketplaceOrder } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, EmptyState, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';

type ResidentShipmentEvent = {
  id: string;
  status: string;
  label: string;
  actorRole?: string;
  locationLabel?: string;
  occurredAt: string;
  note?: string;
  isStaffOnly?: boolean;
};

type ResidentShipmentView = {
  shipmentId: string;
  status: string;
  identityMode?: 'CARRIER_AWB' | 'MANA_INTERNAL';
  carrierName?: string;
  awbNumber?: string;
  deliveryWindow?: string;
  events?: ResidentShipmentEvent[];
};

function filterResidentEvents(events: ResidentShipmentEvent[]): ResidentShipmentEvent[] {
  return events
    .filter((ev) => !ev.isStaffOnly)
    .map((ev) => ({
      ...ev,
      note: ev.note && !/awb|override|staff|crate|shelf/i.test(ev.note) ? ev.note : undefined,
    }));
}

const marketplace = createMarketplaceApi(api);
const money = (amount: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);
const dateLabel = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString(); };
const variantFor = (value: string) => ['COMPLETED', 'DELIVERED', 'PAID'].includes(value.toUpperCase()) ? 'success' as const : ['CANCELLED', 'FAILED', 'REFUNDED'].includes(value.toUpperCase()) ? 'danger' as const : 'warning' as const;

export default function OrdersPage() {
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshIndex, setRefreshIndex] = useState(0);
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
  const [trackingByOrder, setTrackingByOrder] = useState<Record<number, { loading: boolean; data?: ResidentShipmentView | null; message?: string }>>({});

  async function toggleTracking(orderId: number) {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(orderId);
    if (trackingByOrder[orderId]?.data !== undefined || trackingByOrder[orderId]?.message) return;
    setTrackingByOrder((prev) => ({ ...prev, [orderId]: { loading: true } }));
    try {
      const shipment = await api.get<ResidentShipmentView>(`/v1/shipments/orders/${encodeURIComponent(String(orderId))}`);
      setTrackingByOrder((prev) => ({ ...prev, [orderId]: { loading: false, data: shipment } }));
    } catch (cause) {
      const unavailable = cause instanceof ManaApiError && (cause.status === 404 || cause.status === 405 || cause.status === 501);
      setTrackingByOrder((prev) => ({
        ...prev,
        [orderId]: {
          loading: false,
          data: null,
          message: unavailable
            ? 'Detailed scan timeline is not available for this order yet. Current status is shown above.'
            : cause instanceof Error
              ? cause.message
              : 'Could not load shipment timeline.',
        },
      }));
    }
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    marketplace.getMyPurchases(pageIndex, 10)
      .then((result) => { if (active) { setOrders(result.content); setTotalPages(result.totalPages); setTotalElements(result.totalElements); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load your marketplace orders.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [pageIndex, refreshIndex]);

  return <div className="space-y-5">
    <PageHeader title="My orders" description="Track purchases placed in your current community marketplace." actions={<Button variant="outline" disabled={loading} onClick={() => setRefreshIndex((value) => value + 1)}>Refresh</Button>} />
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
    <Card><CardContent className="p-0">
      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading your orders" /></div> : error ? <div className="space-y-3 p-5"><p className="font-medium">Orders unavailable</p><p className="text-sm text-slate-600">Your order history could not be loaded. Try again to see your purchases.</p><Button variant="outline" onClick={() => setRefreshIndex((value) => value + 1)}>Retry</Button></div> : orders.length === 0 ? <EmptyState title="No orders yet" description="Orders you place from the marketplace will appear here." /> : <div className="divide-y divide-slate-200">{orders.map((order) => {
        const track = trackingByOrder[order.id];
        const safeEvents = filterResidentEvents(track?.data?.events ?? []);
        return <article className="space-y-3 p-4 sm:p-5" key={order.id}>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">Order {order.orderNumber}</p><p className="text-sm text-slate-500">Placed {dateLabel(order.createdAt)} · Seller: {order.seller.fullName}</p></div><div className="flex gap-2"><Badge variant={variantFor(order.status)}>{order.status.replaceAll('_', ' ')}</Badge>{order.paymentStatus ? <Badge variant={variantFor(order.paymentStatus)}>{order.paymentStatus}</Badge> : null}</div></div>
          <ul className="space-y-1 text-sm text-slate-700">{order.items.map((item) => <li key={item.id}>{item.quantity} × {item.listingTitle} <span className="text-slate-500">({money(item.unitPrice)} each)</span></li>)}</ul>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm">
            <span className="text-slate-500">{order.deliveryMethod ? order.deliveryMethod.replaceAll('_', ' ') : 'Delivery details'}{order.updatedAt ? ` · Updated ${dateLabel(order.updatedAt)}` : ''}</span>
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" onClick={() => void toggleTracking(order.id)}>{expandedOrderId === order.id ? 'Hide tracking' : 'Track shipment'}</Button>
              <strong>Total {money(order.totalAmount)}</strong>
            </div>
          </div>
          {expandedOrderId === order.id ? <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            {track?.loading ? <Spinner label="Loading shipment timeline" /> : track?.data ? <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <strong>Shipment {track.data.shipmentId}</strong>
                <Badge variant={variantFor(track.data.status)}>{track.data.status.replaceAll('_', ' ')}</Badge>
                {track.data.carrierName ? <span className="text-xs text-slate-600">{track.data.carrierName}</span> : null}
                {track.data.deliveryWindow ? <span className="text-xs text-slate-600">· Window: {track.data.deliveryWindow}</span> : null}
              </div>
              {safeEvents.length === 0 ? <p className="text-xs text-slate-500">No scan events recorded yet.</p> : <ol className="space-y-1.5 border-l-2 border-slate-300 pl-3">{safeEvents.map((ev) => <li key={ev.id} className="text-xs"><span className="font-medium text-slate-800">{ev.label}</span> <span className="text-slate-500">· {dateLabel(ev.occurredAt)}{ev.locationLabel ? ` · ${ev.locationLabel}` : ''}</span>{ev.note ? <p className="text-slate-600">{ev.note}</p> : null}</li>)}</ol>}
            </div> : <p className="text-xs text-slate-600">{track?.message || 'Tracking details unavailable.'}</p>}
          </div> : null}
        </article>;
      })}</div>}
      {!loading && !error && totalPages > 1 ? <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 text-sm"><span>{totalElements.toLocaleString()} orders · page {pageIndex + 1} of {totalPages}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={pageIndex === 0} onClick={() => setPageIndex((value) => Math.max(0, value - 1))}>Previous</Button><Button variant="outline" size="sm" disabled={pageIndex + 1 >= totalPages} onClick={() => setPageIndex((value) => value + 1)}>Next</Button></div></div> : null}
    </CardContent></Card>
  </div>;
}
