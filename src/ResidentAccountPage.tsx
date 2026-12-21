import { useEffect, useState } from 'react';
import { Badge, Button, Card, CardContent, EmptyState, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import type { CommunityRoleContext, StoredUser } from '@manacommunityapp/api-sdk';
import { createAuthApi } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

const auth = createAuthApi(api);

export default function ResidentAccountPage({ user }: { user: StoredUser }) {
  const [communities, setCommunities] = useState<CommunityRoleContext[]>([]);
  const [loading, setLoading] = useState(true);
  const [switchingId, setSwitchingId] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    auth.myCommunities()
      .then((result) => { if (active) setCommunities(result.communities); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load your workspaces.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function switchCommunity(communityId: number) {
    setSwitchingId(communityId);
    setError('');
    try {
      await auth.switchCommunity(communityId);
      window.location.assign('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not switch community.');
      setSwitchingId(null);
    }
  }

  const roles = user.roles?.length ? user.roles : user.role ? user.role.split(',').map((role) => role.trim()).filter(Boolean) : [];
  const residence = [user.flatNo || user.flatNumber, user.block, user.tower].filter(Boolean).join(' · ');

  return <div className="space-y-5">
    <PageHeader title="My Mana" description="Your Mana account and the community workspaces linked to it." />
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
    <Card><CardContent className="space-y-4 p-5">
      <h2 className="font-semibold">Account details</h2>
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div><dt className="text-xs text-slate-500">Name</dt><dd className="mt-1 text-sm font-medium">{user.fullName || user.name || '—'}</dd></div>
        <div><dt className="text-xs text-slate-500">Email</dt><dd className="mt-1 text-sm">{user.email || '—'}</dd></div>
        <div><dt className="text-xs text-slate-500">Phone</dt><dd className="mt-1 text-sm">{user.phone || '—'}</dd></div>
        <div><dt className="text-xs text-slate-500">Residence</dt><dd className="mt-1 text-sm">{residence || '—'}</dd></div>
        <div><dt className="text-xs text-slate-500">Account status</dt><dd className="mt-1 text-sm">{user.status || 'Active session'}</dd></div>
        <div><dt className="text-xs text-slate-500">Roles</dt><dd className="mt-1 flex flex-wrap gap-1">{roles.length ? roles.map((role) => <Badge key={role} variant="default">{role}</Badge>) : <span className="text-sm">—</span>}</dd></div>
      </dl>
      <p className="text-xs text-slate-500">Account profile changes are managed by your community until profile editing is available in this portal.</p>
    </CardContent></Card>
    <Card><CardContent className="space-y-4 p-5">
      <div><h2 className="font-semibold">Community workspaces</h2><p className="mt-1 text-sm text-slate-500">Switch only among communities linked to your Mana account.</p></div>
      {loading ? <div className="grid min-h-24 place-items-center"><Spinner label="Loading your communities" /></div> : communities.length === 0 ? <EmptyState title="No community workspaces" description="No community memberships are linked to this account." /> : <div className="divide-y rounded-lg border">{communities.map((community) => {
        const active = community.communityId === user.communityId;
        return <div key={community.communityId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="font-medium">{community.communityName || `Community #${community.communityId}`}</p><p className="mt-1 text-xs text-slate-500">{community.roles.length ? community.roles.join(', ') : 'Member'}</p></div>
          {active ? <Badge variant="success">Current workspace</Badge> : <Button size="sm" variant="outline" disabled={switchingId !== null} onClick={() => void switchCommunity(community.communityId)}>{switchingId === community.communityId ? 'Switching…' : 'Switch workspace'}</Button>}
        </div>;
      })}</div>}
    </CardContent></Card>
  </div>;
}
