import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from '../../lib/loadProblems';
import { LoadProblemsBanner } from '../../components/LoadProblemsBanner';

const ext = createPortalModulesApi(api);
type HealthTab = 'doctors' | 'labs-pharmacy' | 'healthguard' | 'sos';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** A doctor is booked for one of the times they offer. */
function DoctorBooking({ doctor, busy, onBook }: { doctor: PortalRecord; busy: boolean; onBook: (payload: PortalRecord) => void }) {
  const slots = (Array.isArray(doctor.slots) ? doctor.slots : []) as Array<{ date?: string; startTime?: string }>;
  const modes = (Array.isArray(doctor.consultationModes) ? doctor.consultationModes : []) as string[];
  const [slotIndex, setSlotIndex] = useState('');
  if (slots.length === 0) return <span className="text-xs text-slate-500">No free times</span>;
  const slot = slotIndex === '' ? undefined : slots[Number(slotIndex)];
  return (
    <div className="flex items-center gap-2">
      <select aria-label={`Time with ${textOf(doctor, 'name')}`} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={slotIndex} onChange={(e) => setSlotIndex(e.target.value)}>
        <option value="">Choose a time</option>
        {slots.map((s, idx) => <option key={`${s.date}-${s.startTime}`} value={String(idx)}>{s.date} {String(s.startTime ?? '').slice(0, 5)}</option>)}
      </select>
      <Button size="sm" disabled={busy || !slot} onClick={() => slot && onBook({ doctorId: doctor.id, slotDate: slot.date, slotStartTime: slot.startTime, mode: modes[0] ?? 'IN_PERSON' })}>Book</Button>
    </div>
  );
}

