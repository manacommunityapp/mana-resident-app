import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createEcosystemApi, type KittyCirclePrivacy } from '@manacommunityapp/api-sdk';
import type { KittyCircleSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'Please try again.');

export default function ResidentCirclesPage() {
  const [myCircles, setMyCircles] = useState<KittyCircleSummary[]>([]);
  const [discover, setDiscover] = useState<KittyCircleSummary[]>([]);
  const [name, setName] = useState('');
  const [privacy, setPrivacy] = useState<KittyCirclePrivacy>('PRIVATE');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mine, pub] = await Promise.all([
        eco.getMyKittyCircles(),
        eco.discoverKittyCircles(),
      ]);
      setMyCircles(mine);
      setDiscover(pub.filter((circle) => !mine.some((own) => own.id === circle.id)));
    } catch (cause) {
      setError(`Could not load circles. ${errorText(cause)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createCircle(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 3) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await eco.createKittyCircle({ name: name.trim(), privacyType: privacy });
      setName('');
      setNotice('Kitty circle created.');
      await load();
    } catch (cause) {
      setError(`Could not create the circle. ${errorText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kitty Party & Social Circles"
        description="Start a circle with your neighbours, or find one in your community."
        actions={<Button size="sm" variant="outline" onClick={() => { setError(''); void load(); }} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Start a new circle</h2>
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={createCircle}>
          <Input required minLength={3} maxLength={150} placeholder="Circle name" value={name} onChange={(e) => setName(e.target.value)} />
          <select aria-label="Who can join" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={privacy} onChange={(e) => setPrivacy(e.target.value as KittyCirclePrivacy)}>
            <option value="PRIVATE">Private</option>
            <option value="INVITE_ONLY">Invite only</option>
            <option value="COMMUNITY_PUBLIC">Open to the community</option>
          </select>
          <Button type="submit" size="sm" disabled={busy}>Create circle</Button>
        </form>
      </CardContent></Card>

      {loading ? <Spinner label="Loading social circles" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {[...myCircles, ...discover].length === 0 ? <EmptyState title="No circles yet" description="Create a circle above to invite neighbours." /> : [...myCircles, ...discover].map((c) => (
            <Card key={c.id}><CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between"><h3 className="font-semibold">{c.name}</h3><Badge>{c.status || 'ACTIVE'}</Badge></div>
              <p className="text-sm text-slate-600">{c.memberCount ?? 1} member{(c.memberCount ?? 1) === 1 ? '' : 's'}</p>
            </CardContent></Card>
          ))}
        </div>
      )}
    </div>
  );
}
