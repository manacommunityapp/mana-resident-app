import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  PageHeader,
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import {
  createSportsPortalApi,
  type CommunitySportsTrainer,
  type SportsPlayerProfile,
  type SportsTournamentSummary,
  type SportsTrainerSlot,
} from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import { liveStreams, type LiveStreamSummary } from './lib/liveStreams';
import LiveStreamViewer from './LiveStreamViewer';

export type SportsTab = 'tournaments' | 'sessions' | 'trainers' | 'profile' | 'live';

const sportsApi = createSportsPortalApi(api);
const SPORTS_PORTAL_URL = 'https://sports.dev.manacommunityhub.com';

const TABS: { id: SportsTab; label: string }[] = [
  { id: 'tournaments', label: 'Tournaments' },
  { id: 'sessions', label: 'Sessions & Schedule' },
  { id: 'trainers', label: 'Trainers' },
  { id: 'profile', label: 'My Sports & Badges' },
  { id: 'live', label: 'Live Streams' },
];

export default function ResidentSportsPage({
  initialTab = 'tournaments',
  onTabChange,
}: {
  initialTab?: SportsTab;
  onTabChange?: (tab: SportsTab) => void;
}) {
  const [tab, setTab] = useState<SportsTab>(initialTab);
  const [tournaments, setTournaments] = useState<SportsTournamentSummary[]>([]);
  const [sessions, setSessions] = useState<SportsTrainerSlot[]>([]);
  const [trainers, setTrainers] = useState<CommunitySportsTrainer[]>([]);
  const [live, setLive] = useState<LiveStreamSummary[]>([]);
  const [profile, setProfile] = useState<SportsPlayerProfile | null>(null);

  const [sessionDate, setSessionDate] = useState('');
  const [sessionSport, setSessionSport] = useState('');
  const [expandedTournament, setExpandedTournament] = useState<number | null>(null);
  const [watchingStream, setWatchingStream] = useState<LiveStreamSummary | null>(null);

  const [loading, setLoading] = useState(true);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<SportsTab, string>>>({});

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const selectTab = (next: SportsTab) => {
    setTab(next);
    setWatchingStream(null);
    onTabChange?.(next);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    const nextErrors: Partial<Record<SportsTab, string>> = {};
    const [tRes, sRes, trRes, lRes, pRes] = await Promise.allSettled([
      sportsApi.getCommunityTournaments(),
      sportsApi.getCommunitySessions(sessionDate || undefined, sessionSport.trim() || undefined),
      sportsApi.getCommunityTrainers(),
      liveStreams.liveNow('match'),
      sportsApi.getMyPlayerProfile(),
    ]);
    if (tRes.status === 'fulfilled') setTournaments(tRes.value ?? []);
    else nextErrors.tournaments = tRes.reason instanceof Error ? tRes.reason.message : 'Could not load tournaments.';
    if (sRes.status === 'fulfilled') setSessions(sRes.value ?? []);
    else nextErrors.sessions = sRes.reason instanceof Error ? sRes.reason.message : 'Could not load training sessions.';
    if (trRes.status === 'fulfilled') setTrainers(trRes.value ?? []);
    else nextErrors.trainers = trRes.reason instanceof Error ? trRes.reason.message : 'Could not load trainers.';
    if (lRes.status === 'fulfilled') setLive(lRes.value ?? []);
    else nextErrors.live = lRes.reason instanceof Error ? lRes.reason.message : 'Could not load live streams.';
    if (pRes.status === 'fulfilled') setProfile(pRes.value ?? null);
    else nextErrors.profile = pRes.reason instanceof Error ? pRes.reason.message : 'Could not load player profile.';
    setErrors(nextErrors);
    setLoading(false);
  }, [sessionDate, sessionSport]);

  useEffect(() => {
    void loadAll();
    // Load initial snapshot once on mount; filter updates use refreshSessions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          description="Browse community tournaments, training sessions, coaches, live matches, and your player profile."
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}>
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tournaments" value={loading ? '…' : String(tournaments.length)} />
        <StatCard label="Open sessions" value={loading ? '…' : String(sessions.length)} />
        <StatCard label="Live matches" value={loading ? '…' : String(live.length)} />
        <StatCard label="My matches" value={loading ? '…' : profile ? String(profile.totalMatches) : '0'} />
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
        errors.tournaments ? (
          <Card><CardContent className="p-5 text-sm text-amber-800">{errors.tournaments}</CardContent></Card>
        ) : tournaments.length === 0 ? (
          <Card><CardContent className="p-6"><EmptyState title="No tournaments yet" description="Upcoming community tournaments and leagues will appear here." /></CardContent></Card>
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
        )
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
