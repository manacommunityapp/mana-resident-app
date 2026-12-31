import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, Input, NodControlPanel, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createAutomationApi, createNodApi, createResidentHelpdeskApi, NOD_PORTAL_PROFILES, type AutomationTicketTriageAnalysis, type CreateResidentHelpdeskTicket, type PageResponse, type ResidentHelpdeskTicket } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

const helpdesk = createResidentHelpdeskApi(api);
const automationApi = createAutomationApi();
const nodApi = createNodApi({ portal: 'resident' });
const nodProfile = NOD_PORTAL_PROFILES.resident;
const emptyForm: CreateResidentHelpdeskTicket = { subject: '', description: '', category: 'GENERAL', priority: 'MEDIUM' };

export default function ResidentHelpdeskPage({ canCreate }: { canCreate: boolean }) {
  const [result, setResult] = useState<PageResponse<ResidentHelpdeskTicket> | null>(null);
  const [page, setPage] = useState(0);
  const [form, setForm] = useState<CreateResidentHelpdeskTicket>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [triageBusy, setTriageBusy] = useState(false);
  const [triageAdvice, setTriageAdvice] = useState<AutomationTicketTriageAnalysis | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try { setResult(await helpdesk.getMyTickets(page, 10)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Your helpdesk tickets could not be loaded.'); }
    finally { setLoading(false); }
  }, [page]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function runAiTriage() {
    if (!form.subject.trim() && !form.description.trim()) return;
    setTriageBusy(true);
    try {
      const res = await automationApi.triageTicket({
        ticketId: 'DRAFT',
        title: form.subject.trim() || 'Resident request',
        description: form.description.trim(),
        category: form.category,
        priority: form.priority,
        location: form.locationArea,
      });
      setTriageAdvice(res.data);
      const validCategories = ['GENERAL', 'PLUMBING', 'ELECTRICAL', 'CARPENTRY', 'SECURITY', 'PARKING', 'NOISE', 'CLEANLINESS', 'ELEVATOR', 'OTHER'];
      setForm((prev) => ({
        ...prev,
        priority: res.data.urgency,
        category: validCategories.includes(res.data.assignedDepartment)
          ? (res.data.assignedDepartment as CreateResidentHelpdeskTicket['category'])
          : prev.category,
      }));
    } finally {
      setTriageBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!canCreate || submitting) return; setSubmitting(true); setError(''); setNotice('');
    try {
      await helpdesk.createTicket({ ...form, subject: form.subject.trim(), description: form.description.trim(), locationArea: form.locationArea?.trim() || undefined, preferredTimeSlot: form.preferredTimeSlot?.trim() || undefined });
      setForm(emptyForm); setTriageAdvice(null); setPage(0); setNotice('Your request was submitted.');
      setResult(await helpdesk.getMyTickets(0, 10));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Your request could not be submitted.'); }
    finally { setLoading(false); setSubmitting(false); }
  }

  return <div className="space-y-6">
    <PageHeader title="Helpdesk" description="Raise a community request and follow its status from your account." />
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
    {notice ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
    {canCreate && <Card><CardContent className="p-5"><h2 className="mb-4 font-semibold">New request</h2><form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => void submit(event)}>
      <label className="space-y-1.5 text-sm font-medium">Subject<Input required maxLength={200} value={form.subject} onChange={(event) => setForm((value) => ({ ...value, subject: event.target.value }))} /></label>
      <label className="space-y-1.5 text-sm font-medium">Category<select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={form.category} onChange={(event) => setForm((value) => ({ ...value, category: event.target.value as CreateResidentHelpdeskTicket['category'] }))}><option value="GENERAL">General</option><option value="PLUMBING">Plumbing</option><option value="ELECTRICAL">Electrical</option><option value="CARPENTRY">Carpentry</option><option value="SECURITY">Security</option><option value="PARKING">Parking</option><option value="NOISE">Noise</option><option value="CLEANLINESS">Cleanliness</option><option value="ELEVATOR">Elevator</option><option value="OTHER">Other</option></select></label>
      <label className="space-y-1.5 text-sm font-medium">Priority<select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={form.priority} onChange={(event) => setForm((value) => ({ ...value, priority: event.target.value as CreateResidentHelpdeskTicket['priority'] }))}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="CRITICAL">Critical</option></select></label>
      <label className="space-y-1.5 text-sm font-medium">Location<Input maxLength={120} placeholder="Building, floor or area" value={form.locationArea || ''} onChange={(event) => setForm((value) => ({ ...value, locationArea: event.target.value }))} /></label>
      <label className="space-y-1.5 text-sm font-medium md:col-span-2">Description<textarea className="min-h-28 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required maxLength={10000} value={form.description} onChange={(event) => setForm((value) => ({ ...value, description: event.target.value }))} /></label>
      {triageAdvice ? <div className="md:col-span-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-950 space-y-1">
        <div className="flex flex-wrap items-center gap-2 font-semibold"><span>AI Triage Suggestion</span><Badge variant={triageAdvice.safetyHazard ? 'danger' : 'info'}>{triageAdvice.urgency}</Badge><Badge>{triageAdvice.assignedDepartment}</Badge>{triageAdvice.safetyHazard ? <Badge variant="danger">Safety Hazard</Badge> : null}</div>
        <p>{triageAdvice.suggestedAction} (Est. {triageAdvice.estimatedResolutionHours}h)</p>
      </div> : null}
      <div className="md:col-span-2 flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void runAiTriage()} disabled={triageBusy || (!form.subject.trim() && !form.description.trim())}>{triageBusy ? 'Triaging…' : 'AI Triage Assist'}</Button>
        <Button type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit request'}</Button>
      </div>
    </form></CardContent></Card>}
    <Card><CardContent className="p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">My requests</h2><Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>Refresh</Button></div>
      {loading ? <Spinner label="Loading your helpdesk requests" /> : !result?.content.length ? <p className="text-sm text-slate-600">You have not submitted a helpdesk request yet.</p> : <div className="space-y-3">{result.content.map((ticket) => <article key={ticket.id} className="rounded-lg border p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><div className="font-semibold">{ticket.subject}</div><div className="mt-1 text-xs text-slate-500">{ticket.ticketNumber} · {ticket.category || 'GENERAL'} · {ticket.priority || 'MEDIUM'}</div></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold">{ticket.status}</span></div><p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{ticket.description}</p><div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500"><span>{ticket.locationArea || 'No location provided'}</span>{ticket.assignedToName ? <span>Assigned to {ticket.assignedToName}</span> : null}{ticket.slaDueAt ? <span>Target {new Date(ticket.slaDueAt).toLocaleString()}</span> : null}</div>{ticket.adminRemarks ? <p className="mt-3 rounded bg-slate-50 p-3 text-sm">Update: {ticket.adminRemarks}</p> : null}</article>)}</div>}
      {result && result.totalPages > 1 ? <div className="mt-4 flex items-center justify-between border-t pt-3"><span className="text-sm text-slate-500">Page {page + 1} of {result.totalPages}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={loading || page === 0} onClick={() => setPage((value) => value - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={loading || page + 1 >= result.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div> : null}
    </CardContent></Card>
    <NodControlPanel
      client={nodApi}
      appId={nodProfile.id}
      portalName={nodProfile.name}
      skillName={nodProfile.skill}
      defaultWorkflow={nodProfile.defaultWorkflows[0]}
      guardrails={nodProfile.guardrails}
    />
  </div>;
}
