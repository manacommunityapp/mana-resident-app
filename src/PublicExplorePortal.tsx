import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { applySeo, buildListingJsonLd } from './lib/seo';

interface PublicListing {
  id: string;
  communityId: number | null;
  module: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  tags?: string[];
}

interface ExploreResponse {
  results: PublicListing[];
  total: number;
}

const CATEGORIES = [
  { key: '', label: 'All' },
  { key: 'EVENT', label: 'Events' },
  { key: 'SPORTS', label: 'Sports' },
  { key: 'FRESH_PRODUCT', label: 'Mana Fresh' },
  { key: 'MARKETPLACE', label: 'Marketplace' },
  { key: 'SERVICE', label: 'Services' },
];

const AUTH_SPORTS_PATHS = new Set([
  '/sports',
  '/sports/tournaments',
  '/sports/sessions',
  '/sports/schedule',
  '/sports/trainers',
  '/sports/fan-picks',
  '/sports/challenges',
  '/sports/rankings',
  '/sports/my-sports',
  '/sports/live',
]);

export function isPublicExplorePath(pathname: string): boolean {
  if (AUTH_SPORTS_PATHS.has(pathname.replace(/\/+$/, ''))) return false;
  return (
    pathname === '/explore' ||
    pathname.startsWith('/explore/') ||
    pathname.startsWith('/sports/') ||
    pathname.startsWith('/circles/') ||
    pathname.startsWith('/schools/') ||
    pathname.startsWith('/fresh/') ||
    pathname.startsWith('/services/')
  );
}

function parseRoute(pathname: string): { listingId?: string; city?: string; type?: string } {
  const listingMatch = pathname.match(/^\/explore\/listing\/(\d+)\/?$/);
  if (listingMatch) return { listingId: listingMatch[1] };

  const exploreCity = pathname.match(/^\/explore\/([^/]+)\/?$/);
  if (exploreCity) return { city: decodeURIComponent(exploreCity[1]) };

  const sectionCity = pathname.match(/^\/(sports|circles|schools|fresh|services)\/([^/]+)\/?$/);
  if (sectionCity) {
    const map: Record<string, string> = {
      sports: 'SPORTS',
      fresh: 'FRESH_PRODUCT',
      services: 'SERVICE',
      circles: '',
      schools: '',
    };
    return { type: map[sectionCity[1]] ?? '', city: decodeURIComponent(sectionCity[2]) };
  }
  return {};
}