export default function ResidentHealthSafetyPage() {
  const [tab, setTab] = useState<HealthTab>('doctors');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const [doctors, setDoctors] = useState<PortalRecord[]>([]);
  const [camps, setCamps] = useState<PortalRecord[]>([]);
  const [appointments, setAppointments] = useState<PortalRecord[]>([]);
  const [labBookings, setLabBookings] = useState<PortalRecord[]>([]);
  const [pharmacyOrders, setPharmacyOrders] = useState<PortalRecord[]>([]);
  const [familyPatients, setFamilyPatients] = useState<PortalRecord[]>([]);
  const [hgProfile, setHgProfile] = useState<PortalRecord>({});
  const [hgContacts, setHgContacts] = useState<PortalRecord[]>([]);
  const [sosList, setSosList] = useState<PortalRecord[]>([]);

  const [labPackages, setLabPackages] = useState<PortalRecord[]>([]);
  const [labPackageId, setLabPackageId] = useState('');
  const [labDate, setLabDate] = useState('');
  const [labSlot, setLabSlot] = useState('07:00-09:00');
  const [labAddress, setLabAddress] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [sosReason, setSosReason] = useState('Medical Assistance Required');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listDoctors(),
        ext.listUpcomingHealthCamps(),
        ext.listMyAppointments(),
        ext.listMyLabHomeCollections(),
        ext.listMyPharmacyOrders(),
        ext.listFamilyPatients(),
        ext.getHealthGuardProfile(),
        ext.listHealthGuardContacts(),
        ext.listMySosAlerts(),
        api.get<PortalRecord[]>('/health/labs/packages'),
      ]);
      setProblems(
        findLoadProblems(
          ['doctors', 'health camps', 'appointments', 'lab collections', 'pharmacy orders', 'family profiles', 'HealthGuard profile', 'emergency contacts', 'SOS alerts', 'lab packages'],
          res,
        ),
      );
      if (res[0].status === 'fulfilled') setDoctors(res[0].value);
      if (res[1].status === 'fulfilled') setCamps(res[1].value);
      if (res[2].status === 'fulfilled') setAppointments(res[2].value);
      if (res[3].status === 'fulfilled') setLabBookings(res[3].value);
      if (res[4].status === 'fulfilled') setPharmacyOrders(res[4].value);
      if (res[5].status === 'fulfilled') setFamilyPatients(res[5].value);
      if (res[6].status === 'fulfilled') setHgProfile(res[6].value);
      if (res[7].status === 'fulfilled') setHgContacts(res[7].value);
      if (res[8].status === 'fulfilled') setSosList(res[8].value);
      if (res[9].status === 'fulfilled') setLabPackages(Array.isArray(res[9].value) ? res[9].value : []);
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
        title="Health Care, HealthGuard & Emergency SOS"
        description="Consult verified doctors, book home lab sample collections, view pharmacy orders, manage HealthGuard ICE contacts, and trigger emergency SOS."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['doctors', 'Doctors & Appointments'],
            ['labs-pharmacy', 'Labs & Pharmacy'],
            ['healthguard', 'HealthGuard Medical ID'],
            ['sos', 'Ambulance & SOS'],
          ] as Array<[HealthTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading health & safety desk" /></div> : null}

      {!loading && tab === 'doctors' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Verified Community Doctors</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {doctors.length === 0 ? <EmptyState title="No doctors listed" description="Available clinicians appear here." /> : doctors.map((d, idx) => (
                <div key={String(d.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-semibold">{textOf(d, 'name', 'fullName')}</p><p className="text-xs text-slate-500">{textOf(d, 'specialty', 'specialization')} · Fee INR {textOf(d, 'consultationFee')}</p></div>
                  <DoctorBooking doctor={d} busy={busy} onBook={(payload) => void runAction('Appointment requested.', () => ext.bookAppointment(payload))} />
                </div>
              ))}
              {camps.length > 0 && <p className="text-xs text-slate-600">Upcoming Health Camps: {camps.length}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>My Appointments</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {appointments.length === 0 ? <EmptyState title="No scheduled visits" description="Booked consultations show here." /> : appointments.map((a, idx) => (
                <div key={String(a.appointmentUuid ?? a.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-medium">{textOf(a, 'doctorName', 'specialty')}</p><p className="text-xs text-slate-500">{textOf(a, 'slotDate')} {textOf(a, 'slotStartTime').slice(0, 5)}</p></div>
                  <div className="flex items-center gap-2">
                    <Badge>{textOf(a, 'status')}</Badge>
                    {a.appointmentUuid && ['REQUESTED', 'CONFIRMED'].includes(String(a.status)) ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Appointment cancelled.', () => ext.cancelAppointment(String(a.appointmentUuid)))}>Cancel</Button> : null}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'labs-pharmacy' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Lab Home Sample Collection</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {labPackages.length === 0 ? <EmptyState title="No lab packages yet" description="Tests from verified lab partners in your society appear here." /> : (
                <div className="flex flex-wrap gap-2">
                  <select aria-label="Test package" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={labPackageId} onChange={(e) => setLabPackageId(e.target.value)}>
                    <option value="">Choose a test package</option>
                    {labPackages.map((pkg) => <option key={String(pkg.id)} value={String(pkg.id)}>{textOf(pkg, 'name')} (INR {textOf(pkg, 'price')})</option>)}
                  </select>
                  <Input type="date" aria-label="Collection date" min={today()} value={labDate} onChange={(e) => setLabDate(e.target.value)} className="max-w-44" />
                  <select aria-label="Collection time" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={labSlot} onChange={(e) => setLabSlot(e.target.value)}>
                    {['07:00-09:00', '09:00-11:00', '11:00-13:00'].map((slot) => <option key={slot} value={slot}>{slot}</option>)}
                  </select>
                  <Input placeholder="Address for the visit" value={labAddress} onChange={(e) => setLabAddress(e.target.value)} />
                  <Button disabled={busy || !labPackageId || !labDate || !labAddress.trim()} onClick={() => void runAction('Home collection booked.', async () => {
                    await ext.bookLabHomeCollection({ packageId: labPackageId, collectionDate: labDate, collectionSlot: labSlot, address: labAddress.trim() });
                    setLabPackageId('');
                    setLabDate('');
                  })}>Book Home Visit</Button>
                </div>
              )}
              {labBookings.map((b, idx) => (
                <div key={String(b.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(b, 'packageName')}</span>
                  <Badge>{textOf(b, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Pharmacy Orders & Family Profiles</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <p className="text-xs text-slate-500">Family Patient Records: {familyPatients.length}</p>
              {pharmacyOrders.length === 0 ? <EmptyState title="No pharmacy orders" description="Medicine delivery orders show here." /> : pharmacyOrders.map((o, idx) => (
                <div key={String(o.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>Order #{textOf(o, 'id', 'orderNumber')}</span>
                  <Badge>{textOf(o, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'healthguard' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>HealthGuard Medical Profile</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>Blood Group: <strong>{textOf(hgProfile, 'bloodGroup')}</strong></p>
              <p>Allergies: <strong>{textOf(hgProfile, 'allergies')}</strong></p>
              <p>Chronic Conditions: <strong>{textOf(hgProfile, 'conditions', 'medicalConditions')}</strong></p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Emergency ICE Contacts</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Contact name" value={contactName} onChange={(e) => setContactName(e.target.value)} />
                <Input placeholder="Phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
                <Button disabled={busy || !contactName.trim()} onClick={() => void runAction('Emergency contact added.', async () => {
                  await ext.addHealthGuardContact({ name: contactName.trim(), phone: contactPhone.trim() });
                  setContactName(''); setContactPhone('');
                })}>Add Contact</Button>
              </div>
              {hgContacts.map((c, idx) => (
                <div key={String(c.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(c, 'name')}</span>
                  <span className="text-xs text-slate-500">{textOf(c, 'phone')}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'sos' && (
        <Card>
          <CardHeader><CardTitle>Emergency Dispatch & Ambulance</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <Input placeholder="Emergency note" value={sosReason} onChange={(e) => setSosReason(e.target.value)} className="max-w-md" />
              <Button variant="danger" disabled={busy} onClick={() => void runAction('Emergency SOS alert sent to security and responders.', () => ext.triggerSosAlert({ emergencyType: 'MEDICAL', notes: sosReason }))}>Trigger SOS</Button>
              <Button variant="outline" disabled={busy} onClick={() => void runAction('Ambulance dispatch requested.', () => ext.bookAmbulance({ emergencyNote: sosReason }))}>Request Ambulance</Button>
            </div>
            {sosList.map((s, idx) => (
              <div key={String(s.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                <span>{textOf(s, 'emergencyType', 'notes')}</span>
                <Badge variant="danger">{textOf(s, 'status')}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
