import { useCallback, useEffect, useState } from 'react';
import { createEducationApi, type EduRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';

const eduApi = createEducationApi(api);
const EDUCATION_PORTAL_URL = 'https://education.dev.manacommunityhub.com';
type Tab = 'parent' | 'student' | 'bus';

function numOf(row: EduRecord | null | undefined, ...keys: string[]): number | null {
  if (!row) return null;
  for (const key of keys) {
    const n = Number(row[key]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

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
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);
  const [childProblems, setChildProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const [parentDashboard, setParentDashboard] = useState<EduRecord>({});
  const [children, setChildren] = useState<EduRecord[]>([]);
  const [parentInbox, setParentInbox] = useState<EduRecord[]>([]);
  const [studentDashboard, setStudentDashboard] = useState<EduRecord>({});
  const [notifications, setNotifications] = useState<EduRecord[]>([]);
  const [buses, setBuses] = useState<EduRecord[]>([]);
  const [routes, setRoutes] = useState<EduRecord[]>([]);

  const [messageText, setMessageText] = useState('');
  const [selectedChildIdx, setSelectedChildIdx] = useState(0);
  const [childLoading, setChildLoading] = useState(false);
  const [attendance, setAttendance] = useState<EduRecord[]>([]);
  const [homework, setHomework] = useState<EduRecord[]>([]);
  const [timetable, setTimetable] = useState<EduRecord[]>([]);
  const [exams, setExams] = useState<EduRecord[]>([]);
  const [certificates, setCertificates] = useState<EduRecord[]>([]);
  const [feeInvoices, setFeeInvoices] = useState<EduRecord[]>([]);
  const [materials, setMaterials] = useState<EduRecord[]>([]);
  const [quizzes, setQuizzes] = useState<EduRecord[]>([]);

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
      setProblems(findLoadProblems(['parent dashboard', 'linked children', 'parent inbox', 'student dashboard', 'notifications', 'school buses', 'bus routes'], res));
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

  const activeChild = children[selectedChildIdx] ?? null;
  useEffect(() => {
    if (!activeChild) {
      setAttendance([]);
      setHomework([]);
      setTimetable([]);
      setExams([]);
      setCertificates([]);
      setFeeInvoices([]);
      setMaterials([]);
      setQuizzes([]);
      return;
    }
    const instId = numOf(activeChild, 'institution_id', 'institutionId');
    const studentId = numOf(activeChild, 'student_id', 'studentId', 'id');
    const sectionId = numOf(activeChild, 'section_id', 'sectionId');
    if (!instId || !studentId) return;

    let active = true;
    setChildLoading(true);
    Promise.allSettled([
      eduApi.listStudentAttendance(instId, studentId),
      sectionId ? eduApi.listHomework(instId, sectionId) : Promise.resolve([]),
      sectionId ? eduApi.listSectionTimetable(instId, sectionId) : Promise.resolve([]),
      sectionId ? eduApi.listExaminations(instId, sectionId) : Promise.resolve([]),
      eduApi.listCertificates(instId, studentId),
      api.get<{ invoices?: EduRecord[] }>(`/education/parents/me/children/${studentId}/fees`),
      sectionId ? eduApi.listLearningMaterials(instId, sectionId) : Promise.resolve([]),
      sectionId ? eduApi.listQuizzes(instId, sectionId) : Promise.resolve([]),
    ]).then(([attRes, hwRes, ttRes, exRes, certRes, feeRes, matRes, quizRes]) => {
      if (!active) return;
      const names = ['attendance', 'certificates', 'fee invoices'];
      const tracked: PromiseSettledResult<unknown>[] = [attRes, certRes, feeRes];
      if (sectionId) {
        names.push('homework', 'timetable', 'examinations', 'learning materials', 'quizzes');
        tracked.push(hwRes, ttRes, exRes, matRes, quizRes);
      }
      setChildProblems(findLoadProblems(names, tracked));
      if (attRes.status === 'fulfilled') setAttendance(attRes.value);
      if (hwRes.status === 'fulfilled') setHomework(hwRes.value);
      if (ttRes.status === 'fulfilled') setTimetable(ttRes.value);
      if (exRes.status === 'fulfilled') setExams(exRes.value);
      if (certRes.status === 'fulfilled') setCertificates(certRes.value);
      if (feeRes.status === 'fulfilled') setFeeInvoices(Array.isArray(feeRes.value?.invoices) ? feeRes.value.invoices : []);
      if (matRes.status === 'fulfilled') setMaterials(matRes.value);
      if (quizRes.status === 'fulfilled') setQuizzes(quizRes.value);
      setChildLoading(false);
    });
    return () => { active = false; };
  }, [activeChild]);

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
        description="Track your children’s school progress, attendance, homework, timetable, exams, teacher messages, and live school bus routes."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>
            <a
              href={EDUCATION_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--muted)]"
            >
              Full Education Portal ↗
            </a>
          </div>
        }
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}
      <LoadProblemsBanner problems={problems} onRetry={() => void load()} />
      <LoadProblemsBanner problems={childProblems} onRetry={() => void load()} />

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
        <div className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>My Children ({children.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {children.length === 0 ? (
                  <EmptyState title="No children linked" description="Once your school links your guardian account, attendance, homework, timetable, exams, and fees appear here." />
                ) : children.map((child, idx) => (
                  <button
                    key={String(child.id ?? child.student_id ?? idx)}
                    type="button"
                    onClick={() => setSelectedChildIdx(idx)}
                    className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition-colors ${
                      selectedChildIdx === idx ? 'border-[var(--primary)] bg-[var(--primary)]/5' : 'border-[var(--border)] hover:bg-[var(--muted)]/50'
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{textOf(child, 'full_name', 'fullName', 'given_name')}</p>
                      <p className="text-xs text-slate-500">Admission: {textOf(child, 'admission_number', 'admissionNumber')} · {textOf(child, 'institution_name')}</p>
                    </div>
                    <Badge variant="success">{textOf(child, 'status')}</Badge>
                  </button>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Teacher Messages &amp; School Notices</CardTitle></CardHeader>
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

          {activeChild ? (
            childLoading ? (
              <Card><CardContent className="grid min-h-24 place-items-center p-5"><Spinner label="Loading child academics" /></CardContent></Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader><CardTitle>Homework ({homework.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {homework.length === 0 ? (
                      <p className="text-slate-500">No homework posted for this section.</p>
                    ) : homework.slice(0, 6).map((hw, idx) => (
                      <div key={String(hw.id ?? idx)} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{textOf(hw, 'title', 'subject')}</p>
                          <p className="text-xs text-slate-500">Due: {textOf(hw, 'due_date', 'dueDate')}</p>
                        </div>
                        <Badge>{textOf(hw, 'status') === '—' ? 'Assigned' : textOf(hw, 'status')}</Badge>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle>Class Timetable ({timetable.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {timetable.length === 0 ? (
                      <p className="text-slate-500">No timetable entries published yet.</p>
                    ) : timetable.slice(0, 6).map((tt, idx) => (
                      <div key={String(tt.id ?? idx)} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                        <span className="truncate font-medium">{textOf(tt, 'subject_name', 'subject', 'title')}</span>
                        <span className="text-xs text-slate-500">{textOf(tt, 'day_of_week', 'dayOfWeek')} · {textOf(tt, 'start_time', 'startTime')}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle>Attendance ({attendance.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {attendance.length === 0 ? (
                      <p className="text-slate-500">No attendance entries recorded yet.</p>
                    ) : attendance.slice(0, 6).map((att, idx) => (
                      <div key={String(att.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5">
                        <span>{textOf(att, 'attendance_date', 'date')}</span>
                        <Badge variant={textOf(att, 'status').toUpperCase() === 'PRESENT' ? 'success' : 'default'}>{textOf(att, 'status')}</Badge>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle>Exams &amp; Certificates ({exams.length + certificates.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {exams.length === 0 && certificates.length === 0 ? (
                      <p className="text-slate-500">No scheduled exams or certificates yet.</p>
                    ) : (
                      <>
                        {exams.slice(0, 4).map((ex, idx) => (
                          <div key={`ex-${String(ex.id ?? idx)}`} className="flex items-center justify-between rounded-lg border p-2.5">
                            <span className="truncate font-medium">{textOf(ex, 'name', 'title')}</span>
                            <Badge>{textOf(ex, 'status') === '—' ? 'Exam' : textOf(ex, 'status')}</Badge>
                          </div>
                        ))}
                        {certificates.slice(0, 4).map((cert, idx) => (
                          <div key={`cert-${String(cert.id ?? idx)}`} className="flex items-center justify-between rounded-lg border p-2.5">
                            <span className="truncate font-medium">{textOf(cert, 'title', 'certificate_type', 'name')}</span>
                            <Badge variant="success">Certificate</Badge>
                          </div>
                        ))}
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle>Fee Invoices ({feeInvoices.length})</CardTitle>
                      <a
                        href={`${EDUCATION_PORTAL_URL}/finance`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[var(--primary)] hover:underline"
                      >
                        Pay Fees ↗
                      </a>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {feeInvoices.length === 0 ? (
                      <p className="text-slate-500">No fee invoices recorded for this student.</p>
                    ) : feeInvoices.slice(0, 6).map((inv, idx) => (
                      <div key={`fee-${String(inv.id ?? idx)}`} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{textOf(inv, 'title', 'fee_name', 'invoice_number')}</p>
                          <p className="text-xs text-slate-500">INR {textOf(inv, 'amount', 'total_amount', 'due_amount')} · Due {textOf(inv, 'due_date', 'dueDate')}</p>
                        </div>
                        <Badge variant={textOf(inv, 'status').toUpperCase() === 'PAID' ? 'success' : 'default'}>{textOf(inv, 'status')}</Badge>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle>Learning Materials &amp; Quizzes ({materials.length + quizzes.length})</CardTitle>
                      <a
                        href={`${EDUCATION_PORTAL_URL}/lms`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[var(--primary)] hover:underline"
                      >
                        Open LMS ↗
                      </a>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {materials.length === 0 && quizzes.length === 0 ? (
                      <p className="text-slate-500">No LMS materials or quizzes published for this section yet.</p>
                    ) : (
                      <>
                        {materials.slice(0, 4).map((mat, idx) => (
                          <div key={`mat-${String(mat.id ?? idx)}`} className="flex items-center justify-between rounded-lg border p-2.5">
                            <span className="truncate font-medium">{textOf(mat, 'title', 'subject', 'topic')}</span>
                            <Badge>{textOf(mat, 'material_type', 'type') === '—' ? 'Material' : textOf(mat, 'material_type', 'type')}</Badge>
                          </div>
                        ))}
                        {quizzes.slice(0, 4).map((qz, idx) => (
                          <div key={`qz-${String(qz.id ?? idx)}`} className="flex items-center justify-between rounded-lg border p-2.5">
                            <span className="truncate font-medium">{textOf(qz, 'title', 'subject')}</span>
                            <Badge variant="success">Quiz</Badge>
                          </div>
                        ))}
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>
            )
          ) : null}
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