export default function PublicExplorePortal() {
  const parsed = parseRoute(window.location.pathname);

  const [query, setQuery] = useState('');
  const [city, setCity] = useState(parsed.city ?? '');
  const [area, setArea] = useState('');
  const [type, setType] = useState(parsed.type ?? '');
  const [radiusKm, setRadiusKm] = useState('15');
  const [nearbyActive, setNearbyActive] = useState(false);
  const [geoStatus, setGeoStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [listings, setListings] = useState<PublicListing[]>([]);
  const [detail, setDetail] = useState<PublicListing | null>(null);
  const [notFound, setNotFound] = useState(false);

  const fetchList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (city.trim()) params.set('city', city.trim());
      if (area.trim()) params.set('area', area.trim());
      if (type) params.set('type', type);
      const qs = params.toString();
      const res = await api.get<ExploreResponse>(`/public/v1/explore${qs ? `?${qs}` : ''}`);
      setListings(res?.results ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load public discovery listings.');
    } finally {
      setLoading(false);
    }
  }, [query, city, area, type]);

  const fetchNearby = useCallback(async (lat: number, lng: number, radius: string) => {
    setLoading(true);
    setError('');
    setNearbyActive(true);
    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lng: String(lng),
        radiusKm: radius || '15',
      });
      if (type) params.set('type', type);
      const res = await api.get<ExploreResponse>(`/public/v1/explore/nearby?${params.toString()}`);
      setListings(res?.results ?? []);
      setGeoStatus(`Showing public listings within ${radius || '15'} km of your location.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load nearby public listings.');
    } finally {
      setLoading(false);
    }
  }, [type]);

  function handleUseMyLocation() {
    setError('');
    setGeoStatus('');
    if (!navigator.geolocation) {
      setError('Location services are not available in this browser. Filter by city or area instead.');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void fetchNearby(pos.coords.latitude, pos.coords.longitude, radiusKm);
      },
      () => {
        setLoading(false);
        setError('Could not access your location. Allow location permission or search by city/area.');
      },
      { timeout: 10000 },
    );
  }

  useEffect(() => {
    if (parsed.listingId) {
      setLoading(true);
      setError('');
      setNotFound(false);
      api.get<PublicListing>(`/public/v1/explore/listings/${parsed.listingId}`)
        .then((res) => setDetail(res))
        .catch(() => setNotFound(true))
        .finally(() => setLoading(false));
      return;
    }
    void fetchList();
  }, [parsed.listingId, fetchList]);

  useEffect(() => {
    if (detail) {
      return applySeo({
        title: `${detail.title} | Mana Explore`,
        description: detail.description || detail.subtitle || `Discover ${detail.title} on Mana.`,
        canonicalPath: `/explore/listing/${detail.id}`,
        jsonLd: buildListingJsonLd(detail),
      });
    }
    const cityLabel = city ? ` in ${city}` : '';
    return applySeo({
      title: `Mana Explore${cityLabel} — Activities, Sports, Schools & Local Services`,
      description: `Browse publicly listed activities, events, sports, groceries, and services${cityLabel} on Mana — no residential society required.`,
      canonicalPath: city ? `/explore/${encodeURIComponent(city.toLowerCase())}` : '/explore',
    });
  }, [detail, city]);

  if (parsed.listingId) {
    return (
      <main className="mx-auto min-h-screen max-w-3xl space-y-5 p-6">
        <div className="flex items-center justify-between">
          <a href="/explore" className="text-sm font-medium text-emerald-700 hover:underline">← Back to Mana Explore</a>
          <a href="/" className="text-sm font-medium text-slate-700 hover:underline">Sign in</a>
        </div>
        {loading ? (
          <div className="grid min-h-40 place-items-center"><Spinner label="Loading listing" /></div>
        ) : notFound || !detail ? (
          <Card><CardContent className="p-6">
            <EmptyState title="Listing not found" description="This listing does not exist or is not publicly visible." />
          </CardContent></Card>
        ) : (
          <Card><CardContent className="space-y-4 p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <PageHeader title={detail.title} description={detail.subtitle || undefined} />
              <Badge variant="default">{detail.module.replace('_', ' ')}</Badge>
            </div>
            {detail.description ? <p className="text-sm leading-relaxed text-slate-700">{detail.description}</p> : null}
            {detail.tags?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {detail.tags.map((tag) => <Badge key={tag} variant="default">{tag}</Badge>)}
              </div>
            ) : null}
            <div className="pt-2">
              <a href="/" className="inline-flex items-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800">
                Sign in to participate
              </a>
            </div>
          </CardContent></Card>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl space-y-6 p-6">
      <Card><CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={city ? `Mana Explore — ${city}` : 'Mana Explore'}
          description="Discover public events, sports, groceries, marketplace listings, and local services — no residential society required."
        />
        <a href="/" className="inline-flex shrink-0 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
          Sign in
        </a>
      </CardContent></Card>

      <Card><CardContent className="space-y-4 p-5">
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setNearbyActive(false);
            setGeoStatus('');
            void fetchList();
          }}
        >
          <Input placeholder="Search cricket, fresh, event..." value={query} onChange={(e) => setQuery(e.target.value)} />
          <Input placeholder="City (e.g. Hyderabad)" value={city} onChange={(e) => setCity(e.target.value)} />
          <Input placeholder="Area (e.g. Miyapur)" value={area} onChange={(e) => setArea(e.target.value)} />
          <select
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {CATEGORIES.map((c) => <option key={c.key || 'ALL'} value={c.key}>{c.label}</option>)}
          </select>
          <Button type="submit" disabled={loading}>{loading ? 'Searching…' : 'Search'}</Button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select
            aria-label="Nearby radius"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            value={radiusKm}
            onChange={(e) => setRadiusKm(e.target.value)}
          >
            <option value="5">Within 5 km</option>
            <option value="15">Within 15 km</option>
            <option value="30">Within 30 km</option>
            <option value="50">Within 50 km</option>
          </select>
          <Button type="button" size="sm" variant="secondary" disabled={loading} onClick={handleUseMyLocation}>
            Use my location
          </Button>
          {nearbyActive ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setNearbyActive(false);
                setGeoStatus('');
                void fetchList();
              }}
            >
              Clear location
            </Button>
          ) : null}
          {geoStatus ? <span className="text-xs text-emerald-700">{geoStatus}</span> : null}
        </div>

        {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}

        {loading ? (
          <div className="grid min-h-32 place-items-center"><Spinner label="Loading public listings" /></div>
        ) : listings.length === 0 ? (
          <EmptyState
            title="No matching public listings"
            description="Only publicly published records appear here. Private community content always stays behind sign-in."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {listings.map((item) => (
              <a
                key={item.id}
                href={`/explore/listing/${item.id}`}
                className="block rounded-lg border border-slate-200 p-4 transition hover:border-emerald-400"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">{item.title}</h2>
                  <Badge variant="default">{item.module.replace('_', ' ')}</Badge>
                </div>
                {item.subtitle ? <p className="mt-1 text-xs text-slate-500">{item.subtitle}</p> : null}
                {item.description ? <p className="mt-2 line-clamp-2 text-sm text-slate-600">{item.description}</p> : null}
              </a>
            ))}
          </div>
        )}
      </CardContent></Card>
    </main>
  );
}
