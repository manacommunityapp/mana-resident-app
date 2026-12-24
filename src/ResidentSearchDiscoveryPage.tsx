import { useState, type FormEvent } from 'react';
import { createHubApi } from '@manacommunityapp/api-sdk';
import type { InterCommunityDirectoryItem, UnifiedSearchResultItem } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const hubApi = createHubApi(api);
type DiscoverMode = 'community' | 'public' | 'network';

export default function ResidentSearchDiscoveryPage() {
  const [mode, setMode] = useState<DiscoverMode>('community');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UnifiedSearchResultItem[]>([]);
  const [facets, setFacets] = useState<Record<string, number>>({});
  const [communities, setCommunities] = useState<InterCommunityDirectoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  async function runSearch(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setLoading(true);
    setError('');
    setSearched(true);
    try {
      if (mode === 'network') {
        setCommunities(await hubApi.getInterCommunityDirectory({ q: query.trim() || undefined }));
      } else if (query.trim()) {
        const res = mode === 'community'
          ? await hubApi.searchCommunity(query.trim())
          : await hubApi.discoverPublic(query.trim());
        setResults(res.results ?? []);
        setFacets(res.facets ?? {});
      } else {
        setResults([]);
        setFacets({});
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Search & Inter-Community Discovery"
        description="Search across community services, events, and marketplace, or discover connected communities."
      />

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={mode === 'community' ? 'primary' : 'outline'} onClick={() => setMode('community')}>My community search</Button>
        <Button size="sm" variant={mode === 'public' ? 'primary' : 'outline'} onClick={() => setMode('public')}>Cross-community public search</Button>
        <Button size="sm" variant={mode === 'network' ? 'primary' : 'outline'} onClick={() => setMode('network')}>Inter-community network directory</Button>
      </div>

      <form className="flex flex-wrap gap-2" onSubmit={runSearch}>
        <Input
          className="max-w-md"
          placeholder={mode === 'network' ? 'Filter communities by name or area...' : 'Search events, fresh items, people, services...'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button type="submit" disabled={loading}>{loading ? 'Searching…' : mode === 'network' ? 'Load directory' : 'Search'}</Button>
      </form>

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}

      {Object.keys(facets).length > 0 && mode !== 'network' ? (
        <div className="flex flex-wrap gap-2">
          {Object.entries(facets).map(([mod, cnt]) => (
            <Badge key={mod}>{mod}: {cnt}</Badge>
          ))}
        </div>
      ) : null}

      {loading ? <div className="grid min-h-32 place-items-center"><Spinner label="Searching" /></div> : mode === 'network' ? (
        searched && communities.length === 0 ? (
          <EmptyState title="No partner communities found" description="Try clearing your search filter." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {communities.map((comm) => (
              <Card key={comm.id}>
                <CardContent className="space-y-2 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-semibold">{comm.name}</h2>
                    <Badge>{comm.type}</Badge>
                  </div>
                  <p className="text-sm text-slate-600">{[comm.area, comm.city, comm.state].filter(Boolean).join(', ') || 'Location not specified'}</p>
                  <Badge variant={comm.connectionStatus === 'ACTIVE' ? 'success' : 'default'}>
                    Network link: {comm.connectionStatus}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : searched && results.length === 0 ? (
        <EmptyState title="No matching results" description="Try another keyword or switch to cross-community discovery." />
      ) : (
        <div className="space-y-3">
          {results.map((item) => (
            <Card key={`${item.module}-${item.id}`}>
              <CardContent className="space-y-1 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{item.title}</span>
                  <Badge>{item.module}</Badge>
                </div>
                {item.subtitle ? <p className="text-sm text-slate-600">{item.subtitle}</p> : null}
                {item.description ? <p className="text-xs text-slate-500">{item.description}</p> : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
