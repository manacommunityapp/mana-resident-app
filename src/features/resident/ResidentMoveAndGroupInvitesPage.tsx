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
  Select,
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from '../../lib/loadProblems';
import { LoadProblemsBanner } from '../../components/LoadProblemsBanner';

export type MoveGroupTab = 'move-requests' | 'group-invites';

type AnyRec = Record<string, unknown>;

function asList(value: unknown): AnyRec[] {
  if (Array.isArray(value)) return value as AnyRec[];
  if (value && typeof value === 'object') {
    const obj = value as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

export default function ResidentMoveAndGroupInvitesPage({
  initialTab = 'move-requests',
}: {
  initialTab?: MoveGroupTab;
}) {
  const [tab, setTab] = useState<MoveGroupTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const [moves, setMoves] = useState<AnyRec[]>([]);
  const [invites, setInvites] = useState<AnyRec[]>([]);

  // Move request form
  const [flatNumber, setFlatNumber] = useState('');
  const [moveType, setMoveType] = useState<'MOVE_IN' | 'MOVE_OUT'>('MOVE_IN');
  const [plannedDate, setPlannedDate] = useState('');
  const [plannedTime, setPlannedTime] = useState('10:00');
  const [moversCompany, setMoversCompany] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  // Group invite form
  const [inviteTitle, setInviteTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [selectedInviteId, setSelectedInviteId] = useState<number | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestVehicle, setGuestVehicle] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mvRes, invRes] = await Promise.allSettled([
        api.get<unknown>('/move-requests/my'),
        api.get<unknown>('/visitors/group-invites'),
      ]);
      setProblems(findLoadProblems(['move requests', 'group invites'], [mvRes, invRes]));
      setMoves(mvRes.status === 'fulfilled' ? asList(mvRes.value) : []);
      const invList = invRes.status === 'fulfilled' ? asList(invRes.value) : [];
      setInvites(invList);
      if (invList.length > 0) {
        const firstId = typeof invList[0].id === 'number' ? invList[0].id : null;
        setSelectedInviteId((prev) => (prev && invList.some((i) => i.id === prev) ? prev : firstId));
      } else {
        setSelectedInviteId(null);
      }
    } finally {
      setLoading(false);
    }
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
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed.' });
    } finally {
      setBusy(false);
    }
  }

  const submitMove = (e: FormEvent) => {
    e.preventDefault();
    if (!flatNumber.trim() || !plannedDate) return;
    void runAction('Move request submitted.', async () => {
      await api.post('/move-requests', {
        flatNumber: flatNumber.trim(),
        moveType,
        plannedDate,
        plannedTime: plannedTime || undefined,
        moversCompany: moversCompany.trim() || undefined,
        vehicleNumber: vehicleNumber.trim() || undefined,
        contactNumber: contactNumber.trim() || undefined,
      });
      setFlatNumber('');
      setMoversCompany('');
      setVehicleNumber('');
      setContactNumber('');
    });
  };

  const createInvite = (e: FormEvent) => {
    e.preventDefault();
    if (!inviteTitle.trim() || !eventDate) return;
    void runAction('Group invite created.', async () => {
      await api.post('/visitors/group-invites', {
        title: inviteTitle.trim(),
        eventDate,
        guests: [],
      });
      setInviteTitle('');
    });
  };

  const addGuest = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedInviteId || !guestName.trim()) return;
    void runAction('Guest added to invite.', async () => {
      await api.post(`/visitors/group-invites/${selectedInviteId}/guests`, {
        name: guestName.trim(),
        phone: guestPhone.trim() || undefined,
        vehicleNumber: guestVehicle.trim() || undefined,
      });
      setGuestName('');
      setGuestPhone('');
      setGuestVehicle('');
    });
  };

  const selectedInvite = invites.find((i) => i.id === selectedInviteId) ?? null;
  const selectedGuests = selectedInvite && Array.isArray(selectedInvite.guests) ? (selectedInvite.guests as AnyRec[]) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Move-In / Move-Out & Group Event Invites"
        description="Request society NOC approval for shifting flats, or generate a single gate pass code for party and family gatherings."
      />

      {notice && (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      )}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My Move Requests" value={moves.length} />
        <StatCard label="NOCs Issued" value={moves.filter((m) => Boolean(m.nocIssued)).length} />
        <StatCard label="Group Invites" value={invites.length} />
        <StatCard label="Guests in Selected Invite" value={selectedGuests.length} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant={tab === 'move-requests' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('move-requests')}>
          Move-In / Move-Out
        </Button>
        <Button variant={tab === 'group-invites' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('group-invites')}>
          Group Event Invites
        </Button>
      </div>

      {loading ? (
        <div className="grid min-h-40 place-items-center">
          <Spinner label="Loading requests and invites" />
        </div>
      ) : null}

      {!loading && tab === 'move-requests' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>New Move-In / Move-Out Request</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={submitMove} className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input placeholder="Flat number (e.g. A-402)" value={flatNumber} onChange={(e) => setFlatNumber(e.target.value)} required />
                  <Select value={moveType} onChange={(e) => setMoveType(e.target.value as 'MOVE_IN' | 'MOVE_OUT')}>
                    <option value="MOVE_IN">Move In</option>
                    <option value="MOVE_OUT">Move Out</option>
                  </Select>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input type="date" value={plannedDate} onChange={(e) => setPlannedDate(e.target.value)} required />
                  <Input type="time" value={plannedTime} onChange={(e) => setPlannedTime(e.target.value)} />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input placeholder="Movers company (optional)" value={moversCompany} onChange={(e) => setMoversCompany(e.target.value)} />
                  <Input placeholder="Truck / vehicle number" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Input placeholder="Contact number" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} />
                  <Button type="submit" disabled={busy}>Submit Request</Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>My Move Requests ({moves.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {moves.length === 0 ? (
                <EmptyState title="No move requests yet" description="Your move-in / move-out applications and NOC status appear here." />
              ) : (
                moves.map((m, idx) => (
                  <div key={String(m.id ?? idx)} className="space-y-1 rounded-lg border p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>{textOf(m, 'moveType')} · Flat {textOf(m, 'flatNumber')}</strong>
                      <div className="flex items-center gap-2">
                        <Badge variant={m.status === 'APPROVED' ? 'success' : 'default'}>{textOf(m, 'status')}</Badge>
                        {m.nocIssued ? <Badge variant="success">NOC Issued</Badge> : null}
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">
                      Planned: {textOf(m, 'plannedDate')} {m.plannedTime ? `at ${textOf(m, 'plannedTime')}` : ''}
                      {m.vehicleNumber ? ` · Vehicle: ${textOf(m, 'vehicleNumber')}` : ''}
                    </p>
                    {m.reviewNotes ? <p className="text-xs text-slate-600">Notes: {textOf(m, 'reviewNotes')}</p> : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'group-invites' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Create Group Gate Invite</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={createInvite} className="grid gap-2 sm:grid-cols-3">
                <Input placeholder="Event title (e.g. Birthday Dinner)" value={inviteTitle} onChange={(e) => setInviteTitle(e.target.value)} required />
                <Input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
                <Button type="submit" disabled={busy}>Create Invite</Button>
              </form>
              {invites.length === 0 ? (
                <EmptyState title="No group invites yet" description="Create one invite code to share with multiple guests for smooth gate entry." />
              ) : (
                invites.map((inv, idx) => {
                  const iid = typeof inv.id === 'number' ? inv.id : null;
                  const active = iid !== null && iid === selectedInviteId;
                  const count = Array.isArray(inv.guests) ? inv.guests.length : 0;
                  return (
                    <div
                      key={String(inv.id ?? idx)}
                      className={`cursor-pointer rounded-lg border p-3 text-sm ${active ? 'border-emerald-700 bg-emerald-50/40' : ''}`}
                      onClick={() => { if (iid) setSelectedInviteId(iid); }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong>{textOf(inv, 'title')}</strong>
                        <Badge variant={inv.status === 'ACTIVE' ? 'success' : 'default'}>{textOf(inv, 'status')}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Pass Code: <strong className="tracking-wider">{textOf(inv, 'passCode')}</strong> · {textOf(inv, 'eventDate')} · {count} guest(s)
                      </p>
                      {iid && inv.status === 'ACTIVE' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="mt-2"
                          disabled={busy}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            void runAction('Group invite cancelled.', () => api.delete(`/visitors/group-invites/${iid}`));
                          }}
                        >
                          Cancel Invite
                        </Button>
                      ) : null}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Guest List {selectedInvite ? `· ${textOf(selectedInvite, 'title')}` : ''}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!selectedInviteId ? (
                <EmptyState title="Select a group invite" description="Choose an invite on the left to add or review guests." />
              ) : (
                <>
                  <form onSubmit={addGuest} className="grid gap-2 sm:grid-cols-3">
                    <Input placeholder="Guest name" value={guestName} onChange={(e) => setGuestName(e.target.value)} required />
                    <Input placeholder="Phone (optional)" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
                    <div className="flex gap-2">
                      <Input placeholder="Vehicle" value={guestVehicle} onChange={(e) => setGuestVehicle(e.target.value)} />
                      <Button type="submit" disabled={busy}>Add</Button>
                    </div>
                  </form>
                  {selectedGuests.length === 0 ? (
                    <p className="text-sm text-slate-500">No guests added yet.</p>
                  ) : (
                    selectedGuests.map((g, idx) => (
                      <div key={String(g.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                        <div>
                          <p className="font-semibold">{textOf(g, 'name')}</p>
                          <p className="text-xs text-slate-500">{textOf(g, 'phone')} · {textOf(g, 'vehicleNumber')}</p>
                        </div>
                        <Badge variant={g.isCheckedIn ? 'success' : 'default'}>
                          {g.isCheckedIn ? 'Checked in' : 'Expected'}
                        </Badge>
                      </div>
                    ))
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
