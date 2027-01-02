import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { unavailableReason } from '../../lib/availability';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from '../../lib/loadProblems';
import { LoadProblemsBanner } from '../../components/LoadProblemsBanner';
import { localDate } from '../../lib/localDate';

const ext = createPortalModulesApi(api);

export type VisitorsAccessTab = 'visitors' | 'whitelist' | 'parcels-vehicles' | 'child-safety' | 'events-amenity';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

function badgeVariantForStatus(status: string): 'success' | 'warning' | 'danger' | 'primary' | 'outline' {
  const s = status.toUpperCase();
  if (s.includes('APPROV') || s.includes('CHECKED_IN') || s.includes('ACTIVE') || s.includes('DELIVERED')) return 'success';
  if (s.includes('PENDING') || s.includes('WAIT') || s.includes('EXPECTED')) return 'warning';
  if (s.includes('REJECT') || s.includes('DENI') || s.includes('CANCEL') || s.includes('REVOK')) return 'danger';
  if (s.includes('INVIT') || s.includes('PASS')) return 'primary';
  return 'outline';
}

export default function ResidentVisitorsAccessPage({
  communityId,
  initialTab = 'visitors',
  canViewChildExitDashboard = false,
}: {
  communityId?: number;
  initialTab?: VisitorsAccessTab;
  canViewChildExitDashboard?: boolean;
}) {
  const [tab, setTab] = useState<VisitorsAccessTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [myVisitors, setMyVisitors] = useState<PortalRecord[]>([]);
  const [pendingVisitors, setPendingVisitors] = useState<PortalRecord[]>([]);
  const [whitelist, setWhitelist] = useState<PortalRecord[]>([]);
  const [parcels, setParcels] = useState<PortalRecord[]>([]);
  const [vehicleHistory, setVehicleHistory] = useState<PortalRecord[]>([]);
  const [visitorPasses, setVisitorPasses] = useState<PortalRecord[]>([]);
  const [childExit, setChildExit] = useState<PortalRecord>({});
  const [amenityInvites, setAmenityInvites] = useState<PortalRecord[]>([]);
  const [eventsDash, setEventsDash] = useState<PortalRecord>({});
  const [passesSummary, setPassesSummary] = useState<PortalRecord>({});

  const [visitorsError, setVisitorsError] = useState<string | null>(null);
  const [passesError, setPassesError] = useState<string | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorPurpose, setVisitorPurpose] = useState('Guest Visit');
  const [wlName, setWlName] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [plateNo, setPlateNo] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listMyVisitors(),
        ext.listPendingVisitors(),
        ext.listWhitelist(),
        ext.listParcels(),
        ext.listVehicleHistory(),
        communityId
          ? api.get<PortalRecord[]>(`/vehicles/visitor-passes?communityId=${encodeURIComponent(String(communityId))}`)
          : Promise.reject(new Error('Community context is required to load visitor vehicle passes.')),
        canViewChildExitDashboard ? ext.getChildExitDashboard() : Promise.resolve({ requests: [] }),
        ext.listMyAmenityInvites(),
        ext.getResidentEventsDashboard(),
        ext.getResidentPassesSummary(),
      ]);
      if (res[0].status === 'fulfilled') {
        setMyVisitors(res[0].value);
        setVisitorsError(null);
      } else {
        setMyVisitors([]);
        setVisitorsError(unavailableReason(res[0].reason, 'Visitors'));
      }
      if (res[1].status === 'fulfilled') setPendingVisitors(res[1].value);
      else setPendingVisitors([]);
      if (res[2].status === 'fulfilled') setWhitelist(res[2].value);
      else setWhitelist([]);
      if (res[3].status === 'fulfilled') setParcels(res[3].value);
      if (res[4].status === 'fulfilled') setVehicleHistory(res[4].value);
      if (res[5].status === 'fulfilled') {
        setVisitorPasses(Array.isArray(res[5].value) ? res[5].value : []);
        setPassesError(null);
      } else {
        setVisitorPasses([]);
        setPassesError(unavailableReason(res[5].reason, 'Visitor vehicle passes'));
      }
      if (res[6].status === 'fulfilled') setChildExit(res[6].value);
      if (res[7].status === 'fulfilled') setAmenityInvites(res[7].value);
      if (res[8].status === 'fulfilled') setEventsDash(res[8].value);
      if (res[9].status === 'fulfilled') setPassesSummary(res[9].value);
      setProblems(
        findLoadProblems(
          ['pending visitors', 'whitelist', 'parcels', 'vehicle history', ...(canViewChildExitDashboard ? ['child exit requests'] : []), 'amenity invites', 'events dashboard', 'passes summary'],
          [res[1], res[2], res[3], res[4], ...(canViewChildExitDashboard ? [res[6]] : []), res[7], res[8], res[9]],
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [canViewChildExitDashboard, communityId]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(message: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: message });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Action failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handlePreApprove(e: FormEvent) {
    e.preventDefault();
    if (!visitorName.trim()) return;
    await runAction('Visitor pre-approval created with gate passcode.', async () => {
      await ext.preApproveVisitor({ visitorName: visitorName.trim(), visitorPhone: visitorPhone.trim(), purpose: visitorPurpose.trim() });
      setVisitorName('');
      setVisitorPhone('');
    });
  }

  const exitRequests = Array.isArray(childExit.requests) ? (childExit.requests as PortalRecord[]) : Array.isArray(childExit.pendingRequests) ? (childExit.pendingRequests as PortalRecord[]) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visitors, Parcels, Gate Passes & Child Exit"
        description="Pre-approve guests, manage trusted whitelist, track deliveries, issue vehicle passes, and respond to child exit and amenity invites."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3" role="tablist" aria-label="Visitors and access sections">
        {(
          [
            ['visitors', 'Visitors & Approvals', pendingVisitors.length],
            ['whitelist', 'Whitelist', whitelist.length],
            ['parcels-vehicles', 'Parcels & Vehicle Passes', parcels.length + visitorPasses.length],
            ['child-safety', 'Child Exit Security', exitRequests.length],
            ['events-amenity', 'Amenity Invites & Passes', amenityInvites.length],
          ] as Array<[VisitorsAccessTab, string, number]>
        ).map(([id, label, count]) => (
          <Button
            key={id}
            role="tab"
            aria-selected={tab === id}
            variant={tab === id ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab(id)}
          >
            <span>{label}</span>
            {count > 0 ? <Badge variant={tab === id ? 'outline' : 'primary'} className={tab === id ? 'border-white/30 bg-white/20 text-white' : ''}>{count}</Badge> : null}
          </Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading security & access hub" /></div> : null}

      {!loading && tab === 'visitors' && (
        visitorsError ? (
          <Card><CardContent className="p-6"><EmptyState title="Visitors module unavailable" description={visitorsError} /></CardContent></Card>
        ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Pre-Approve Visitor</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-3 md:grid-cols-4" onSubmit={handlePreApprove}>
                <Input placeholder="Visitor full name" value={visitorName} onChange={(e) => setVisitorName(e.target.value)} required />
                <Input placeholder="Mobile number" value={visitorPhone} onChange={(e) => setVisitorPhone(e.target.value)} />
                <Input placeholder="Purpose" value={visitorPurpose} onChange={(e) => setVisitorPurpose(e.target.value)} />
                <Button type="submit" disabled={busy}>Generate Gate Pass</Button>
              </form>
            </CardContent>
          </Card>

          {pendingVisitors.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Waiting at Gate ({pendingVisitors.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {pendingVisitors.map((v, idx) => {
                  const id = v.id != null ? String(v.id) : null;
                  return (
                    <div key={id ?? `pv-${idx}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                      <div>
                        <p className="font-semibold">{textOf(v, 'name', 'visitorName')}</p>
                        <p className="text-xs text-slate-500">{textOf(v, 'phone', 'purpose')}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" disabled={busy || !id} onClick={() => id && void runAction('Visitor approved.', () => ext.approveVisitor(id))}>Approve</Button>
                        <Button size="sm" variant="outline" disabled={busy || !id} onClick={() => id && void runAction('Visitor rejected.', () => ext.rejectVisitor(id))}>Reject</Button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>Recent &amp; Pre-Approved Visitors</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {myVisitors.length === 0 ? <EmptyState title="No visitor records" description="Pre-approved and gate-logged visitors will appear here." /> : myVisitors.map((v, idx) => {
                const status = textOf(v, 'status');
                return (
                  <div key={String(v.id ?? idx)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5 text-sm">
                    <div>
                      <p className="font-semibold text-[var(--foreground)]">{textOf(v, 'name', 'visitorName')}</p>
                      <p className="mt-0.5 font-mono text-xs text-[var(--muted-foreground)] tabular-nums">OTP/Code: {textOf(v, 'passCode', 'otp', 'purpose')}</p>
                    </div>
                    <Badge variant={badgeVariantForStatus(status)}>{status}</Badge>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
        )
      )}

      {!loading && tab === 'whitelist' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Add Trusted Guest / Help to Whitelist</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Person name" value={wlName} onChange={(e) => setWlName(e.target.value)} className="max-w-xs" />
              <Input placeholder="Phone number" value={wlPhone} onChange={(e) => setWlPhone(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !wlName.trim()} onClick={() => void runAction('Added to whitelist.', async () => {
                await ext.addWhitelist({ name: wlName.trim(), phone: wlPhone.trim() });
                setWlName(''); setWlPhone('');
              })}>Add to Whitelist</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {whitelist.length === 0 ? <EmptyState title="Whitelist is empty" description="Frequent family & staff guests added here bypass approval friction." /> : whitelist.map((w, idx) => {
              const id = w.id != null ? String(w.id) : null;
              return (
                <Card key={id ?? `wl-${idx}`}><CardContent className="flex items-center justify-between p-4">
                  <div><p className="font-semibold">{textOf(w, 'name')}</p><p className="text-xs text-slate-500">{textOf(w, 'phone')}</p></div>
                  <Button size="sm" variant="outline" disabled={busy || !id} onClick={() => id && void runAction('Removed from whitelist.', () => ext.deleteWhitelist(id))}>Remove</Button>
                </CardContent></Card>
              );
            })}
          </div>
        </div>
      )}

      {!loading && tab === 'parcels-vehicles' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Parcel Locker & Gate Deliveries</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {parcels.length === 0 ? <EmptyState title="No active parcels" description="Gate parcel handoffs will appear here." /> : parcels.map((p, idx) => (
                <div key={String(p.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-medium">{textOf(p, 'carrier', 'courier', 'title')}</p><p className="text-xs text-slate-500">OTP: {textOf(p, 'otp', 'trackingCode')}</p></div>
                  <Badge>{textOf(p, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Vehicle Passes & Gate Entries</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {passesError ? (
                <NotificationBanner variant="error">{passesError}</NotificationBanner>
              ) : (
              <div className="flex gap-2">
                <Input placeholder="Plate number (e.g. TS09AB1234)" value={plateNo} onChange={(e) => setPlateNo(e.target.value)} />
                <Button size="sm" disabled={busy || !plateNo.trim()} onClick={() => void runAction('Visitor vehicle pass issued.', async () => {
                  await api.post('/vehicles/visitor-passes', {
                    plateNumber: plateNo.trim().toUpperCase(),
                    validDate: localDate(),
                  });
                  setPlateNo('');
                })}>Issue Pass</Button>
              </div>
              )}
              {visitorPasses.map((vp, idx) => (
                <div key={String(vp.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(vp, 'plateNumber', 'vehicleNumber')}</span>
                  <Button size="sm" variant="outline" disabled={busy || vp.id == null} onClick={() => vp.id != null && void runAction('Pass revoked.', () => ext.deleteVisitorVehiclePass(String(vp.id)))}>Revoke</Button>
                </div>
              ))}
              {vehicleHistory.slice(0, 5).map((vh, idx) => (
                <div key={'vh-' + String(vh.id ?? idx)} className="flex items-center justify-between rounded-lg bg-slate-50 p-2.5 text-xs">
                  <span>{textOf(vh, 'vehicleNumber', 'gateName')}</span>
                  <span>{textOf(vh, 'direction', 'timestamp')}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'child-safety' && (
        <Card>
          <CardHeader><CardTitle>Child Gate Exit Authorizations</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {exitRequests.length === 0 ? (
              <EmptyState title="No pending child exit requests" description="Live gate requests to approve child accompaniment will show up here." />
            ) : exitRequests.map((req, idx) => {
              const rawId = req.id ?? req.requestId;
              const id = rawId != null ? String(rawId) : null;
              return (
                <div key={id ?? `exit-${idx}`} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-semibold">{textOf(req, 'childName', 'studentName')}</p>
                    <p className="text-xs text-slate-500">Escort: {textOf(req, 'escortName', 'guardName')} · Gate: {textOf(req, 'gateName')}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" disabled={busy || !id} onClick={() => id && void runAction('Child exit approved.', () => ext.respondChildExit(id, { approved: true }))}>Approve</Button>
                    <Button size="sm" variant="outline" disabled={busy || !id} onClick={() => id && void runAction('Child exit denied.', () => ext.respondChildExit(id, { approved: false }))}>Deny</Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {!loading && tab === 'events-amenity' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Amenity Access Guest Invites</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {amenityInvites.length === 0 ? <EmptyState title="No amenity invites" description="Shared clubhouse & guest amenity invitations appear here." /> : amenityInvites.map((inv, idx) => {
                const id = inv.id != null ? String(inv.id) : null;
                return (
                  <div key={id ?? `inv-${idx}`} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <div><p className="font-medium">{textOf(inv, 'amenityName', 'facilityName')}</p><p className="text-xs text-slate-500">{textOf(inv, 'invitedBy', 'scheduledDate')}</p></div>
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy || !id} onClick={() => id && void runAction('Invite accepted.', () => ext.respondAmenityInvite(id, { accept: true }))}>Accept</Button>
                      <Button size="sm" variant="outline" disabled={busy || !id} onClick={() => id && void runAction('Invite declined.', () => ext.respondAmenityInvite(id, { accept: false }))}>Decline</Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Resident Event Passes & Schedule</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>Upcoming Registered Events: <strong>{textOf(eventsDash, 'upcomingCount', 'registeredCount')}</strong></p>
              <p>Active QR Event Passes: <strong>{textOf(passesSummary, 'activePasses', 'totalPasses')}</strong></p>
              <p className="text-xs text-slate-500">All QR passes, schedules, and registration status sync with the resident event engine.</p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
