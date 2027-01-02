import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from '../../lib/loadProblems';
import { LoadProblemsBanner } from '../../components/LoadProblemsBanner';

const ext = createPortalModulesApi(api);
type TravelTab = 'commute' | 'mobility' | 'trips' | 'movies-experiences';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

function addressOf(point: unknown): string {
  return point && typeof point === 'object' ? textOf(point as PortalRecord, 'address') : '-';
}

function ZoneSelect({ label, zones, value, onChange }: { label: string; zones: PortalRecord[]; value: string; onChange: (value: string) => void }) {
  return (
    <select aria-label={label} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{label}</option>
      {zones.map((zone) => <option key={String(zone.id)} value={String(zone.id)}>{textOf(zone, 'name')}</option>)}
    </select>
  );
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
  const [departureTime, setDepartureTime] = useState('');
  const [seatPrice, setSeatPrice] = useState('');
  const [pickup, setPickup] = useState('');
  const [drop, setDrop] = useState('');
  const [zones, setZones] = useState<PortalRecord[]>([]);
  const [rideType, setRideType] = useState('AUTO');
  const [pickupZone, setPickupZone] = useState('');
  const [dropZone, setDropZone] = useState('');
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);
  const fromZone = zones.find((z) => String(z.id) === pickupZone);
  const toZone = zones.find((z) => String(z.id) === dropZone);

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
        api.get<PortalRecord[]>('/mobility/service-zones'),
      ]);
      setProblems(
        findLoadProblems(
          ['carpool rides', 'my ride offers', 'my ride bookings', 'active mobility trips', 'mobility history', 'community trips', 'trip bookings', ...(canViewMovies ? ['movies'] : []), 'experiences', 'service zones'],
          [res[0], res[1], res[2], res[3], res[4], res[5], res[6], ...(canViewMovies ? [res[7]] : []), res[8], res[9]],
        ),
      );
      if (res[0].status === 'fulfilled') setRides(res[0].value);
      if (res[1].status === 'fulfilled') setMyOffers(res[1].value);
      if (res[2].status === 'fulfilled') setMyRideBookings(res[2].value);
      if (res[3].status === 'fulfilled') setActiveMobility(res[3].value);
      if (res[4].status === 'fulfilled') setMobilityHistory(res[4].value);
      if (res[5].status === 'fulfilled') setTrips(res[5].value);
      if (res[6].status === 'fulfilled') setTripBookings(res[6].value);
      if (res[7].status === 'fulfilled') setMovies(res[7].value);
      if (res[8].status === 'fulfilled') setExperiences(res[8].value);
      if (res[9].status === 'fulfilled') {
        setZones((Array.isArray(res[9].value) ? res[9].value : []).filter((z) => z.centerLat != null && z.centerLng != null));
      }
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
    if (!origin.trim() || !destination.trim() || !departureTime) return;
    const price = Math.max(0, Number(seatPrice) || 0);
    await runAction('Carpool ride published.', async () => {
      await ext.offerCommuteRide({
        fromLocation: origin.trim(),
        toLocation: destination.trim(),
        departureTime,
        rideType: 'OFFER',
        totalSeats: Math.max(1, Number(seats) || 1),
        pricePerSeat: price,
        free: price === 0,
      });
      setOrigin(''); setDestination(''); setDepartureTime('');
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Travel, Commute, Movies & Experiences"
        description="Share neighbor carpools, book mobility transfers, join group trips, and reserve movie tickets or local experiences."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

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
              <form className="grid gap-3 md:grid-cols-3" onSubmit={handleOfferRide}>
                <Input placeholder="From (Gate / Tower)" value={origin} onChange={(e) => setOrigin(e.target.value)} required />
                <Input placeholder="To (Tech Park / Metro)" value={destination} onChange={(e) => setDestination(e.target.value)} required />
                <Input type="datetime-local" aria-label="Departure date and time" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} required />
                <Input type="number" min={1} aria-label="Seats" placeholder="Seats" value={seats} onChange={(e) => setSeats(e.target.value)} />
                <Input type="number" min={0} aria-label="Price per seat in INR" placeholder="Price per seat (empty = free)" value={seatPrice} onChange={(e) => setSeatPrice(e.target.value)} />
                <Button type="submit" disabled={busy}>Offer Ride</Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {rides.length === 0 ? <EmptyState title="No open carpools" description="Available neighbor commute offers appear here." /> : rides.map((r, idx) => (
              <Card key={String(r.id ?? idx)}><CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold">{textOf(r, 'fromLocation', 'origin')} to {textOf(r, 'toLocation', 'destination')}</p>
                  <p className="text-xs text-slate-500">{r.departureTime ? `${new Date(String(r.departureTime)).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · ` : ''}Seats: {textOf(r, 'availableSeats', 'seats')} · Driver: {textOf(r, 'driverName')}</p>
                </div>
                <Button size="sm" disabled={busy || r.id == null} onClick={() => r.id != null && void runAction('Carpool seat booked.', () => ext.bookCommuteRide(String(r.id), { seatsBooked: 1 }))}>Book Seat</Button>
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
              {zones.length === 0 ? <EmptyState title="Rides are not set up here yet" description="Your society office adds the areas where rides run." /> : (
                <>
                  <select aria-label="Ride type" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={rideType} onChange={(e) => setRideType(e.target.value)}>
                    <option value="AUTO">Auto</option>
                    <option value="CAB">Cab</option>
                    <option value="BIKE">Bike</option>
                    <option value="GROUP_RIDE">Shared ride</option>
                  </select>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <ZoneSelect label="Pickup area" zones={zones} value={pickupZone} onChange={setPickupZone} />
                    <Input placeholder="Pickup point" value={pickup} onChange={(e) => setPickup(e.target.value)} />
                    <ZoneSelect label="Drop area" zones={zones} value={dropZone} onChange={setDropZone} />
                    <Input placeholder="Drop destination" value={drop} onChange={(e) => setDrop(e.target.value)} />
                  </div>
                  <Button disabled={busy || !fromZone || !toZone || !pickup.trim() || !drop.trim()} onClick={() => fromZone && toZone && void runAction('Mobility trip requested.', async () => {
                    await ext.bookMobilityTrip({
                      serviceType: rideType,
                      pickupAddress: pickup.trim(),
                      pickupLat: Number(fromZone.centerLat),
                      pickupLng: Number(fromZone.centerLng),
                      destAddress: drop.trim(),
                      destLat: Number(toZone.centerLat),
                      destLng: Number(toZone.centerLng),
                      idempotencyKey: crypto.randomUUID(),
                    });
                    setPickup(''); setDrop('');
                  })}>Request Ride</Button>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Active & Past Trips</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {activeMobility.concat(mobilityHistory).slice(0, 6).map((t, idx) => (
                <div key={String(t.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{addressOf(t.pickup)} → {addressOf(t.destination)}</span>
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
                <Button size="sm" disabled={busy || t.id == null} onClick={() => t.id != null && void runAction('Trip seat booked.', () => ext.bookTrip(String(t.id), { passengers: [{ type: 'SELF' }] }))}>Book Trip</Button>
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
                  <div><p className="font-semibold">{textOf(ex, 'title', 'name')}</p><p className="text-xs text-slate-500">{ex.isFree ? 'Free' : `INR ${textOf(ex, 'priceIndividual')}`} · {textOf(ex, 'venue')}</p></div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('Experience booked.', () => ext.bookExperience({ experienceId: ex.id, attendeeCount: 1, ticketType: 'INDIVIDUAL' }))}>Reserve</Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
