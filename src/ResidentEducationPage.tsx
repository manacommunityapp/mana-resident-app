import { useCallback, useEffect, useState } from 'react';
import { createEducationApi, type EduRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eduApi = createEducationApi(api);
type Tab = 'parent' | 'student' | 'bus';

function textOf(row: EduRecord | null | undefined, ...keys: string[]): string {
  if (!row) return '—';
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

export default function ResidentEducationPage({ initialTab = 'parent' }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  useEffect(() => { setTab(initialTab); }, [initialTab]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [parentDashboard, setParentDashboard] = useState<EduRecord>({});
  const [children, setChildren] = useState<EduRecord[]>([]);
  const [parentInbox, setParentInbox] = useState<EduRecord[]>([]);
  const [studentDashboard, setStudentDashboard] = useState<EduRecord>({});
  const [notifications, setNotifications] = useState<EduRecord[]>([]);
  const [buses, setBuses] = useState<EduRecord[]>([]);
  const [routes, setRoutes] = useState<EduRecord[]>([]);

  const [messageText, setMessageText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        eduApi.getParentDashboard(),
        eduApi.getParentChildren(),
        eduApi.getParentInbox(),
        eduApi.getStudentDashboard(),
        eduApi.listEducationNotifications(25),
        eduApi.listSchoolBuses(),
        eduApi.listSchoolBusRoutes(),
      ]);
      if (res[0].status === 'fulfilled') setParentDashboard(res[0].value);
      if (res[1].status === 'fulfilled') setChildren(res[1].value);
      if (res[2].status === 'fulfilled') setParentInbox(res[2].value);
      if (res[3].status === 'fulfilled') setStudentDashboard(res[3].value);
      if (res[4].status === 'fulfilled') setNotifications(res[4].value);
      if (res[5].status === 'fulfilled') setBuses(res[5].value);
      if (res[6].status === 'fulfilled') setRoutes(res[6].value);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function sendMessage() {
    if (!messageText.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await eduApi.sendParentMessage({ subject: 'Resident Parent Message', body: messageText.trim() });
      setMessageText('');
      setNotice({ variant: 'success', text: 'Message sent to your school.' });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not send message.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="School, Parent & Student Portal"
        description="Track your children’s school progress, notices, teacher messages, student dashboard, and live school bus routes."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Linked Children" value={children.length} />
        <StatCard label="Unread School Notices" value={textOf(parentDashboard, 'unreadCount', 'unreadNotifications')} />
        <StatCard label="Teacher Messages" value={parentInbox.length} />
        <StatCard label="School Buses" value={buses.length} helper={`Routes: ${routes.length}`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ['parent', 'Parent Portal'],
          ['student', 'Student Portal'],
          ['bus', 'School Bus & Routes'],
        ] as Array<[Tab, string]>).map(([id, label]) => (
          <Button key={id} size="sm" variant={tab === id ? 'primary' : 'outline'} onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading school records" /></div> : null}

      {!loading && tab === 'parent' ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>My Children ({children.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {children.length === 0 ? (
                <EmptyState title="No children linked" description="Once your school links your guardian account, attendance, report cards, and fees appear here." />
              ) : children.map((child, idx) => (
                <div key={String(child.id ?? child.student_id ?? idx)} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-semibold">{textOf(child, 'full_name', 'fullName', 'given_name')}</p>
                    <p className="text-xs text-slate-500">Admission: {textOf(child, 'admission_number', 'admissionNumber')} · {textOf(child, 'institution_name')}</p>
                  </div>
                  <Badge variant="success">{textOf(child, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Teacher Messages & School Notices</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex gap-2">
                <Input placeholder="Write a message to your child's teacher..." value={messageText} onChange={(e) => setMessageText(e.target.value)} />
                <Button size="sm" disabled={busy || !messageText.trim()} onClick={() => void sendMessage()}>Send</Button>
              </div>
              {parentInbox.slice(0, 5).map((msg, idx) => (
                <div key={String(msg.id ?? idx)} className="rounded-lg border p-2.5">
                  <p className="font-medium">{textOf(msg, 'subject', 'title')}</p>
                  <p className="text-xs text-slate-600">{textOf(msg, 'body', 'message')}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'student' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Student Summary</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3 text-sm">
              <StatCard label="Student" value={textOf(studentDashboard, 'studentName', 'fullName', 'status')} />
              <StatCard label="Institution" value={textOf(studentDashboard, 'institutionName', 'institution_name')} />
              <StatCard label="Recent Notices" value={notifications.length} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>School Notifications</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {notifications.length === 0 ? <p className="text-slate-500">No school notices right now.</p> : notifications.map((n, idx) => (
                <div key={String(n.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5">
                  <div>
                    <p className="font-medium">{textOf(n, 'title', 'subject')}</p>
                    <p className="text-xs text-slate-600">{textOf(n, 'message', 'body')}</p>
                  </div>
                  <Badge>{textOf(n, 'status', 'category')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'bus' ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>School Buses ({buses.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {buses.length === 0 ? <EmptyState title="No school buses tracked" description="Registered community school buses appear here." /> : buses.map((b, idx) => (
                <div key={String(b.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-semibold">{textOf(b, 'busNumber', 'registrationNumber')}</p>
                    <p className="text-xs text-slate-500">Driver: {textOf(b, 'driverName', 'driver_name')}</p>
                  </div>
                  <Badge variant="success">{textOf(b, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Active Bus Routes ({routes.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {routes.length === 0 ? <p className="text-slate-500">No active bus routes listed.</p> : routes.map((r, idx) => (
                <div key={String(r.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3">
                  <span>{textOf(r, 'routeName', 'name')}</span>
                  <Badge>{textOf(r, 'status', 'stopCount')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
