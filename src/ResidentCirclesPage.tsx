import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type { KittyCircleSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);

export default function ResidentCirclesPage() {
  const [myCircles, setMyCircles] = useState<KittyCircleSummary[]>([]);
  const [discover, setDiscover] = useState<KittyCircleSummary[]>([]);
  const [name, setName] = useState('');
  const [contribution, setContribution] = useState('2000');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mine, pub] = await Promise.all([
        eco.getMyKittyCircles().catch(() => []),
        eco.discoverKittyCircles().catch(() => []),
      ]);
      setMyCircles(Array.isArray(mine) ? mine : []);
      setDiscover(Array.isArray(pub) ? pub : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createCircle(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await eco.createKittyCircle({ name: name.trim(), monthlyContribution: Number(contribution) || 1000 });
      setName('');
      setNotice('Kitty circle created.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kitty Party & Social Circles"
        description="Run community savings circles, housie rounds, and shared group expenses."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Start a new circle</h2>
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={createCircle}>
          <Input required placeholder="Circle name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input type="number" min="100" placeholder="Monthly contribution ₹" value={contribution} onChange={(e) => setContribution(e.target.value)} />
          <Button type="submit" size="sm" disabled={busy}>Create circle</Button>
        </form>
      </CardContent></Card>

      {loading ? <Spinner label="Loading social circles" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {[...myCircles, ...discover].length === 0 ? <EmptyState title="No circles yet" description="Create a circle above to invite neighbours." /> : [...myCircles, ...discover].map((c) => (
            <Card key={c.id}><CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between"><h3 className="font-semibold">{c.name}</h3><Badge>{c.status || 'ACTIVE'}</Badge></div>
              <p className="text-sm text-slate-600">Pool: ₹{c.monthlyContribution ?? 0} / mo · {c.memberCount ?? 1} members</p>
            </CardContent></Card>
          ))}
        </div>
      )}
    </div>
  );
}
