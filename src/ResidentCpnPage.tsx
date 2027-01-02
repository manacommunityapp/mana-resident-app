import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  NotificationBanner,
  PageHeader,
  Spinner,
  StatCard,
  Textarea,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';

export type CpnTab = 'feed' | 'jobs' | 'mentors' | 'profile';

type AnyRec = Record<string, unknown>;

const TABS: { id: CpnTab; label: string }[] = [
  { id: 'feed', label: 'Feed & Directory' },
  { id: 'jobs', label: 'Jobs & Referrals' },
  { id: 'mentors', label: 'Mentors' },
  { id: 'profile', label: 'My CPN Profile' },
];

function unwrap<T>(res: unknown): T {
  if (res && typeof res === 'object' && 'data' in res) {
    return (res as { data: T }).data;
  }
  return res as T;
}

function asList(res: unknown): AnyRec[] {
  const inner = unwrap<unknown>(res);
  return Array.isArray(inner) ? (inner as AnyRec[]) : [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

export default function ResidentCpnPage({
  initialTab = 'feed',
  onTabChange,
}: {
  initialTab?: CpnTab;
  onTabChange?: (tab: CpnTab) => void;
}) {
  const [tab, setTab] = useState<CpnTab>(initialTab);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);
  const [feed, setFeed] = useState<AnyRec[]>([]);
  const [directory, setDirectory] = useState<AnyRec[]>([]);
  const [jobs, setJobs] = useState<AnyRec[]>([]);
  const [mentors, setMentors] = useState<AnyRec[]>([]);
  const [mentorships, setMentorships] = useState<AnyRec[]>([]);

  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');

  const [jobTitle, setJobTitle] = useState('');
  const [jobCompany, setJobCompany] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [jobDomain, setJobDomain] = useState('');
  const [jobDesc, setJobDesc] = useState('');

  const [mentorTopic, setMentorTopic] = useState<Record<number, string>>({});
  const [bookingMentorId, setBookingMentorId] = useState<number | null>(null);

  const [profileForm, setProfileForm] = useState({
    headline: '',
    company: '',
    roleTitle: '',
    domain: '',
    skills: '',
    yearsExperience: '0',
    mentorshipAvailable: false,
    openToReferrals: false,
  });

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const selectTab = (next: CpnTab) => {
    setTab(next);
    onTabChange?.(next);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [fRes, dRes, jRes, mRes, myMRes, pRes] = await Promise.allSettled([
      api.get<unknown>('/cpn/feed'),
      api.get<unknown>('/cpn/directory'),
      api.get<unknown>('/cpn/jobs'),
      api.get<unknown>('/cpn/mentors'),
      api.get<unknown>('/cpn/mentorships/my'),
      api.get<unknown>('/cpn/profile/me'),
    ]);
    setProblems(findLoadProblems(['CPN feed', 'directory', 'job referrals', 'mentors', 'mentorships', 'CPN profile'], [fRes, dRes, jRes, mRes, myMRes, pRes]));
    if (fRes.status === 'fulfilled') setFeed(asList(fRes.value));
    if (dRes.status === 'fulfilled') setDirectory(asList(dRes.value));
    if (jRes.status === 'fulfilled') setJobs(asList(jRes.value));
    if (mRes.status === 'fulfilled') setMentors(asList(mRes.value));
    if (myMRes.status === 'fulfilled') setMentorships(asList(myMRes.value));
    if (pRes.status === 'fulfilled') {
      const p = unwrap<AnyRec | null>(pRes.value);
      if (p && typeof p === 'object') {
        setProfileForm({
          headline: String(p.headline ?? ''),
          company: String(p.company ?? ''),
          roleTitle: String(p.roleTitle ?? ''),
          domain: String(p.domain ?? ''),
          skills: String(p.skills ?? ''),
          yearsExperience: String(p.yearsExperience ?? 0),
          mentorshipAvailable: Boolean(p.mentorshipAvailable),
          openToReferrals: Boolean(p.openToReferrals),
        });
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function runAction(successText: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: successText });
      await loadAll();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Action failed. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function publishPost(event: FormEvent) {
    event.preventDefault();
    if (!postContent.trim()) return;
    await runAction('Update posted to CPN feed.', async () => {
      await api.post('/cpn/feed', {
        // The feed stores one text, so the headline becomes its first line.
        content: [postTitle.trim(), postContent.trim()].filter(Boolean).join('\n\n'),
      });
      setPostTitle('');
      setPostContent('');
    });
  }

  async function publishJob(event: FormEvent) {
    event.preventDefault();
    if (!jobTitle.trim() || !jobCompany.trim()) return;
    await runAction('Job referral posted.', async () => {
      await api.post('/cpn/jobs', {
        title: jobTitle.trim(),
        company: jobCompany.trim(),
        location: jobLocation.trim() || undefined,
        jobType: 'FULL_TIME',
        domain: jobDomain.trim() || undefined,
        description: jobDesc.trim() || undefined,
      });
      setJobTitle('');
      setJobCompany('');
      setJobLocation('');
      setJobDomain('');
      setJobDesc('');
    });
  }

  async function bookMentor(mentorId: number) {
    const topic = (mentorTopic[mentorId] ?? '').trim();
    if (!topic) return;
    setBookingMentorId(mentorId);
    try {
      await runAction('Mentorship request sent.', async () => {
        await api.post(`/cpn/mentors/${mentorId}/book`, {
          topic,
          preferredSlot: 'Flexible',
          notes: 'Requested via Resident Portal',
        });
        setMentorTopic((prev) => ({ ...prev, [mentorId]: '' }));
      });
    } finally {
      setBookingMentorId(null);
    }
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    await runAction('CPN profile saved.', () =>
      api.put('/cpn/profile/me', {
        headline: profileForm.headline.trim(),
        company: profileForm.company.trim(),
        roleTitle: profileForm.roleTitle.trim(),
        domain: profileForm.domain.trim(),
        skills: profileForm.skills.trim(),
        yearsExperience: Number(profileForm.yearsExperience) || 0,
        mentorshipAvailable: profileForm.mentorshipAvailable,
        openToReferrals: profileForm.openToReferrals,
        isAlumni: false,
      }),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Professional Network (CPN)"
          description="Connect with professionals across Mana communities, share referrals, and book mentorship sessions."
        />
        <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading || busy}>
          Refresh
        </Button>
      </div>

      {notice ? (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      ) : null}

      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Network profiles" value={loading ? '…' : String(directory.length)} />
        <StatCard label="Job referrals" value={loading ? '…' : String(jobs.length)} />
        <StatCard label="Mentors" value={loading ? '…' : String(mentors.length)} />
        <StatCard label="My mentorships" value={loading ? '…' : String(mentorships.length)} />
      </div>

      <div role="tablist" aria-label="CPN sections" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(item.id)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                active
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card><CardContent className="grid min-h-40 place-items-center p-6"><Spinner label="Loading professional network" /></CardContent></Card>
      ) : null}

      {!loading && tab === 'feed' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardHeader><CardTitle>Share a Professional Update</CardTitle></CardHeader>
              <CardContent>
                <form className="space-y-3" onSubmit={(e) => void publishPost(e)}>
                  <Input placeholder="Headline (optional)" value={postTitle} onChange={(e) => setPostTitle(e.target.value)} />
                  <Textarea required rows={2} placeholder="Share an insight, hiring note, or collaboration ask…" value={postContent} onChange={(e) => setPostContent(e.target.value)} />
                  <Button type="submit" size="sm" disabled={busy}>Post update</Button>
                </form>
              </CardContent>
            </Card>

            {feed.length === 0 ? (
              <Card><CardContent className="p-6"><EmptyState title="No CPN posts yet" description="Be the first in your community to share a professional update." /></CardContent></Card>
            ) : (
              feed.map((p, idx) => {
                const postId = Number(p.id);
                return (
                  <Card key={String(postId || idx)}>
                    <CardContent className="space-y-2 p-4 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          {p.title ? <p className="font-semibold">{String(p.title)}</p> : null}
                          <p className="text-xs text-[var(--muted-foreground)]">{textOf(p, 'authorName', 'userName', 'communityName')}</p>
                        </div>
                        {postId ? (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Liked post.', () => api.post(`/cpn/feed/${postId}/like`))}>
                            Like ({textOf(p, 'likeCount', 'likes') === '—' ? 0 : textOf(p, 'likeCount', 'likes')})
                          </Button>
                        ) : null}
                      </div>
                      <p className="text-[var(--foreground)]/90">{textOf(p, 'content', 'body')}</p>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>

          <Card>
            <CardHeader><CardTitle>Directory ({directory.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {directory.length === 0 ? (
                <EmptyState title="No profiles yet" description="Complete your CPN profile to appear here." />
              ) : (
                directory.slice(0, 15).map((d, idx) => (
                  <div key={String(d.id ?? idx)} className="rounded-lg border border-[var(--border)] p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{textOf(d, 'name', 'fullName', 'userName')}</span>
                      {d.mentorshipAvailable ? <Badge variant="success">Mentor</Badge> : null}
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {[textOf(d, 'headline', 'roleTitle'), textOf(d, 'company')].filter((v) => v !== '—').join(' · ') || 'Community member'}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'jobs' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Post a Job Referral</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => void publishJob(e)}>
                <Input required placeholder="Role title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
                <Input required placeholder="Company" value={jobCompany} onChange={(e) => setJobCompany(e.target.value)} />
                <Input placeholder="Location" value={jobLocation} onChange={(e) => setJobLocation(e.target.value)} />
                <Input placeholder="Domain (e.g. Engineering)" value={jobDomain} onChange={(e) => setJobDomain(e.target.value)} />
                <Textarea className="sm:col-span-2 lg:col-span-3" rows={2} placeholder="Brief role details…" value={jobDesc} onChange={(e) => setJobDesc(e.target.value)} />
                <div className="flex items-end"><Button type="submit" size="sm" disabled={busy}>Post referral</Button></div>
              </form>
            </CardContent>
          </Card>

          {jobs.length === 0 ? (
            <Card><CardContent className="p-6"><EmptyState title="No referral jobs yet" description="Opportunities posted by neighbors appear here." /></CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {jobs.map((job, idx) => {
                const jobId = Number(job.id);
                return (
                  <Card key={String(jobId || idx)}>
                    <CardContent className="space-y-2 p-5 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-semibold">{textOf(job, 'title')}</h2>
                        <Badge variant="default">{textOf(job, 'domain', 'jobType')}</Badge>
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {[textOf(job, 'company'), textOf(job, 'location')].filter((v) => v !== '—').join(' · ')}
                      </p>
                      {job.description ? <p className="text-[var(--foreground)]/80">{String(job.description)}</p> : null}
                      {jobId ? (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Referral interest recorded.', () => api.post(`/cpn/jobs/${jobId}/referral`))}>
                          Request / Record Referral
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === 'mentors' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {mentors.length === 0 ? (
              <Card><CardContent className="p-6"><EmptyState title="No mentors available yet" description="Enable 'Mentorship available' in your CPN profile to offer mentorship." /></CardContent></Card>
            ) : (
              mentors.map((mentor, idx) => {
                const mentorId = Number(mentor.id ?? mentor.userId);
                return (
                  <Card key={String(mentorId || idx)}>
                    <CardContent className="space-y-2.5 p-4 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="font-semibold">{textOf(mentor, 'name', 'fullName', 'userName')}</h2>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {[textOf(mentor, 'roleTitle', 'headline'), textOf(mentor, 'company')].filter((v) => v !== '—').join(' · ')}
                          </p>
                        </div>
                        <Badge variant="success">{textOf(mentor, 'domain') === '—' ? 'Mentor' : textOf(mentor, 'domain')}</Badge>
                      </div>
                      {mentor.skills ? <p className="text-xs text-[var(--muted-foreground)]">Skills: {String(mentor.skills)}</p> : null}
                      {mentorId ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Input
                            className="flex-1 min-w-44"
                            placeholder="Topic you'd like help with…"
                            value={mentorTopic[mentorId] ?? ''}
                            onChange={(e) => setMentorTopic((prev) => ({ ...prev, [mentorId]: e.target.value }))}
                          />
                          <Button
                            size="sm"
                            disabled={busy || bookingMentorId === mentorId || !(mentorTopic[mentorId] ?? '').trim()}
                            onClick={() => void bookMentor(mentorId)}
                          >
                            Request Session
                          </Button>
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>

          <Card>
            <CardHeader><CardTitle>My Mentorships</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {mentorships.length === 0 ? (
                <EmptyState title="No bookings yet" description="Requested mentorship sessions appear here." />
              ) : (
                mentorships.map((m, idx) => (
                  <div key={String(m.id ?? idx)} className="rounded-lg border border-[var(--border)] p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{textOf(m, 'topic')}</span>
                      <Badge variant="default">{textOf(m, 'status')}</Badge>
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">{textOf(m, 'preferredSlot')}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'profile' ? (
        <Card>
          <CardHeader><CardTitle>My CPN Profile</CardTitle></CardHeader>
          <CardContent>
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => void saveProfile(e)}>
              <label className="space-y-1 text-sm">Headline
                <Input value={profileForm.headline} onChange={(e) => setProfileForm((p) => ({ ...p, headline: e.target.value }))} placeholder="e.g. Staff Engineer & Cloud Architect" />
              </label>
              <label className="space-y-1 text-sm">Company
                <Input value={profileForm.company} onChange={(e) => setProfileForm((p) => ({ ...p, company: e.target.value }))} />
              </label>
              <label className="space-y-1 text-sm">Role title
                <Input value={profileForm.roleTitle} onChange={(e) => setProfileForm((p) => ({ ...p, roleTitle: e.target.value }))} />
              </label>
              <label className="space-y-1 text-sm">Domain
                <Input value={profileForm.domain} onChange={(e) => setProfileForm((p) => ({ ...p, domain: e.target.value }))} placeholder="Engineering, Finance, Product…" />
              </label>
              <label className="space-y-1 text-sm">Skills
                <Input value={profileForm.skills} onChange={(e) => setProfileForm((p) => ({ ...p, skills: e.target.value }))} placeholder="React, Java, AWS" />
              </label>
              <label className="space-y-1 text-sm">Years of experience
                <Input type="number" min="0" value={profileForm.yearsExperience} onChange={(e) => setProfileForm((p) => ({ ...p, yearsExperience: e.target.value }))} />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={profileForm.mentorshipAvailable} onChange={(e) => setProfileForm((p) => ({ ...p, mentorshipAvailable: e.target.checked }))} />
                Available for mentorship
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={profileForm.openToReferrals} onChange={(e) => setProfileForm((p) => ({ ...p, openToReferrals: e.target.checked }))} />
                Open to giving referrals
              </label>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={busy}>Save CPN Profile</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
