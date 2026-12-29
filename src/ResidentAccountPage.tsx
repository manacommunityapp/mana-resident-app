import { useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, EmptyState, Input, MyAccessView, NotificationBanner, PageHeader, ProfileSummary, Spinner } from '@manacommunityapp/ui-kit';
import type { CommunityRoleContext, StoredUser } from '@manacommunityapp/api-sdk';
import { createAuthApi, createMyAccessApi } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import StandaloneMyManaHub from './StandaloneMyManaHub';
import ResidentPreferencesCard from './ResidentPreferencesCard';

const auth = createAuthApi(api);
const myAccess = createMyAccessApi(api);
type ProfileSnapshot = Pick<StoredUser, 'fullName' | 'email' | 'phone' | 'gender' | 'flatNo' | 'block' | 'bio'>;

export default function ResidentAccountPage({ user }: { user: StoredUser }) {
  const [communities, setCommunities] = useState<CommunityRoleContext[]>([]);
  const [loading, setLoading] = useState(true);
  const [switchingId, setSwitchingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileNotice, setProfileNotice] = useState('');
  const [profile, setProfile] = useState({
    fullName: user.fullName || user.name || '',
    gender: user.gender || '',
    flatNo: user.flatNo || user.flatNumber || '',
    block: user.block || '',
    bio: user.bio || '',
  });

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

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSaving(true);
    setProfileError('');
    setProfileNotice('');
    try {
      const saved = await api.put<ProfileSnapshot>('/profile', {
        fullName: profile.fullName.trim(),
        gender: profile.gender.trim(),
        flatNo: profile.flatNo.trim(),
        block: profile.block.trim(),
        bio: profile.bio.trim(),
      });
      setProfile({
        fullName: saved.fullName || profile.fullName,
        gender: saved.gender || '',
        flatNo: saved.flatNo || '',
        block: saved.block || '',
        bio: saved.bio || '',
      });
      setProfileNotice('Your profile was saved.');
    } catch (cause) {
      setProfileError(cause instanceof Error ? cause.message : 'Could not save your profile.');
    } finally {
      setProfileSaving(false);
    }
  }

  const roles = user.roles?.length ? user.roles : user.role ? user.role.split(',').map((role) => role.trim()).filter(Boolean) : [];

  return <div className="space-y-6">
    <PageHeader title="My Mana" description="Manage your personal profile, community workspaces, notification preferences, and account access." />
    {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
    <Card><CardContent className="space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-semibold text-[var(--foreground)]">Account details</h2>
        <Badge variant="success">{user.status || 'Active session'}</Badge>
      </div>
      <ProfileSummary name={user.fullName || user.name || 'Mana account'} secondary={user.communityName} status={<Badge variant="primary">{roles[0] || 'Resident'}</Badge>} />
      <dl className="grid gap-4 rounded-xl border border-[var(--border)] bg-[var(--muted)]/50 p-4 sm:grid-cols-2 xl:grid-cols-3">
        <div><dt className="text-xs font-medium text-[var(--muted-foreground)]">Email</dt><dd className="mt-1 text-sm font-medium text-[var(--foreground)]">{user.email || '—'}</dd></div>
        <div><dt className="text-xs font-medium text-[var(--muted-foreground)]">Phone</dt><dd className="mt-1 font-mono text-sm font-medium text-[var(--foreground)] tabular-nums">{user.phone || '—'}</dd></div>
        <div><dt className="text-xs font-medium text-[var(--muted-foreground)]">Roles</dt><dd className="mt-1 flex flex-wrap gap-1">{roles.length ? roles.map((role) => <Badge key={role} variant="outline">{role}</Badge>) : <span className="text-sm">—</span>}</dd></div>
      </dl>
      <form className="grid gap-4 border-t border-[var(--border)] pt-5 sm:grid-cols-2" onSubmit={(event) => void saveProfile(event)}>
        <div className="sm:col-span-2">
          <h3 className="font-heading text-base font-semibold text-[var(--foreground)]">Edit profile</h3>
          <p className="text-xs text-[var(--muted-foreground)]">Updates your resident display details for your current profile.</p>
        </div>
        <label className="space-y-1.5 text-sm font-medium text-[var(--foreground)]">Name<Input required maxLength={150} value={profile.fullName} onChange={(event) => setProfile((current) => ({ ...current, fullName: event.target.value }))} /></label>
        <label className="space-y-1.5 text-sm font-medium text-[var(--foreground)]">Gender<Input maxLength={40} value={profile.gender} onChange={(event) => setProfile((current) => ({ ...current, gender: event.target.value }))} /></label>
        <label className="space-y-1.5 text-sm font-medium text-[var(--foreground)]">Flat or unit<Input maxLength={80} value={profile.flatNo} onChange={(event) => setProfile((current) => ({ ...current, flatNo: event.target.value }))} /></label>
        <label className="space-y-1.5 text-sm font-medium text-[var(--foreground)]">Block<Input maxLength={80} value={profile.block} onChange={(event) => setProfile((current) => ({ ...current, block: event.target.value }))} /></label>
        <label className="space-y-1.5 text-sm font-medium text-[var(--foreground)] sm:col-span-2">Bio<textarea maxLength={1000} rows={3} className="block w-full rounded-lg border border-[var(--border)] bg-[var(--input-background)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--ring)] focus:outline-none" value={profile.bio} onChange={(event) => setProfile((current) => ({ ...current, bio: event.target.value }))} /></label>
        {profileError ? <NotificationBanner variant="error" className="sm:col-span-2">{profileError}</NotificationBanner> : null}
        {profileNotice ? <NotificationBanner variant="success" className="sm:col-span-2">{profileNotice}</NotificationBanner> : null}
        <div className="sm:col-span-2"><Button type="submit" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save profile'}</Button></div>
      </form>
    </CardContent></Card>
    <Card><CardContent className="space-y-4 p-6">
      <div><h2 className="font-heading text-lg font-semibold text-[var(--foreground)]">Community workspaces</h2><p className="mt-1 text-sm text-[var(--muted-foreground)]">Switch only among communities linked to your Mana account.</p></div>
      {loading ? <div className="grid min-h-24 place-items-center"><Spinner label="Loading your communities" /></div> : communities.length === 0 ? <EmptyState title="No community workspaces" description="No community memberships are linked to this account." /> : <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">{communities.map((community) => {
        const active = community.communityId === user.communityId;
        return <div key={community.communityId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="font-semibold text-[var(--foreground)]">{community.communityName || `Community #${community.communityId}`}</p><p className="mt-1 text-xs text-[var(--muted-foreground)]">{community.roles.length ? community.roles.join(', ') : 'Member'}</p></div>
          {active ? <Badge variant="success">Current workspace</Badge> : <Button size="sm" variant="outline" disabled={switchingId !== null} onClick={() => void switchCommunity(community.communityId)}>{switchingId === community.communityId ? 'Switching…' : 'Switch workspace'}</Button>}
        </div>;
      })}</div>}
    </CardContent></Card>
    <ResidentPreferencesCard />
    <Card><CardContent className="space-y-4 p-6">
      <div><h2 className="font-heading text-lg font-semibold text-[var(--foreground)]">Ask for a role</h2><p className="mt-1 text-sm text-[var(--muted-foreground)]">Need more access in this community? Its administrator decides, and you get a notification.</p></div>
      <MyAccessView key={user.communityId} client={myAccess} />
    </CardContent></Card>
    <Card><CardContent className="space-y-4 p-6">
      <div><h2 className="font-heading text-lg font-semibold text-[var(--foreground)]">Mana Explore, External Invitations &amp; Activity</h2><p className="mt-1 text-sm text-[var(--muted-foreground)]">Discover public activities across cities, accept invitations from other communities, and track personal orders.</p></div>
      <StandaloneMyManaHub user={user} embedded />
    </CardContent></Card>
  </div>;
}
