import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';

const ext = createPortalModulesApi(api);
type HealthTab = 'doctors' | 'labs-pharmacy' | 'healthguard' | 'sos';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function ResidentHealthSafetyPage() {
  const [tab, setTab] = useState<HealthTab>('doctors');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [doctors, setDoctors] = useState<PortalRecord[]>([]);
  const [camps, setCamps] = useState<PortalRecord[]>([]);
  const [appointments, setAppointments] = useState<PortalRecord[]>([]);
  const [labBookings, setLabBookings] = useState<PortalRecord[]>([]);
  const [pharmacyOrders, setPharmacyOrders] = useState<PortalRecord[]>([]);
  const [familyPatients, setFamilyPatients] = useState<PortalRecord[]>([]);
  const [hgProfile, setHgProfile] = useState<PortalRecord>({});
  const [hgContacts, setHgContacts] = useState<PortalRecord[]>([]);
  const [sosList, setSosList] = useState<PortalRecord[]>([]);

  const [labTest, setLabTest] = useState('Complete Blood Count');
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
      ]);
      if (res[0].status === 'fulfilled') setDoctors(res[0].value);
      if (res[1].status === 'fulfilled') setCamps(res[1].value);
      if (res[2].status === 'fulfilled') setAppointments(res[2].value);
      if (res[3].status === 'fulfilled') setLabBookings(res[3].value);
      if (res[4].status === 'fulfilled') setPharmacyOrders(res[4].value);
      if (res[5].status === 'fulfilled') setFamilyPatients(res[5].value);
      if (res[6].status === 'fulfilled') setHgProfile(res[6].value);
      if (res[7].status === 'fulfilled') setHgContacts(res[7].value);
      if (res[8].status === 'fulfilled') setSosList(res[8].value);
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
                  <div><p className="font-semibold">{textOf(d, 'name', 'fullName')}</p><p className="text-xs text-slate-500">{textOf(d, 'specialization', 'specialty')} · Fee INR {textOf(d, 'consultationFee')}</p></div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('Appointment booked.', () => ext.bookAppointment({ doctorId: d.id, consultationType: 'IN_PERSON' }))}>Book Slot</Button>
                </div>
              ))}
              {camps.length > 0 && <p className="text-xs text-slate-600">Upcoming Health Camps: {camps.length}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>My Appointments</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {appointments.length === 0 ? <EmptyState title="No scheduled visits" description="Booked consultations show here." /> : appointments.map((a, idx) => (
                <div key={String(a.uuid ?? a.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-medium">{textOf(a, 'doctorName', 'specialization')}</p><p className="text-xs text-slate-500">{textOf(a, 'scheduledAt', 'appointmentDate')}</p></div>
                  <div className="flex items-center gap-2">
                    <Badge>{textOf(a, 'status')}</Badge>
                    {a.uuid ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Appointment cancelled.', () => ext.cancelAppointment(String(a.uuid)))}>Cancel</Button> : null}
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
              <div className="flex gap-2">
                <Input placeholder="Test package name" value={labTest} onChange={(e) => setLabTest(e.target.value)} />
                <Button disabled={busy || !labTest.trim()} onClick={() => void runAction('Home collection booked.', () => ext.bookLabHomeCollection({ testName: labTest.trim() }))}>Book Home Visit</Button>
              </div>
              {labBookings.map((b, idx) => (
                <div key={String(b.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(b, 'testName', 'packageName')}</span>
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
              <Button variant="danger" disabled={busy} onClick={() => void runAction('Emergency SOS alert sent to security and responders.', () => ext.triggerSosAlert({ type: 'MEDICAL', description: sosReason }))}>Trigger SOS</Button>
              <Button variant="outline" disabled={busy} onClick={() => void runAction('Ambulance dispatch requested.', () => ext.bookAmbulance({ emergencyNote: sosReason }))}>Request Ambulance</Button>
            </div>
            {sosList.map((s, idx) => (
              <div key={String(s.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                <span>{textOf(s, 'type', 'description')}</span>
                <Badge variant="danger">{textOf(s, 'status')}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
