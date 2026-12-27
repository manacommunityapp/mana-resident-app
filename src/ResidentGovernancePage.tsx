import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createHubApi,
  createPortalModulesApi,
  type GovernanceProposal,
  type GovernanceProposalCategory,
  type PortalRecord,
} from '@manacommunityapp/api-sdk';
import type { GovernanceMeetingSummary } from '@manacommunityapp/types';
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

export type GovernanceTab = 'proposals' | 'voting' | 'meetings' | 'bylaws';

const hubApi = createHubApi(api);
const portalExtApi = createPortalModulesApi(api);
const CATEGORIES: GovernanceProposalCategory[] = ['GOVERNANCE', 'FINANCE', 'INFRASTRUCTURE', 'SECURITY', 'AMENITIES'];

const TABS: { id: GovernanceTab; label: string }[] = [
  { id: 'proposals', label: 'Proposals' },
  { id: 'voting', label: 'Ballots & Voting' },
  { id: 'meetings', label: 'Meetings & AGM' },
  { id: 'bylaws', label: 'Bylaws & Committee' },
];

function asList(value: unknown): PortalRecord[] {
  if (Array.isArray(value)) return value as PortalRecord[];
  if (value && typeof value === 'object' && Array.isArray((value as { content?: unknown[] }).content)) {
    return (value as { content: PortalRecord[] }).content;
  }
  return [];
}

function textOf(row: PortalRecord | Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

function ballotOptionsOf(ballot: PortalRecord): { id: string; label: string }[] {
  const raw = ballot.options;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.map((opt, idx) => {
      if (typeof opt === 'string') return { id: opt, label: opt };
      const obj = opt as Record<string, unknown>;
      const id = String(obj.id ?? obj.optionId ?? obj.value ?? idx);
      const label = String(obj.label ?? obj.text ?? obj.name ?? id);
      return { id, label };
    });
  }
  return [
    { id: 'YES', label: 'Approve (Yes)' },
    { id: 'NO', label: 'Reject (No)' },
    { id: 'ABSTAIN', label: 'Abstain' },
  ];
}

