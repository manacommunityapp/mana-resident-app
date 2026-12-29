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
      <div className="min-h-screen bg-[var(--background)]">
        <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
            <a href="/explore" className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)] font-heading text-base font-bold text-white">M</span>
              <span className="font-heading text-lg font-bold text-[var(--foreground)]">Mana <span className="font-sans text-xs font-medium text-[var(--muted-foreground)]">Explore</span></span>
            </a>
            <a href="/" className="inline-flex h-10 items-center rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--mana-accent-hover)]">
              Sign in
            </a>
          </div>
        </header>
        <main className="mx-auto max-w-3xl space-y-5 p-4 py-6 sm:p-6">
          <a href="/explore" className="inline-flex items-center text-sm font-semibold text-[var(--primary)] hover:underline">
            ← Back to Mana Explore
          </a>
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
                <Badge variant="primary">{detail.module.replace('_', ' ')}</Badge>
              </div>
              {detail.description ? <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">{detail.description}</p> : null}
              {detail.tags?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {detail.tags.map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}
                </div>
              ) : null}
              <div className="border-t border-[var(--border)] pt-4">
                <a href="/" className="inline-flex h-10 items-center rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--mana-accent-hover)]">
                  Sign in to participate
                </a>
              </div>
            </CardContent></Card>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <a href="/explore" className="inline-flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)] font-heading text-base font-bold text-white">M</span>
            <div className="flex flex-col leading-none">
              <span className="font-heading text-base font-bold text-[var(--foreground)]">Mana</span>
              <span className="text-xs text-[var(--muted-foreground)]">Public Explore</span>
            </div>
          </a>
          <a href="/" className="inline-flex h-10 items-center rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--mana-accent-hover)]">
            Sign in
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 p-4 py-6 sm:p-6">
        <Card><CardContent className="space-y-4 p-6">
          <Badge variant="primary">Signed-out preview</Badge>
          <PageHeader
            title={city ? `Mana Explore — ${city}` : 'Explore Mana communities & public events'}
            description="Discover public events, sports, groceries, marketplace listings, and local services — no residential society required."
          />

          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <Button
                key={c.key || 'ALL'}
                type="button"
                size="sm"
                variant={type === c.key ? 'primary' : 'outline'}
                onClick={() => setType(c.key)}
              >
                {c.label}
              </Button>
            ))}
          </div>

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
              aria-label="Listing category"
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--input-background)] px-3 py-2 text-sm text-[var(--foreground)]"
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
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--input-background)] px-2.5 py-1.5 text-xs text-[var(--foreground)]"
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
            >
              <option value="5">Within 5 km</option>
              <option value="15">Within 15 km</option>
              <option value="30">Within 30 km</option>
              <option value="50">Within 50 km</option>
            </select>
            <Button type="button" size="sm" variant="outline" disabled={loading} onClick={handleUseMyLocation}>
              Use my location
            </Button>
            {nearbyActive ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setNearbyActive(false);
                  setGeoStatus('');
                  void fetchList();
                }}
              >
                Clear location
              </Button>
            ) : null}
            {geoStatus ? <span className="text-xs font-medium text-[var(--mana-success)]">{geoStatus}</span> : null}
          </div>
        </CardContent></Card>

        {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}

        {loading ? (
          <div className="grid min-h-32 place-items-center"><Spinner label="Loading public listings" /></div>
        ) : listings.length === 0 ? (
          <Card><CardContent className="p-6">
            <EmptyState
              title="No matching public listings"
              description="Only publicly published records appear here. Private community content always stays behind sign-in."
            />
          </CardContent></Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {listings.map((item) => (
              <a
                key={item.id}
                href={`/explore/listing/${item.id}`}
                className="card-hover-lift block rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm transition hover:border-[var(--primary)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-heading text-base font-semibold text-[var(--foreground)]">{item.title}</h2>
                  <Badge variant="primary">{item.module.replace('_', ' ')}</Badge>
                </div>
                {item.subtitle ? <p className="mt-1 text-xs font-medium text-[var(--muted-foreground)]">{item.subtitle}</p> : null}
                {item.description ? <p className="mt-2 line-clamp-2 text-sm text-[var(--muted-foreground)]">{item.description}</p> : null}
              </a>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
