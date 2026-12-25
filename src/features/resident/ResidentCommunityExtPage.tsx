import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';

const ext = createPortalModulesApi(api);
type ExtTab = 'forum' | 'polls-surveys' | 'home-services' | 'dining-grocery' | 'sports' | 'family-privacy';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function ResidentCommunityExtPage({ initialTab = 'forum' }: { initialTab?: ExtTab }) {
  const [tab, setTab] = useState<ExtTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [posts, setPosts] = useState<PortalRecord[]>([]);
  const [polls, setPolls] = useState<PortalRecord[]>([]);
  const [surveys, setSurveys] = useState<PortalRecord[]>([]);
  const [staffList, setStaffList] = useState<PortalRecord[]>([]);
  const [packages, setPackages] = useState<PortalRecord[]>([]);
  const [instaBookings, setInstaBookings] = useState<PortalRecord[]>([]);
  const [restaurants, setRestaurants] = useState<PortalRecord[]>([]);
  const [pantry, setPantry] = useState<PortalRecord[]>([]);
  const [tournaments, setTournaments] = useState<PortalRecord[]>([]);
  const [courtSubs, setCourtSubs] = useState<PortalRecord[]>([]);
  const [familyMembers, setFamilyMembers] = useState<PortalRecord[]>([]);
  const [privacy, setPrivacy] = useState<PortalRecord>({});
  const [dataRights, setDataRights] = useState<PortalRecord[]>([]);

  const [forumTitle, setForumTitle] = useState('');
  const [forumBody, setForumBody] = useState('');
  const [pantryItem, setPantryItem] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [familyRelation, setFamilyRelation] = useState('SPOUSE');

  useEffect(() => { setTab(initialTab); }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listForumPosts(),
        ext.listPolls(),
        ext.listSurveys(),
        ext.listHomeServiceStaff(),
        ext.listHomeServicePackages(),
        ext.listMyInstaHelpBookings(),
        ext.listRestaurants(),
        ext.listPantryItems(),
        ext.listOpenTournaments(),
        ext.listMyCourtSubscriptions(),
        ext.listFamilyMembers(),
        ext.getPrivacySettings(),
        ext.listMyDataRightsRequests(),
      ]);
      if (res[0].status === 'fulfilled') setPosts(res[0].value);
      if (res[1].status === 'fulfilled') setPolls(res[1].value);
      if (res[2].status === 'fulfilled') setSurveys(res[2].value);
      if (res[3].status === 'fulfilled') setStaffList(res[3].value);
      if (res[4].status === 'fulfilled') setPackages(res[4].value);
      if (res[5].status === 'fulfilled') setInstaBookings(res[5].value);
      if (res[6].status === 'fulfilled') setRestaurants(res[6].value);
      if (res[7].status === 'fulfilled') setPantry(res[7].value);
      if (res[8].status === 'fulfilled') setTournaments(res[8].value);
      if (res[9].status === 'fulfilled') setCourtSubs(res[9].value);
      if (res[10].status === 'fulfilled') setFamilyMembers(res[10].value);
      if (res[11].status === 'fulfilled') setPrivacy(res[11].value);
      if (res[12].status === 'fulfilled') setDataRights(res[12].value);
    } finally {
      setLoading(false);
    }
  }, []);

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

  async function handlePostForum(e: FormEvent) {
    e.preventDefault();
    if (!forumTitle.trim()) return;
    await runAction('Forum discussion posted.', async () => {
      await ext.createForumPost({ title: forumTitle.trim(), content: forumBody.trim() });
      setForumTitle(''); setForumBody('');
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Community Forums, Home Services, Sports & Household"
        description="Discuss with neighbors, vote on polls & surveys, hire home services or InstaHelp, track pantry & dining, register for sports, and manage family & DPDP privacy."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['forum', 'Forums'],
            ['polls-surveys', 'Polls & Surveys'],
            ['home-services', 'Home Services & InstaHelp'],
            ['dining-grocery', 'Dining & Pantry'],
            ['sports', 'Sports & Courts'],
            ['family-privacy', 'Family & Privacy'],
          ] as Array<[ExtTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading community hub" /></div> : null}

      {!loading && tab === 'forum' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Start Neighborhood Thread</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-3 md:grid-cols-3" onSubmit={handlePostForum}>
                <Input placeholder="Topic title" value={forumTitle} onChange={(e) => setForumTitle(e.target.value)} required />
                <Input placeholder="Share your question or update..." value={forumBody} onChange={(e) => setForumBody(e.target.value)} />
                <Button type="submit" disabled={busy}>Post Discussion</Button>
              </form>
            </CardContent>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            {posts.length === 0 ? <EmptyState title="No forum posts yet" description="Create the first discussion topic above." /> : posts.map((p, idx) => (
              <Card key={String(p.id ?? idx)}><CardContent className="space-y-2 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{textOf(p, 'title')}</p>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Liked post.', () => ext.likeForumPost(String(p.id ?? idx)))}>
                    Like ({textOf(p, 'likesCount', 'likeCount')})
                  </Button>
                </div>
                <p className="text-sm text-slate-600">{textOf(p, 'content', 'body')}</p>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'polls-surveys' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Community Polls</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {polls.length === 0 ? <EmptyState title="No active polls" description="Open resident votes show here." /> : polls.map((poll, idx) => (
                <div key={String(poll.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-semibold">{textOf(poll, 'question', 'title')}</p><p className="text-xs text-slate-500">Status: {textOf(poll, 'status')}</p></div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('Vote recorded.', () => ext.votePoll(String(poll.id ?? idx), { optionIndex: 0 }))}>Vote Option 1</Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Resident Surveys</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {surveys.length === 0 ? <EmptyState title="No surveys open" description="Community feedback surveys appear here." /> : surveys.map((s, idx) => (
                <div key={String(s.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <span>{textOf(s, 'title', 'name')}</span>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Survey acknowledged.', () => ext.submitSurveyResponse(String(s.id ?? idx), { rating: 5 }))}>Submit 5/5</Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'home-services' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Instant Home Help & Packages</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {packages.map((pkg, idx) => (
                <div key={String(pkg.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-semibold">{textOf(pkg, 'name', 'title')}</p><p className="text-xs text-slate-500">INR {textOf(pkg, 'price')}</p></div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('InstaHelp booked.', () => ext.bookInstaHelp({ packageId: pkg.id, serviceType: textOf(pkg, 'name') }))}>Book Now</Button>
                </div>
              ))}
              {packages.length === 0 && <p className="text-xs text-slate-500">Verified staff available: {staffList.length} · My InstaHelp bookings: {instaBookings.length}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Verified Domestic Staff</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {staffList.slice(0, 8).map((st, idx) => (
                <div key={String(st.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(st, 'name', 'fullName')}</span>
                  <Badge>{textOf(st, 'skill', 'category', 'role')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'dining-grocery' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Kitchens & Community Restaurants</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {restaurants.length === 0 ? <EmptyState title="No partner kitchens" description="Approved restaurants and cloud kitchens appear here." /> : restaurants.map((r, idx) => (
                <div key={String(r.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(r, 'name')}</span>
                  <Badge>{textOf(r, 'cuisine', 'rating')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Household Pantry Tracker</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input placeholder="Pantry item (e.g. Milk 1L)" value={pantryItem} onChange={(e) => setPantryItem(e.target.value)} />
                <Button disabled={busy || !pantryItem.trim()} onClick={() => void runAction('Added to pantry.', async () => {
                  await ext.addPantryItem({ name: pantryItem.trim(), quantity: 1 });
                  setPantryItem('');
                })}>Add</Button>
              </div>
              {pantry.map((item, idx) => (
                <div key={String(item.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(item, 'name', 'itemName')}</span>
                  <Badge>{textOf(item, 'quantity')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'sports' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Open Community Tournaments</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {tournaments.length === 0 ? <EmptyState title="No open tournaments" description="Resident tournament signups appear here." /> : tournaments.map((t, idx) => (
                <div key={String(t.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-semibold">{textOf(t, 'name', 'title')}</p><p className="text-xs text-slate-500">{textOf(t, 'sportName', 'sport')}</p></div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('Registered for tournament.', () => ext.registerSports({ tournamentId: t.id }))}>Register</Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>My Court Subscriptions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {courtSubs.length === 0 ? <EmptyState title="No court passes" description="Recurring badminton, tennis, and pool memberships appear here." /> : courtSubs.map((s, idx) => (
                <div key={String(s.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <span>{textOf(s, 'courtName', 'facilityName')}</span>
                  <Badge variant="success">{textOf(s, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'family-privacy' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Household Family Members</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Member name" value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
                <Input placeholder="Relationship" value={familyRelation} onChange={(e) => setFamilyRelation(e.target.value)} />
                <Button disabled={busy || !familyName.trim()} onClick={() => void runAction('Family member linked.', async () => {
                  await ext.addFamilyMember({ name: familyName.trim(), relationship: familyRelation.trim() });
                  setFamilyName('');
                })}>Add Member</Button>
              </div>
              {familyMembers.map((fm, idx) => (
                <div key={String(fm.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(fm, 'name', 'fullName')}</span>
                  <Badge>{textOf(fm, 'relationship')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>DPDP Privacy & Data Rights</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>Directory visibility: <strong>{String(privacy.directoryVisible ?? true)}</strong></p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Privacy settings updated.', () => ext.updatePrivacySettings({ ...privacy, directoryVisible: !(privacy.directoryVisible ?? true) }))}>Toggle Directory Visibility</Button>
                <Button size="sm" disabled={busy} onClick={() => void runAction('Data export request queued.', () => ext.createDataRightsRequest({ requestType: 'EXPORT' }))}>Request Data Export</Button>
              </div>
              {dataRights.map((dr, idx) => (
                <div key={String(dr.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-xs">
                  <span>{textOf(dr, 'requestType')}</span>
                  <Badge>{textOf(dr, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