export default function ResidentGovernancePage({
  initialTab = 'proposals',
  onTabChange,
}: {
  initialTab?: GovernanceTab;
  onTabChange?: (tab: GovernanceTab) => void;
}) {
  const [tab, setTab] = useState<GovernanceTab>(initialTab);
  const [proposals, setProposals] = useState<GovernanceProposal[]>([]);
  const [ballots, setBallots] = useState<PortalRecord[]>([]);
  const [meetings, setMeetings] = useState<GovernanceMeetingSummary[]>([]);
  const [bylaws, setBylaws] = useState<PortalRecord | null>(null);
  const [committees, setCommittees] = useState<PortalRecord[]>([]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GovernanceProposalCategory>('GOVERNANCE');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<GovernanceTab, string>>>({});

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const selectTab = (next: GovernanceTab) => {
    setTab(next);
    onTabChange?.(next);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    const nextErrors: Partial<Record<GovernanceTab, string>> = {};
    const [pRes, bRes, mRes, blRes, cRes] = await Promise.allSettled([
      hubApi.getGovernanceProposals(),
      api.get<unknown>('/governance/ballots'),
      hubApi.getGovernanceMeetings(),
      portalExtApi.getBylaws(),
      api.get<unknown>('/community/committee-groups'),
    ]);

    if (pRes.status === 'fulfilled') setProposals(pRes.value ?? []);
    else nextErrors.proposals = pRes.reason instanceof Error ? pRes.reason.message : 'Could not load proposals.';

    if (bRes.status === 'fulfilled') setBallots(asList(bRes.value));
    else nextErrors.voting = bRes.reason instanceof Error ? bRes.reason.message : 'Could not load voting ballots.';

    if (mRes.status === 'fulfilled') setMeetings(mRes.value ?? []);
    else nextErrors.meetings = mRes.reason instanceof Error ? mRes.reason.message : 'Could not load meetings.';

    if (blRes.status === 'fulfilled') setBylaws(blRes.value ?? null);
    else nextErrors.bylaws = blRes.reason instanceof Error ? blRes.reason.message : 'Could not load bylaws.';

    if (cRes.status === 'fulfilled') setCommittees(asList(cRes.value));

    setErrors(nextErrors);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function submitProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await hubApi.createGovernanceProposal({
        title: title.trim(),
        description: description.trim(),
        category,
      });
      setTitle('');
      setDescription('');
      setNotice({ variant: 'success', text: 'Your proposal has been submitted for resident support.' });
      await loadAll();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not submit proposal.' });
    } finally {
      setBusy(false);
    }
  }

  async function supportProposal(proposalId: number) {
    setBusy(true);
    setNotice(null);
    try {
      await hubApi.supportGovernanceProposal(proposalId);
      setNotice({ variant: 'success', text: 'Your support has been recorded.' });
      await loadAll();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not record support.' });
    } finally {
      setBusy(false);
    }
  }

  async function castVote(ballotId: number, optionId: string, label: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.post<{ receiptHash?: string }>(`/governance/ballots/${ballotId}/vote`, { optionId });
      const receipt = res?.receiptHash ? ` Receipt: ${res.receiptHash}` : '';
      setNotice({ variant: 'success', text: `Vote recorded (${label}).${receipt}` });
      await loadAll();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not record your vote.' });
    } finally {
      setBusy(false);
    }
  }

  async function rsvpMeeting(meetingId: number, mode: 'PHYSICAL' | 'ONLINE') {
    setBusy(true);
    setNotice(null);
    try {
      await api.post(`/governance/meetings/${meetingId}/rsvp`, { mode });
      setNotice({ variant: 'success', text: `RSVP confirmed (${mode === 'ONLINE' ? 'Online' : 'In-person'}).` });
      await loadAll();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not confirm RSVP.' });
    } finally {
      setBusy(false);
    }
  }

  const activeBallots = ballots.filter((b) => String(b.status ?? '').toUpperCase() === 'ACTIVE');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Governance & Voting"
          description="Support resident proposals, vote on RWA ballots, RSVP to AGM & committee meetings, and view society bylaws."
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Proposals" value={loading ? '…' : String(proposals.length)} />
        <StatCard label="Active ballots" value={loading ? '…' : String(activeBallots.length)} />
        <StatCard label="Meetings" value={loading ? '…' : String(meetings.length)} />
        <StatCard label="Committees" value={loading ? '…' : String(committees.length)} />
      </div>

      <div role="tablist" aria-label="Governance sections" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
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
              {item.id === 'voting' && activeBallots.length > 0 ? (
                <Badge variant="success" className="ml-2">{activeBallots.length}</Badge>
              ) : null}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card>
          <CardContent className="grid min-h-40 place-items-center p-6">
            <Spinner label="Loading community governance" />
          </CardContent>
        </Card>
      ) : null}

      {!loading && tab === 'proposals' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Raise a Proposal</CardTitle></CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={(e) => void submitProposal(e)}>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input required className="sm:col-span-2" placeholder="Proposal title" value={title} onChange={(e) => setTitle(e.target.value)} />
                  <select
                    aria-label="Proposal category"
                    className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as GovernanceProposalCategory)}
                  >
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>)}
                  </select>
                </div>
                <Textarea required rows={3} placeholder="Explain the proposal and expected community impact…" value={description} onChange={(e) => setDescription(e.target.value)} />
                <Button type="submit" size="sm" disabled={busy}>{busy ? 'Submitting…' : 'Submit proposal'}</Button>
              </form>
            </CardContent>
          </Card>

          {errors.proposals ? (
            <Card><CardContent className="p-5 text-sm text-amber-800">{errors.proposals}</CardContent></Card>
          ) : proposals.length === 0 ? (
            <Card><CardContent className="p-6"><EmptyState title="No proposals yet" description="Resident-submitted proposals and resolutions will appear here." /></CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {proposals.map((p) => (
                <Card key={p.id}>
                  <CardContent className="space-y-2.5 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{p.title}</h2>
                      <Badge variant="default">{p.status || 'OPEN'}</Badge>
                    </div>
                    {p.description ? <p className="text-sm text-[var(--muted-foreground)]">{p.description}</p> : null}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <Button
                        size="sm"
                        variant={p.hasUserSupported ? 'outline' : 'primary'}
                        disabled={busy || p.hasUserSupported}
                        onClick={() => void supportProposal(Number(p.id))}
                      >
                        {p.hasUserSupported ? 'Supported' : 'Support'}
                      </Button>
                      <span className="text-xs text-[var(--muted-foreground)]">
                        {p.supportCount} / {p.supportThreshold} supporters
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === 'voting' ? (
        errors.voting ? (
          <Card><CardContent className="p-5 text-sm text-amber-800">{errors.voting}</CardContent></Card>
        ) : ballots.length === 0 ? (
          <Card><CardContent className="p-6"><EmptyState title="No ballots open" description="Official society resolutions open for one-flat-one-vote ballots appear here." /></CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {ballots.map((b, idx) => {
              const id = Number(b.id);
              const status = textOf(b, 'status').toUpperCase();
              const isOpen = status === 'ACTIVE';
              const options = ballotOptionsOf(b);
              return (
                <Card key={String(id || idx)}>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{textOf(b, 'title', 'question', 'resolutionTitle')}</h2>
                      <Badge variant={isOpen ? 'success' : 'default'}>{status}</Badge>
                    </div>
                    {b.description ? <p className="text-sm text-[var(--muted-foreground)]">{String(b.description)}</p> : null}
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {b.closeAt ? `Closes: ${new Date(String(b.closeAt)).toLocaleString()}` : 'Voting schedule posted by committee'}
                    </p>
                    {isOpen && id ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {options.map((opt) => (
                          <Button key={opt.id} size="sm" variant="outline" disabled={busy} onClick={() => void castVote(id, opt.id, opt.label)}>
                            {opt.label}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {!loading && tab === 'meetings' ? (
        errors.meetings ? (
          <Card><CardContent className="p-5 text-sm text-amber-800">{errors.meetings}</CardContent></Card>
        ) : meetings.length === 0 ? (
          <Card><CardContent className="p-6"><EmptyState title="No meetings scheduled" description="Upcoming AGMs, EGMs, and committee meetings will appear here." /></CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {meetings.map((m) => (
              <Card key={m.id}>
                <CardContent className="space-y-2.5 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold">{m.title}</h2>
                    <Badge variant="default">{m.meetingType || m.status || 'Meeting'}</Badge>
                  </div>
                  <p className="text-sm text-[var(--muted-foreground)]">
                    {m.scheduledAt ? new Date(m.scheduledAt).toLocaleString() : 'Schedule to be announced'}
                  </p>
                  {m.location ? <p className="text-xs text-[var(--muted-foreground)]">{m.location}</p> : null}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void rsvpMeeting(m.id, 'PHYSICAL')}>
                      RSVP In-person
                    </Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void rsvpMeeting(m.id, 'ONLINE')}>
                      RSVP Online
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : null}

      {!loading && tab === 'bylaws' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Effective Society Bylaws</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {errors.bylaws ? (
                <p className="text-amber-800">{errors.bylaws}</p>
              ) : !bylaws ? (
                <EmptyState title="Bylaws unavailable" description="Community bylaw settings have not been configured yet." />
              ) : (
                <dl className="divide-y divide-[var(--border)]">
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--muted-foreground)]">Voting mode</dt>
                    <dd className="font-medium">{textOf(bylaws, 'defaultVotingMode')}</dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--muted-foreground)]">Defaulter cutoff</dt>
                    <dd className="font-medium">{textOf(bylaws, 'defaulterCutoffDays')} days</dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--muted-foreground)]">Owners-only voting</dt>
                    <dd className="font-medium">{bylaws.ownersOnlyVoting === false ? 'No' : 'Yes'}</dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--muted-foreground)]">Quorum requirement</dt>
                    <dd className="font-medium">{textOf(bylaws, 'quorumPercentage', 'quorumPercent')}</dd>
                  </div>
                </dl>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Committee Groups</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {committees.length === 0 ? (
                <EmptyState title="No committee groups listed" description="Active society committees will appear here." />
              ) : (
                committees.map((c, idx) => (
                  <div key={String(c.id ?? idx)} className="rounded-lg border border-[var(--border)] p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{textOf(c, 'name', 'groupName', 'title')}</span>
                      <Badge variant="success">{textOf(c, 'status') === '—' ? 'Active' : textOf(c, 'status')}</Badge>
                    </div>
                    {c.description ? <p className="mt-1 text-xs text-[var(--muted-foreground)]">{String(c.description)}</p> : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
