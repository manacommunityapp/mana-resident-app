import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';

const ext = createPortalModulesApi(api);
type TravelTab = 'commute' | 'mobility' | 'trips' | 'movies-experiences';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function ResidentTravelHubPage({
  canViewMovies = false,
}: {
  canViewMovies?: boolean;
}) {
  const [tab, setTab] = useState<TravelTab>('commute');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [rides, setRides] = useState<PortalRecord[]>([]);
  const [myOffers, setMyOffers] = useState<PortalRecord[]>([]);
  const [myRideBookings, setMyRideBookings] = useState<PortalRecord[]>([]);
  const [activeMobility, setActiveMobility] = useState<PortalRecord[]>([]);
  const [mobilityHistory, setMobilityHistory] = useState<PortalRecord[]>([]);
  const [trips, setTrips] = useState<PortalRecord[]>([]);
  const [tripBookings, setTripBookings] = useState<PortalRecord[]>([]);
  const [movies, setMovies] = useState<PortalRecord[]>([]);
  const [experiences, setExperiences] = useState<PortalRecord[]>([]);

  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [seats, setSeats] = useState('2');
  const [pickup, setPickup] = useState('');
  const [drop, setDrop] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listCommuteRides(),
        ext.listMyCommuteOffers(),
        ext.listMyCommuteBookings(),
        ext.listActiveMobilityTrips(),
        ext.listMobilityHistory(),
        ext.listTrips(),
        ext.listMyTripBookings(),
        canViewMovies ? ext.listMovies() : Promise.resolve([]),
        ext.listExperiences(),
      ]);
      if (res[0].status === 'fulfilled') setRides(res[0].value);
      if (res[1].status === 'fulfilled') setMyOffers(res[1].value);
      if (res[2].status === 'fulfilled') setMyRideBookings(res[2].value);
      if (res[3].status === 'fulfilled') setActiveMobility(res[3].value);
      if (res[4].status === 'fulfilled') setMobilityHistory(res[4].value);
      if (res[5].status === 'fulfilled') setTrips(res[5].value);
      if (res[6].status === 'fulfilled') setTripBookings(res[6].value);
      if (res[7].status === 'fulfilled') setMovies(res[7].value);
      if (res[8].status === 'fulfilled') setExperiences(res[8].value);
    } finally {
      setLoading(false);
    }
  }, [canViewMovies]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleOfferRide(e: FormEvent) {
    e.preventDefault();
    if (!origin.trim() || !destination.trim()) return;
    await runAction('Carpool ride published.', async () => {
      await ext.offerCommuteRide({ origin: origin.trim(), destination: destination.trim(), availableSeats: Number(seats) || 2 });
      setOrigin(''); setDestination('');
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Travel, Commute, Movies & Experiences"
        description="Share neighbor carpools, book mobility transfers, join group trips, and reserve movie tickets or local experiences."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['commute', 'Carpool & Commute'],
            ['mobility', 'Mobility Rides'],
            ['trips', 'Community Trips'],
            ['movies-experiences', 'Movies & Experiences'],
          ] as Array<[TravelTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading travel & experiences" /></div> : null}

      {!loading && tab === 'commute' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Offer Carpool Ride</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-3 md:grid-cols-4" onSubmit={handleOfferRide}>
                <Input placeholder="From (Gate / Tower)" value={origin} onChange={(e) => setOrigin(e.target.value)} required />
                <Input placeholder="To (Tech Park / Metro)" value={destination} onChange={(e) => setDestination(e.target.value)} required />
                <Input type="number" placeholder="Seats" value={seats} onChange={(e) => setSeats(e.target.value)} />
                <Button type="submit" disabled={busy}>Offer Ride</Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {rides.length === 0 ? <EmptyState title="No open carpools" description="Available neighbor commute offers appear here." /> : rides.map((r, idx) => (
              <Card key={String(r.id ?? idx)}><CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold">{textOf(r, 'origin')} to {textOf(r, 'destination')}</p>
                  <p className="text-xs text-slate-500">Seats: {textOf(r, 'availableSeats', 'seats')} · Driver: {textOf(r, 'driverName')}</p>
                </div>
                <Button size="sm" disabled={busy} onClick={() => void runAction('Carpool seat booked.', () => ext.bookCommuteRide(String(r.id ?? idx), { seats: 1 }))}>Book Seat</Button>
              </CardContent></Card>
            ))}
          </div>

          <p className="text-xs text-slate-500">My carpool offers: {myOffers.length} · My carpool bookings: {myRideBookings.length}</p>
        </div>
      )}

      {!loading && tab === 'mobility' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Request Shuttle / Auto / Cab</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Input placeholder="Pickup point" value={pickup} onChange={(e) => setPickup(e.target.value)} />
              <Input placeholder="Drop destination" value={drop} onChange={(e) => setDrop(e.target.value)} />
              <Button disabled={busy || !pickup.trim() || !drop.trim()} onClick={() => void runAction('Mobility trip requested.', async () => {
                await ext.bookMobilityTrip({ pickupLocation: pickup.trim(), dropLocation: drop.trim(), rideType: 'SHUTTLE' });
                setPickup(''); setDrop('');
              })}>Request Ride</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Active & Past Trips</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {activeMobility.concat(mobilityHistory).slice(0, 6).map((t, idx) => (
                <div key={String(t.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(t, 'pickupLocation', 'origin')} → {textOf(t, 'dropLocation', 'destination')}</span>
                  <Badge>{textOf(t, 'status')}</Badge>
                </div>
              ))}
              {activeMobility.length === 0 && mobilityHistory.length === 0 && <EmptyState title="No mobility rides" description="Your shuttle and cab rides appear here." />}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'trips' && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {trips.length === 0 ? <EmptyState title="No scheduled trips" description="Curated community weekend getaways appear here." /> : trips.map((t, idx) => (
              <Card key={String(t.id ?? idx)}><CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold">{textOf(t, 'title', 'destination')}</p>
                  <p className="text-xs text-slate-500">INR {textOf(t, 'price', 'fare')} · {textOf(t, 'departureDate', 'startDate')}</p>
                </div>
                <Button size="sm" disabled={busy} onClick={() => void runAction('Trip seat booked.', () => ext.bookTrip(String(t.id ?? idx), { passengers: 1 }))}>Book Trip</Button>
              </CardContent></Card>
            ))}
          </div>
          {tripBookings.length > 0 && <p className="text-xs text-slate-600">Confirmed trip bookings: {tripBookings.length}</p>}
        </div>
      )}

      {!loading && tab === 'movies-experiences' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Resident Movie Tickets</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {movies.length === 0 ? <EmptyState title="No movies listed" description="Nearby partner screenings appear here." /> : movies.map((m, idx) => (
                <div key={String(m.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-semibold">{textOf(m, 'title', 'movieTitle')}</p><p className="text-xs text-slate-500">{textOf(m, 'theatre', 'language')}</p></div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('Movie booking requested.', () => ext.bookMovie({ movieId: m.id, seats: 2 }))}>Book 2 Seats</Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Curated Experiences</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {experiences.length === 0 ? <EmptyState title="No experiences listed" description="City workshops and weekend experiences appear here." /> : experiences.map((ex, idx) => (
                <div key={String(ex.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-semibold">{textOf(ex, 'title', 'name')}</p><p className="text-xs text-slate-500">INR {textOf(ex, 'price')} · {textOf(ex, 'location')}</p></div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('Experience booked.', () => ext.bookExperience({ experienceId: ex.id, guests: 1 }))}>Reserve</Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
