import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  NotificationBanner,
  PageHeader,
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { unavailableReason } from '../../lib/availability';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from '../../lib/loadProblems';
import { LoadProblemsBanner } from '../../components/LoadProblemsBanner';

export type ResidentExtrasTab = 'tracking' | 'wearables' | 'pooja' | 'housie';

type AnyRec = Record<string, unknown>;

const TABS: Array<[ResidentExtrasTab, string]> = [
  ['tracking', 'Service Tracking'],
  ['wearables', 'Wearables'],
  ['pooja', 'Pooja & Sevas'],
  ['housie', 'Kitty Housie'],
];

function asList(value: unknown): AnyRec[] {
  if (Array.isArray(value)) return value as AnyRec[];
  if (value && typeof value === 'object') {
    const obj = value as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

export default function ResidentExtrasPage({
  initialTab = 'tracking',
}: {
  initialTab?: ResidentExtrasTab;
}) {
  const { id: routeBookingId } = useParams<{ id?: string }>();
  const [tab, setTab] = useState<ResidentExtrasTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  // Tracking state
  const [bookingId, setBookingId] = useState(routeBookingId ?? '');
  const [location, setLocation] = useState<AnyRec | null>(null);

  // Wearables state
  const [providers, setProviders] = useState<AnyRec[]>([]);

  // Pooja state
  const [poojaTypes, setPoojaTypes] = useState<AnyRec[]>([]);
  const [myPoojas, setMyPoojas] = useState<AnyRec[]>([]);
  const [myPoojasError, setMyPoojasError] = useState<string | null>(null);

  // Housie state
  const [roomCode, setRoomCode] = useState('');
  const [activeRoom, setActiveRoom] = useState<AnyRec | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (routeBookingId) setBookingId(routeBookingId);
  }, [routeBookingId]);

  const loadTracking = useCallback(async (targetId: string) => {
    const trimmed = targetId.trim();
    if (!trimmed) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.get<AnyRec>(`/helpdesk/tracking/${encodeURIComponent(trimmed)}`);
      setLocation(res);
    } catch (err) {
      setLocation(null);
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Unable to load tracking data.' });
    } finally {
      setBusy(false);
    }
  }, []);

  const loadOverviewData = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, ptRes, mpRes] = await Promise.allSettled([
        api.get<unknown>('/healthguard/wearables/providers'),
        api.get<unknown>('/events/pooja-types'),
        api.get<unknown>('/events/pooja-registrations/my'),
      ]);
      setProviders(wRes.status === 'fulfilled' ? asList(wRes.value) : []);
      setPoojaTypes(ptRes.status === 'fulfilled' ? asList(ptRes.value) : []);
      setMyPoojas(mpRes.status === 'fulfilled' ? asList(mpRes.value) : []);
      setMyPoojasError(mpRes.status === 'rejected' ? unavailableReason(mpRes.reason, 'My Pooja Registrations') : null);
      setProblems(findLoadProblems(['wearable providers', 'pooja types'], [wRes, ptRes]));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverviewData();
  }, [loadOverviewData]);

  useEffect(() => {
    if (routeBookingId) void loadTracking(routeBookingId);
  }, [routeBookingId, loadTracking]);

  async function runAction(successText: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: successText });
      await loadOverviewData();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed.' });
    } finally {
      setBusy(false);
    }
  }

  const handleTrackSubmit = (e: FormEvent) => {
    e.preventDefault();
    void loadTracking(bookingId);
  };

  const handleJoinRoom = async (e: FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const room = await api.post<AnyRec>('/v1/kitty-games/rooms/join-by-code', {
        roomCode: roomCode.trim().toUpperCase(),
      });
      setActiveRoom(room);
      setNotice({ variant: 'success', text: `Joined room "${textOf(room, 'roomName')}".` });
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not join room.' });
    } finally {
      setBusy(false);
    }
  };

  const lat = location && typeof location.latitude === 'number' ? location.latitude : null;
  const lng = location && typeof location.longitude === 'number' ? location.longitude : null;
  const mapsUrl = lat !== null && lng !== null
    ? `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`
    : null;
  const calledNumbers = activeRoom && Array.isArray(activeRoom.calledNumbers)
    ? (activeRoom.calledNumbers as number[])
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Service Tracking, Wearables, Pooja & Housie"
        description="Track live technician arrivals, manage connected health wearables, view community pooja registrations, and join Kitty Party Housie rooms."
      />

      {notice && (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      )}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadOverviewData()} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Connected Wearables" value={providers.filter((p) => String(p.status).toUpperCase() === 'CONNECTED').length} helper={`Total providers: ${providers.length}`} />
        <StatCard label="Pooja Types" value={poojaTypes.length} />
        <StatCard label="My Pooja Bookings" value={myPoojasError ? '—' : myPoojas.length} />
        <StatCard label="Active Housie Room" value={activeRoom ? textOf(activeRoom, 'roomCode') : 'None'} />
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>

      {loading && tab !== 'tracking' && tab !== 'housie' ? (
        <div className="grid min-h-40 place-items-center"><Spinner label="Loading details" /></div>
      ) : null}

      {tab === 'tracking' && (
        <Card>
          <CardHeader><CardTitle>Live Technician / Service Tracking</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleTrackSubmit} className="flex flex-wrap gap-2">
              <Input
                className="max-w-xs"
                placeholder="Enter Booking ID (e.g. 1042)"
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                required
              />
              <Button type="submit" disabled={busy}>Check Location</Button>
            </form>
            {!location ? (
              <EmptyState title="Enter a service booking ID" description="Check the last reported GPS ping from the assigned technician." />
            ) : location.message ? (
              <p className="text-sm text-slate-600">{textOf(location, 'message')}</p>
            ) : (
              <div className="space-y-2 rounded-lg border p-4 text-sm">
                <p><strong>Coordinates:</strong> {textOf(location, 'latitude')}, {textOf(location, 'longitude')}</p>
                <p><strong>Accuracy:</strong> {textOf(location, 'accuracy')} m</p>
                <p><strong>Last Updated:</strong> {textOf(location, 'recordedAt')}</p>
                {mapsUrl ? (
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-block font-medium text-emerald-700 underline">
                    Open in Google Maps
                  </a>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!loading && tab === 'wearables' && (
        <Card>
          <CardHeader><CardTitle>Connected Health Wearables ({providers.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {providers.length === 0 ? (
              <EmptyState title="No wearable providers available" description="Supported fitness integrations appear here once enabled." />
            ) : (
              providers.map((p, idx) => {
                const provider = textOf(p, 'provider');
                const connected = String(p.status).toUpperCase() === 'CONNECTED';
                return (
                  <div key={String(p.provider ?? idx)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{textOf(p, 'displayName', 'provider')}</p>
                      <p className="text-xs text-slate-500">
                        Records synced: {textOf(p, 'recordsSyncedTotal')} · Last sync: {textOf(p, 'lastSyncedAt')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={connected ? 'success' : 'default'}>{textOf(p, 'status')}</Badge>
                      {connected ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void runAction(`${provider} sync triggered.`, () => api.post(`/healthguard/wearables/providers/${encodeURIComponent(provider)}/sync`, {}))}
                          >
                            Sync Now
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void runAction(`${provider} disconnected.`, () => api.delete(`/healthguard/wearables/providers/${encodeURIComponent(provider)}`))}
                          >
                            Disconnect
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      )}

      {!loading && tab === 'pooja' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Available Poojas & Sevas ({poojaTypes.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {poojaTypes.length === 0 ? (
                <EmptyState title="No pooja types configured" description="Community festival poojas and temple sevas appear here." />
              ) : (
                poojaTypes.map((pt, idx) => (
                  <div key={String(pt.id ?? idx)} className="rounded-lg border p-3 text-sm">
                    <p className="font-semibold">{textOf(pt, 'name', 'title')}</p>
                    {pt.description ? <p className="mt-1 text-xs text-slate-600">{textOf(pt, 'description')}</p> : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>My Pooja Registrations{myPoojasError ? '' : ` (${myPoojas.length})`}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {myPoojasError ? (
                <EmptyState title="Pooja registrations unavailable" description={myPoojasError} />
              ) : myPoojas.length === 0 ? (
                <EmptyState title="No pooja registrations yet" description="Your scheduled community pooja bookings appear here." />
              ) : (
                myPoojas.map((r, idx) => (
                  <div key={String(r.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{textOf(r, 'poojaSlotName', 'category')}</p>
                      <p className="text-xs text-slate-500">{[r.poojaSlotDate, r.poojaSlotTime].filter(Boolean).join(' · ') || '—'}</p>
                    </div>
                    <Badge>{textOf(r, 'status', 'paymentStatus')}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'housie' && (
        <Card>
          <CardHeader><CardTitle>Kitty Party Housie Room</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={(e) => void handleJoinRoom(e)} className="flex flex-wrap gap-2">
              <Input
                className="max-w-xs uppercase"
                placeholder="Enter Room Code"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                required
              />
              <Button type="submit" disabled={busy}>Join Room</Button>
            </form>

            {!activeRoom ? (
              <EmptyState title="No active Housie room" description="Enter the code shared by your Kitty Party host to join a live game." />
            ) : (
              <div className="space-y-3 rounded-lg border p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-base">{textOf(activeRoom, 'roomName')}</strong>
                  <Badge variant={activeRoom.status === 'ACTIVE' ? 'success' : 'default'}>{textOf(activeRoom, 'status')}</Badge>
                </div>
                <p className="text-xs text-slate-500">
                  Code: <strong>{textOf(activeRoom, 'roomCode')}</strong> · Players: {textOf(activeRoom, 'activePlayersCount')} · Last Number: <strong>{textOf(activeRoom, 'lastCalledNumber')}</strong>
                </p>
                {calledNumbers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {calledNumbers.map((num) => (
                      <span key={num} className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-900">
                        {num}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
