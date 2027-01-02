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
} from '@manacommunityapp/ui-kit';
import {
  createPortalModulesApi,
  createSportsPortalApi,
  type CommunitySportsTrainer,
  type PortalRecord,
  type SportsPlayerProfile,
  type SportsTournamentSummary,
  type SportsTrainerSlot,
} from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';
import { liveStreams, type LiveStreamSummary } from './lib/liveStreams';
import LiveStreamViewer from './LiveStreamViewer';

export type SportsTab =
  | 'tournaments'
  | 'sessions'
  | 'trainers'
  | 'fan-picks'
  | 'challenges'
  | 'rankings'
  | 'profile'
  | 'live';

const sportsApi = createSportsPortalApi(api);
const portalExtApi = createPortalModulesApi(api);
const SPORTS_PORTAL_URL = 'https://sports.dev.manacommunityhub.com';

const TABS: { id: SportsTab; label: string }[] = [
  { id: 'tournaments', label: 'Tournaments & Passes' },
  { id: 'sessions', label: 'Sessions & Schedule' },
  { id: 'trainers', label: 'Trainers' },
  { id: 'fan-picks', label: 'Fan Picks' },
  { id: 'challenges', label: 'Challenges' },
  { id: 'rankings', label: 'Rankings' },
  { id: 'profile', label: 'My Sports & Badges' },
  { id: 'live', label: 'Live Streams' },
];

const RANKING_SPORTS = [
  { id: 1, name: 'Badminton' },
  { id: 2, name: 'Table Tennis' },
  { id: 3, name: 'Lawn Tennis' },
  { id: 4, name: 'Squash' },
  { id: 5, name: 'Chess' },
  { id: 6, name: 'Cricket' },
];

const CHALLENGE_SPORTS = ['BADMINTON', 'CRICKET', 'TABLE_TENNIS', 'TENNIS', 'FOOTBALL', 'BASKETBALL', 'CHESS'];

function textOf(row: PortalRecord | Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') {
      const nested = v as Record<string, unknown>;
      for (const nk of ['name', 'title', 'label', 'sportName', 'displayName', 'code']) {
        const nv = nested[nk];
        if (typeof nv === 'string' && nv.trim() !== '') return nv.trim();
      }
      continue;
    }
    const s = String(v).trim();
    if (s !== '' && s !== '[object Object]') return s;
  }
  return '—';
}

function asArray(value: unknown): PortalRecord[] {
  if (Array.isArray(value)) return value as PortalRecord[];
  if (value && typeof value === 'object' && Array.isArray((value as { content?: unknown[] }).content)) {
    return (value as { content: PortalRecord[] }).content;
  }
  return [];
}

function asRecord(value: unknown): PortalRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as PortalRecord) : {};
}

/** Every entry belongs to a category, so the resident picks one before registering. */
function TournamentSignup({ tournament, busy, onRegister }: {
  tournament: PortalRecord;
  busy: boolean;
  onRegister: (payload: PortalRecord) => void;
}) {
  const categories = (Array.isArray(tournament.categories) ? tournament.categories : []).map(asRecord).filter((c) => c.id != null);
  const [categoryId, setCategoryId] = useState('');
  const chosen = categories.find((c) => String(c.id) === categoryId) ?? (categories.length === 1 ? categories[0] : undefined);
  if (categories.length === 0) {
    return <span className="text-xs text-[var(--muted-foreground)]">No categories to enter yet</span>;
  }
  return (
    <div className="flex items-center gap-2">
      {categories.length > 1 ? (
        <select
          aria-label={`Category for ${textOf(tournament, 'name', 'title')}`}
          className="rounded-lg border border-[var(--border)] px-2 py-1.5 text-sm"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="">Choose a category</option>
          {categories.map((c) => <option key={String(c.id)} value={String(c.id)}>{textOf(c, 'name')}</option>)}
        </select>
      ) : null}
      <Button size="sm" disabled={busy || !chosen} onClick={() => chosen && onRegister({ eventId: tournament.id, categoryId: chosen.id })}>
        Register
      </Button>
    </div>
  );
}

