import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { createMarketplaceApi } from '@manacommunityapp/api-sdk';
import { Card, CardContent, EmptyState, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { summariseStores } from './store-directory';

const marketplace = createMarketplaceApi(api);

export default function StoresPage() {
  const [stores, setStores] = useState<ReturnType<typeof summariseStores> | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    marketplace.getListings({ page: 0, size: 50 })
      .then((page) => {
        if (!active) return;
        setStores(summariseStores(page.content));
        setTruncated(page.totalElements > page.content.length);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load stores.');
      });
    return () => { active = false; };
  }, []);

  return <div className="space-y-5">
    <PageHeader title="Stores" description={truncated ? 'Sellers from the latest 50 listings in your community.' : 'Sellers with listings in your community.'} />
    {error ? <p role="alert" className="text-red-700">{error}</p>
      : stores === null ? <div className="grid min-h-64 place-items-center"><Spinner label="Loading stores" /></div>
      : stores.length === 0 ? <Card><CardContent className="p-6"><EmptyState title="No stores yet" description="Sellers appear here when they post listings." /></CardContent></Card>
      : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stores.map((store) => <Card key={store.id}><CardContent className="space-y-3 p-5">
          <h2 className="font-semibold">{store.name}{store.verified ? ' · Verified' : ''}</h2>
          {store.location ? <p className="text-sm text-slate-500">{store.location}</p> : null}
          <p className="text-sm">{store.categories.slice(0, 3).join(' · ')}</p>
          <Link className="font-medium text-emerald-700 hover:underline" to={'/marketplace/store/' + store.id}>View store</Link>
        </CardContent></Card>)}
      </div>}
  </div>;
}
