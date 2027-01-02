import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from '../../lib/loadProblems';
import { LoadProblemsBanner } from '../../components/LoadProblemsBanner';

const ext = createPortalModulesApi(api);
type HhTab = 'unit-vehicles' | 'daily-help';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function ResidentHouseholdDailyHelpPage({ initialTab = 'unit-vehicles' }: { initialTab?: HhTab }) {
  const [tab, setTab] = useState<HhTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const [household, setHousehold] = useState<PortalRecord>({});
  const [vehicles, setVehicles] = useState<PortalRecord[]>([]);
  const [myStaff, setMyStaff] = useState<PortalRecord[]>([]);
  const [attendance, setAttendance] = useState<PortalRecord[]>([]);

  const [plate, setPlate] = useState('');
  const [vehicleType, setVehicleType] = useState('CAR');

  useEffect(() => { setTab(initialTab); }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.getMyHousehold(),
        ext.listHouseholdVehicles(),
        ext.listMyHouseholdStaff(),
        ext.getDailyHelpAttendanceHistory(),
      ]);
      setProblems(findLoadProblems(['household', 'vehicles', 'daily help', 'attendance logs'], res));
      if (res[0].status === 'fulfilled') setHousehold(res[0].value);
      if (res[1].status === 'fulfilled') setVehicles(res[1].value);
      if (res[2].status === 'fulfilled') setMyStaff(res[2].value);
      if (res[3].status === 'fulfilled') setAttendance(res[3].value);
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Household Vehicles & Daily Help Attendance"
        description="Manage flat vehicles and ANPR stickers, view gate check-in/out logs for linked domestic help, and settle monthly staff salaries."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="My Unit" value={textOf(household, 'flatNumber', 'unitNumber')} />
        <StatCard label="Registered Vehicles" value={vehicles.length} />
        <StatCard label="Linked Daily Help" value={myStaff.length} />
        <StatCard label="Gate Logs" value={attendance.length} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant={tab === 'unit-vehicles' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('unit-vehicles')}>Unit & Vehicles</Button>
        <Button variant={tab === 'daily-help' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('daily-help')}>Daily Help Attendance & Salary</Button>
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading household & daily help" /></div> : null}

      {!loading && tab === 'unit-vehicles' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Register Household Vehicle</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Plate number (e.g. KA01MJ1234)" value={plate} onChange={(e) => setPlate(e.target.value)} className="max-w-xs" />
              <select className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
                <option value="CAR">4-Wheeler</option>
                <option value="BIKE">2-Wheeler</option>
                <option value="EV">EV</option>
              </select>
              <Button disabled={busy || !plate.trim()} onClick={() => void runAction('Vehicle registered.', async () => {
                await ext.addHouseholdVehicle({ vehicleNumber: plate.trim().toUpperCase(), vehicleType });
                setPlate('');
              })}>Add Vehicle</Button>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {vehicles.length === 0 ? <EmptyState title="No vehicles registered" description="Add family cars or two-wheelers for ANPR gate access." /> : vehicles.map((v, idx) => (
              <Card key={String(v.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(v, 'plateNumber', 'vehicleNumber')}</p><p className="text-xs text-slate-500">{textOf(v, 'vehicleType', 'make')}</p></div>
                <Button size="sm" variant="outline" disabled={busy || v.id == null} onClick={() => v.id != null && void runAction('Vehicle removed.', () => ext.deleteHouseholdVehicle(String(v.id)))}>Remove</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'daily-help' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>My Linked Domestic Help</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {myStaff.length === 0 ? <EmptyState title="No linked household staff" description="Staff affiliated with your flat appear here." /> : myStaff.map((s, idx) => (
                <div key={String(s.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-semibold">{textOf(s, 'staffName', 'name')}</p><p className="text-xs text-slate-500">{textOf(s, 'role', 'category')}</p></div>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Salary settlement recorded.', () => ext.settleDailyHelpSalary({ staffUuid: s.staffUuid ?? s.id, amount: Number(s.monthlySalary ?? 5000) }))}>Settle Salary</Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Gate Attendance History</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {attendance.length === 0 ? <EmptyState title="No gate check-ins recorded" description="Guard-verified staff entry & exit logs appear here." /> : attendance.slice(0, 10).map((att, idx) => (
                <div key={String(att.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(att, 'staffName', 'gateName')}</span>
                  <Badge>{textOf(att, 'status', 'entryTime')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