export default function ResidentSportsPage({
  communityId,
  initialTab = 'tournaments',
  onTabChange,
}: {
  communityId?: number;
  initialTab?: SportsTab;
  onTabChange?: (tab: SportsTab) => void;
}) {
  const [tab, setTab] = useState<SportsTab>(initialTab);
  const [tournaments, setTournaments] = useState<SportsTournamentSummary[]>([]);
  const [openTournaments, setOpenTournaments] = useState<PortalRecord[]>([]);
  const [courtSubs, setCourtSubs] = useState<PortalRecord[]>([]);
  const [sessions, setSessions] = useState<SportsTrainerSlot[]>([]);
  const [trainers, setTrainers] = useState<CommunitySportsTrainer[]>([]);
  const [fanMatches, setFanMatches] = useState<PortalRecord[]>([]);
  const [fanLeaderboard, setFanLeaderboard] = useState<PortalRecord[]>([]);
  const [challenges, setChallenges] = useState<PortalRecord[]>([]);
  const [rankings, setRankings] = useState<PortalRecord[]>([]);
  const [rankingSportId, setRankingSportId] = useState<number>(1);
  const [live, setLive] = useState<LiveStreamSummary[]>([]);
  const [profile, setProfile] = useState<SportsPlayerProfile | null>(null);

  const [sessionDate, setSessionDate] = useState('');
  const [sessionSport, setSessionSport] = useState('');
  const [expandedTournament, setExpandedTournament] = useState<number | null>(null);
  const [watchingStream, setWatchingStream] = useState<LiveStreamSummary | null>(null);

  const [challengeTitle, setChallengeTitle] = useState('');
  const [challengeSport, setChallengeSport] = useState('BADMINTON');
  const [challengeFormat, setChallengeFormat] = useState('1v1 Friendly');
  const [challengeVenue, setChallengeVenue] = useState('');
  const [challengeTime, setChallengeTime] = useState('');

  const [loading, setLoading] = useState(true);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [rankingsLoading, setRankingsLoading] = useState(false);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<SportsTab, string>>>({});

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const selectTab = (next: SportsTab) => {
    setTab(next);
    setWatchingStream(null);
    onTabChange?.(next);
  };

  const loadRankings = useCallback(async (sportId: number) => {
    if (!communityId) {
      setRankings([]);
      return;
    }
    setRankingsLoading(true);
    try {
      const res = await api.get<unknown>(`/sports/rankings?sportId=${sportId}&communityId=${communityId}&season=CURRENT`);
      setRankings(asArray(res));
      setErrors((prev) => ({ ...prev, rankings: undefined }));
    } catch (cause) {
      setRankings([]);
      setErrors((prev) => ({
        ...prev,
        rankings: cause instanceof Error ? cause.message : 'Could not load player rankings.',
      }));
    } finally {
      setRankingsLoading(false);
    }
  }, [communityId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const nextErrors: Partial<Record<SportsTab, string>> = {};
    const [tRes, otRes, csRes, sRes, trRes, fmRes, flRes, chRes, rkRes, lRes, pRes] = await Promise.allSettled([
      sportsApi.getCommunityTournaments(),
      portalExtApi.listOpenTournaments(),
      portalExtApi.listMyCourtSubscriptions(),
      sportsApi.getCommunitySessions(sessionDate || undefined, sessionSport.trim() || undefined),
      sportsApi.getCommunityTrainers(),
      api.get<unknown>('/sports/fan-picks/matches?filter=ALL&sport=ALL'),
      api.get<unknown>(`/sports/fan-picks/leaderboard${communityId ? `?communityId=${communityId}` : ''}`),
      api.get<unknown>('/sports/challenges'),
      communityId
        ? api.get<unknown>(`/sports/rankings?sportId=${rankingSportId}&communityId=${communityId}&season=CURRENT`)
        : Promise.resolve([]),
      liveStreams.liveNow('match'),
      sportsApi.getMyPlayerProfile(),
    ]);

    if (tRes.status === 'fulfilled') setTournaments(tRes.value ?? []);
    else nextErrors.tournaments = tRes.reason instanceof Error ? tRes.reason.message : 'Could not load tournaments.';
    if (otRes.status === 'fulfilled') setOpenTournaments(otRes.value ?? []);
    if (csRes.status === 'fulfilled') setCourtSubs(csRes.value ?? []);
    if (sRes.status === 'fulfilled') setSessions(sRes.value ?? []);
    else nextErrors.sessions = sRes.reason instanceof Error ? sRes.reason.message : 'Could not load training sessions.';
    if (trRes.status === 'fulfilled') setTrainers(trRes.value ?? []);
    else nextErrors.trainers = trRes.reason instanceof Error ? trRes.reason.message : 'Could not load trainers.';
    if (fmRes.status === 'fulfilled') setFanMatches(asArray(fmRes.value));
    else nextErrors['fan-picks'] = fmRes.reason instanceof Error ? fmRes.reason.message : 'Fan Picks are unavailable right now.';
    if (flRes.status === 'fulfilled') setFanLeaderboard(asArray(flRes.value));
    if (chRes.status === 'fulfilled') setChallenges(asArray(chRes.value));
    else nextErrors.challenges = chRes.reason instanceof Error ? chRes.reason.message : 'Challenges are unavailable right now.';
    if (rkRes.status === 'fulfilled') setRankings(asArray(rkRes.value));
    else nextErrors.rankings = rkRes.reason instanceof Error ? rkRes.reason.message : 'Rankings are unavailable right now.';
    if (lRes.status === 'fulfilled') setLive(lRes.value ?? []);
    else nextErrors.live = lRes.reason instanceof Error ? lRes.reason.message : 'Could not load live streams.';
    if (pRes.status === 'fulfilled') setProfile(pRes.value ?? null);
    else nextErrors.profile = pRes.reason instanceof Error ? pRes.reason.message : 'Could not load player profile.';
    setProblems(
      findLoadProblems(
        ['open tournaments', 'court passes', 'fan leaderboard'],
        [otRes, csRes, flRes],
      ),
    );

    setErrors(nextErrors);
    setLoading(false);
    // Initial snapshot loads once; individual filters refresh their own tabs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const refreshSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const rows = await sportsApi.getCommunitySessions(sessionDate || undefined, sessionSport.trim() || undefined);
      setSessions(rows ?? []);
      setErrors((prev) => ({ ...prev, sessions: undefined }));
    } catch (cause) {
      setErrors((prev) => ({
        ...prev,
        sessions: cause instanceof Error ? cause.message : 'Could not load training sessions.',
      }));
    } finally {
      setSessionsLoading(false);
    }
  }, [sessionDate, sessionSport]);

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

  async function createChallenge(event: FormEvent) {
    event.preventDefault();
    if (!challengeTitle.trim()) return;
    await runAction('Challenge posted!', async () => {
      await api.post('/sports/challenges', {
        title: challengeTitle.trim(),
        sport: challengeSport,
        format: challengeFormat.trim() || '1v1 Friendly',
        venue: challengeVenue.trim() || undefined,
        scheduledTime: challengeTime.trim() || undefined,
      });
      setChallengeTitle('');
      setChallengeVenue('');
      setChallengeTime('');
    });
  }

  if (watchingStream) {
    return (
      <LiveStreamViewer
        owner={{ kind: 'match', id: watchingStream.id }}
        onBack={() => {
          setWatchingStream(null);
          void loadAll();
        }}
      />
    );
  }

  const earnedBadges = profile?.badges?.filter((badge) => badge.isEarned) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Sports & Tournaments"
          description="Register for tournaments, manage court passes, join friendly challenges, check rankings, watch live matches, and track your player profile."
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading || busy}>
            Refresh
          </Button>
          <a
            href={SPORTS_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--muted)]"
          >
            Coach / Admin Portal ↗
          </a>
        </div>
      </div>

      {notice ? (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      ) : null}

      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tournaments" value={loading ? '…' : String(tournaments.length)} />
        <StatCard label="Court passes" value={loading ? '…' : String(courtSubs.length)} />
        <StatCard label="Open challenges" value={loading ? '…' : String(challenges.length)} />
        <StatCard label="Live matches" value={loading ? '…' : String(live.length)} />
      </div>

      <div role="tablist" aria-label="Sports sections" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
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
              {item.id === 'live' && live.length > 0 ? (
                <span className="ml-2 inline-flex h-2 w-2 rounded-full bg-red-500" aria-label="Live now" />
              ) : null}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card>
          <CardContent className="grid min-h-40 place-items-center p-6">
            <Spinner label="Loading community sports" />
          </CardContent>
        </Card>
      ) : null}

      {!loading && tab === 'tournaments' ? (
        <div className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Open for Registration</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {openTournaments.length === 0 ? (
                  <EmptyState title="No open signups" description="Tournaments currently accepting resident registrations will appear here." />
                ) : (
                  openTournaments.map((t, idx) => (
                    <div key={String(t.id ?? idx)} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{textOf(t, 'name', 'title')}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">{textOf(asRecord(t.sport), 'name')}</p>
                      </div>
                      <TournamentSignup
                        tournament={t}
                        busy={busy}
                        onRegister={(payload) => void runAction('Registered for tournament.', () => portalExtApi.registerSports(payload))}
                      />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>My Court Subscriptions</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {courtSubs.length === 0 ? (
                  <EmptyState title="No court passes" description="Recurring badminton, tennis, and pool memberships appear here." />
                ) : (
                  courtSubs.map((s, idx) => (
                    <div key={String(s.id ?? idx)} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3 text-sm">
                      <span className="truncate font-medium">{textOf(s, 'courtName', 'facilityName', 'name')}</span>
                      <Badge variant="success">{textOf(s, 'status')}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {errors.tournaments ? (
            <Card><CardContent className="p-5 text-sm text-amber-800">{errors.tournaments}</CardContent></Card>
          ) : tournaments.length === 0 ? (
            <Card><CardContent className="p-6"><EmptyState title="No community tournaments yet" description="Scheduled tournaments and leagues will appear here." /></CardContent></Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {tournaments.map((row) => {
                const isOpen = expandedTournament === row.id;
                return (
                  <Card key={row.id}>
                    <CardContent className="space-y-3 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="font-semibold">{row.name}</h2>
                        <Badge variant="default">{row.registrationStatus || 'Scheduled'}</Badge>
                      </div>
                      <p className="text-sm text-[var(--muted-foreground)]">
                        {row.eventDateStart || 'Date pending'}{row.eventDateEnd ? ` to ${row.eventDateEnd}` : ''}
                      </p>
                      {row.description ? <p className="text-sm text-[var(--foreground)]/80">{row.description}</p> : null}
                      <Button variant="outline" size="sm" onClick={() => setExpandedTournament(isOpen ? null : row.id)}>
                        {isOpen ? 'Hide events' : `View events (${row.sportsEvents?.length ?? 0})`}
                      </Button>
                      {isOpen ? (
                        <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-2">
                          {(row.sportsEvents ?? []).length ? (
                            row.sportsEvents!.map((ev) => (
                              <li key={ev.id} className="py-2.5 text-sm">
                                <div className="font-medium">{ev.name}</div>
                                <div className="text-xs text-[var(--muted-foreground)]">
                                  {[ev.sport?.name, ev.venue?.name, ev.eventDateStart, ev.status].filter(Boolean).join(' · ')}
                                </div>
                                <div className="text-xs text-[var(--muted-foreground)]">
                                  Registered {ev.registeredCount ?? '—'} / {ev.maxParticipants ?? '—'}
                                </div>
                              </li>
                            ))
                          ) : (
                            <li className="py-2 text-sm text-[var(--muted-foreground)]">No sports events listed yet.</li>
                          )}
                        </ul>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === 'sessions' ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-wrap items-end gap-3 p-4">
              <label className="space-y-1 text-xs font-medium text-[var(--muted-foreground)]">
                Date
                <Input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} className="w-44" />
              </label>
              <label className="space-y-1 text-xs font-medium text-[var(--muted-foreground)]">
                Sport
                <Input value={sessionSport} onChange={(e) => setSessionSport(e.target.value)} placeholder="All sports" className="w-48" />
              </label>
              <Button size="sm" variant="outline" disabled={sessionsLoading} onClick={() => void refreshSessions()}>
                {sessionsLoading ? 'Filtering…' : 'Apply filter'}
              </Button>
            </CardContent>
          </Card>

          {errors.sessions ? (
            <Card><CardContent className="p-5 text-sm text-amber-800">{errors.sessions}</CardContent></Card>
          ) : sessions.length === 0 ? (
            <Card><CardContent className="p-6"><EmptyState title="No open training sessions" description="No trainer slots match your current filters." /></CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {sessions.map((row) => (
                <Card key={row.id}>
                  <CardContent className="space-y-2 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{row.sport || 'Training'} · {row.trainerName || 'Trainer'}</h2>
                      <Badge variant="success">{row.slotType || 'Session'}</Badge>
                    </div>
                    <p className="text-sm text-[var(--muted-foreground)]">{row.slotDate} · {row.startTime}–{row.endTime}</p>
                    <p className="text-sm text-[var(--muted-foreground)]">{row.venueName || 'Venue pending'}</p>
                    <p className="text-xs text-[var(--muted-foreground)]">Booked {row.bookedCount ?? '—'} / {row.maxCapacity ?? '—'}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === 'trainers' ? (
        errors.trainers ? (
          <Card><CardContent className="p-5 text-sm text-amber-800">{errors.trainers}</CardContent></Card>
        ) : trainers.length === 0 ? (
          <Card><CardContent className="p-6"><EmptyState title="No trainers listed" description="Approved community coaches and trainers will appear here." /></CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {trainers.map((row) => (
              <Card key={row.id}>
                <CardContent className="space-y-2 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold">{row.fullName}</h2>
                    <Badge variant="success">{row.status || 'Approved'}</Badge>
                  </div>
                  <p className="text-sm text-[var(--muted-foreground)]">
                    {[row.sport, row.ageGroupsCoached].filter(Boolean).join(' · ') || 'Sport not specified'}
                  </p>
                  {row.bio ? <p className="text-sm text-[var(--foreground)]/80">{row.bio}</p> : null}
                  <p className="text-xs text-[var(--muted-foreground)]">{row.experienceYears ?? '—'} years experience</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : null}

      {!loading && tab === 'fan-picks' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Match Predictions (Fan Picks)</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {errors['fan-picks'] ? (
                <p className="text-sm text-amber-800">{errors['fan-picks']}</p>
              ) : fanMatches.length === 0 ? (
                <EmptyState title="No fan pick matches open" description="Upcoming community matches open for friendly predictions will appear here." />
              ) : (
                fanMatches.map((m, idx) => {
                  const matchId = Number(m.matchId ?? m.id);
                  const teamA = textOf(m, 'teamAName', 'teamA', 'sideA');
                  const teamB = textOf(m, 'teamBName', 'teamB', 'sideB');
                  const status = textOf(m, 'status', 'matchStatus');
                  return (
                    <div key={String(matchId || idx)} className="space-y-2 rounded-lg border border-[var(--border)] p-3.5 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold">{teamA} vs {teamB}</span>
                        <Badge variant="default">{status}</Badge>
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)]">{textOf(m, 'tournamentName', 'roundName', 'sport')}</p>
                      {status.toUpperCase() === 'OPEN' && matchId ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(`Picked ${teamA}!`, () => api.post('/sports/fan-picks', { matchId, pickedSide: 'TEAM_A' }))}>
                            Pick {teamA}
                          </Button>
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(`Picked ${teamB}!`, () => api.post('/sports/fan-picks', { matchId, pickedSide: 'TEAM_B' }))}>
                            Pick {teamB}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Fan Leaderboard</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {fanLeaderboard.length === 0 ? (
                <EmptyState title="No leaderboard entries" description="Points earned from match predictions appear here." />
              ) : (
                fanLeaderboard.slice(0, 10).map((entry, idx) => (
                  <div key={String(entry.userId ?? idx)} className="flex items-center justify-between rounded-lg border border-[var(--border)] px-3 py-2 text-sm">
                    <span className="truncate font-medium">#{idx + 1} {textOf(entry, 'displayName', 'userName', 'name')}</span>
                    <Badge variant="success">{textOf(entry, 'points', 'totalPoints', 'score')} pts</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'challenges' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Post a Friendly Challenge</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6" onSubmit={(e) => void createChallenge(e)}>
                <Input required placeholder="e.g. Badminton 1v1" value={challengeTitle} onChange={(e) => setChallengeTitle(e.target.value)} />
                <select
                  aria-label="Challenge sport"
                  className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"
                  value={challengeSport}
                  onChange={(e) => setChallengeSport(e.target.value)}
                >
                  {CHALLENGE_SPORTS.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
                <Input placeholder="Format (e.g. Best of 3)" value={challengeFormat} onChange={(e) => setChallengeFormat(e.target.value)} />
                <Input placeholder="Venue / Court" value={challengeVenue} onChange={(e) => setChallengeVenue(e.target.value)} />
                <Input placeholder="When (e.g. Sun 7 AM)" value={challengeTime} onChange={(e) => setChallengeTime(e.target.value)} />
                <Button type="submit" disabled={busy}>Post challenge</Button>
              </form>
            </CardContent>
          </Card>

          {errors.challenges ? (
            <Card><CardContent className="p-5 text-sm text-amber-800">{errors.challenges}</CardContent></Card>
          ) : challenges.length === 0 ? (
            <Card><CardContent className="p-6"><EmptyState title="No open challenges" description="Challenge neighbors to a friendly badminton, cricket, or chess match." /></CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {challenges.map((ch, idx) => {
                const cid = Number(ch.id);
                const status = textOf(ch, 'status');
                return (
                  <Card key={String(cid || idx)}>
                    <CardContent className="space-y-2 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-semibold">{textOf(ch, 'title')}</h2>
                        <Badge variant={status === 'OPEN' ? 'success' : 'default'}>{status}</Badge>
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {[textOf(ch, 'sport'), textOf(ch, 'format'), textOf(ch, 'venue')].filter((v) => v !== '—').join(' · ')}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Host: {textOf(ch, 'creatorName', 'hostName')} {ch.scheduledTime ? `· ${String(ch.scheduledTime)}` : ''}
                      </p>
                      {status.toUpperCase() === 'OPEN' && cid ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button size="sm" disabled={busy} onClick={() => void runAction('Challenge accepted!', () => api.post(`/sports/challenges/${cid}/accept`))}>
                            Accept
                          </Button>
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Challenge cancelled.', () => api.post(`/sports/challenges/${cid}/cancel`))}>
                            Cancel
                          </Button>
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === 'rankings' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {RANKING_SPORTS.map((s) => (
              <Button
                key={s.id}
                size="sm"
                variant={rankingSportId === s.id ? 'primary' : 'outline'}
                disabled={rankingsLoading}
                onClick={() => {
                  setRankingSportId(s.id);
                  void loadRankings(s.id);
                }}
              >
                {s.name}
              </Button>
            ))}
          </div>

          {rankingsLoading ? (
            <Card><CardContent className="grid min-h-32 place-items-center p-6"><Spinner label="Loading rankings" /></CardContent></Card>
          ) : errors.rankings ? (
            <Card><CardContent className="p-5 text-sm text-amber-800">{errors.rankings}</CardContent></Card>
          ) : rankings.length === 0 ? (
            <Card><CardContent className="p-6"><EmptyState title="No rankings for this sport yet" description="Player standings will appear once matches are recorded for this season." /></CardContent></Card>
          ) : (
            <Card>
              <CardContent className="divide-y divide-[var(--border)] p-4">
                {rankings.map((r, idx) => (
                  <div key={String(r.id ?? idx)} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div className="flex items-center gap-3">
                      <span className="w-7 text-center font-bold text-[var(--primary)]">#{textOf(r, 'rankPosition', 'rank') === '—' ? idx + 1 : textOf(r, 'rankPosition', 'rank')}</span>
                      <span className="font-medium">{textOf(r, 'playerName', 'userName', 'name')}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[var(--muted-foreground)]">
                      <span>{textOf(r, 'points', 'ratingPoints')} pts</span>
                      <span>W {textOf(r, 'wins')} / L {textOf(r, 'losses')}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      ) : null}

      {!loading && tab === 'profile' ? (
        errors.profile ? (
          <Card><CardContent className="p-5 text-sm text-amber-800">{errors.profile}</CardContent></Card>
        ) : !profile ? (
          <Card><CardContent className="p-6"><EmptyState title="Player profile not ready yet" description="Join a community tournament or training session to start building your stats and badges." /></CardContent></Card>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Matches played" value={String(profile.totalMatches)} />
              <StatCard label="Trophies" value={String(profile.totalTrophies)} />
              <StatCard label="Community rating" value={String(profile.communityRating)} />
            </div>
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-semibold">Sport statistics</h2>
                {profile.sportStats.length ? (
                  profile.sportStats.map((stat) => (
                    <div className="border-t border-[var(--border)] pt-3 text-sm" key={stat.sport}>
                      <strong>{stat.sport}</strong>
                      <p className="text-[var(--muted-foreground)]">
                        {stat.matchesPlayed} matches · {stat.wins} wins · {stat.losses} losses · {stat.draws} draws
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-[var(--muted-foreground)]">No sport statistics recorded yet.</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-semibold">Badges ({earnedBadges.length})</h2>
                {earnedBadges.length ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {earnedBadges.map((badge) => (
                      <div className="rounded-lg border border-[var(--border)] p-3" key={badge.id}>
                        <strong className="text-sm">{badge.name}</strong>
                        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{badge.description}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--muted-foreground)]">No badges earned yet.</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-semibold">Recent matches</h2>
                {profile.recentMatches.length ? (
                  profile.recentMatches.map((match) => (
                    <div className="border-t border-[var(--border)] pt-3 text-sm" key={match.matchId}>
                      {match.sport} · {match.result} · {match.date}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-[var(--muted-foreground)]">No recent matches yet.</p>
                )}
              </CardContent>
            </Card>
          </div>
        )
      ) : null}

      {!loading && tab === 'live' ? (
        errors.live ? (
          <Card><CardContent className="p-5 text-sm text-amber-800">{errors.live}</CardContent></Card>
        ) : live.length === 0 ? (
          <Card><CardContent className="p-6"><EmptyState title="No live matches right now" description="When a community match starts broadcasting, you can watch it here." /></CardContent></Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {live.map((stream) => (
              <Card key={stream.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-semibold">{stream.title}</h2>
                    <Badge variant="danger">Live</Badge>
                  </div>
                  <Button size="sm" onClick={() => setWatchingStream(stream)}>Watch stream</Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
