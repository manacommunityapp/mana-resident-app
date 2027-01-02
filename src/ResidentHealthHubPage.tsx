import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { createHealthIntelligenceApi, createPortalModulesApi } from '@manacommunityapp/api-sdk';
import type {
  BiomarkerCatalogItem,
  BiomarkerObservation,
  BiomarkerTrend,
  CompareReportsResponse,
  ConsentGrant,
  ExtractedMeasurement,
  HealthAccessLogEntry,
  HealthAiMessage,
  HealthAiSession,
  HealthCareJourneyItem,
  HealthFamilyMemberItem,
  HealthMedicalRecordItem,
  HealthOverview,
  MedicationSupplement,
  ReportExtraction,
} from '@manacommunityapp/types';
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
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';

const hi = createHealthIntelligenceApi(api);
void createPortalModulesApi;

type HubTab = 'overview' | 'records' | 'biomarkers' | 'medications' | 'care-family' | 'ai' | 'privacy';

const CATEGORIES = [
  'ALL',
  'METABOLIC',
  'VITAMINS_MINERALS',
  'THYROID',
  'BLOOD',
  'LIPID',
  'LIVER',
  'KIDNEY',
  'INFLAMMATION',
] as const;

const CONSENT_SCOPES = [
  'LAB_REPORTS',
  'BIOMARKERS',
  'PRESCRIPTIONS',
  'MEDICATIONS',
  'DISCHARGE_SUMMARY',
  'WELLNESS',
] as const;

function statusVariant(flag?: string): 'success' | 'warning' | 'danger' | 'default' {
  if (flag === 'NORMAL') return 'success';
  if (flag === 'HIGH' || flag === 'LOW') return 'warning';
  if (flag === 'CRITICAL_HIGH' || flag === 'CRITICAL_LOW') return 'danger';
  return 'default';
}

function TrendSparkline({ points }: { points: BiomarkerObservation[] }) {
  if (points.length < 2) return null;
  const vals = points.map((p) => Number(p.numericValue));
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const w = 320;
  const h = 72;
  const coords = vals.map((v, i) => {
    const x = Math.round((i / (vals.length - 1)) * (w - 24) + 12);
    const y = Math.round(h - 12 - ((v - min) / span) * (h - 24));
    return `${x},${y}`;
  });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-20 w-full rounded-lg border border-slate-200 bg-slate-50 p-1" role="img" aria-label="Biomarker trend chart">
      <polyline fill="none" stroke="#0d9488" strokeWidth="2.5" points={coords.join(' ')} />
      {coords.map((pt, idx) => {
        const [cx, cy] = pt.split(',');
        return <circle key={idx} cx={cx} cy={cy} r="3.5" fill="#0f766e" />;
      })}
    </svg>
  );
}

export default function ResidentHealthHubPage({ memberName }: { memberName?: string }) {
  const [tab, setTab] = useState<HubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const [family, setFamily] = useState<HealthFamilyMemberItem[]>([]);
  const [patientId, setPatientId] = useState<string>('');
  const [overview, setOverview] = useState<HealthOverview | null>(null);
  const [records, setRecords] = useState<HealthMedicalRecordItem[]>([]);
  const [extractions, setExtractions] = useState<ReportExtraction[]>([]);
  const [catalog, setCatalog] = useState<BiomarkerCatalogItem[]>([]);
  const [observations, setObservations] = useState<BiomarkerObservation[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedCode, setSelectedCode] = useState<string>('');
  const [trend, setTrend] = useState<BiomarkerTrend | null>(null);
  const [medications, setMedications] = useState<MedicationSupplement[]>([]);
  const [consents, setConsents] = useState<ConsentGrant[]>([]);
  const [accessLogs, setAccessLogs] = useState<HealthAccessLogEntry[]>([]);
  const [careJourneys, setCareJourneys] = useState<HealthCareJourneyItem[]>([]);

  // Manual record form
  const [recType, setRecType] = useState<HealthMedicalRecordItem['recordType']>('PRESCRIPTION');
  const [recTitle, setRecTitle] = useState('');
  const [recDate, setRecDate] = useState(new Date().toISOString().slice(0, 10));
  const [recNotes, setRecNotes] = useState('');

  // Add family member form
  const [famName, setFamName] = useState('');
  const [famRel, setFamRel] = useState<'SPOUSE' | 'CHILD' | 'PARENT' | 'DEPENDENT'>('SPOUSE');
  const [famDob, setFamDob] = useState('');
  const [famBlood, setFamBlood] = useState('');

  // Report ingestion & verification state
  const [reportLabName, setReportLabName] = useState('');
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [reportRawText, setReportRawText] = useState('');
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [activeExtraction, setActiveExtraction] = useState<ReportExtraction | null>(null);
  const [editableMeasurements, setEditableMeasurements] = useState<ExtractedMeasurement[]>([]);

  // Manual observation form
  const [obsCode, setObsCode] = useState('HBA1C');
  const [obsValue, setObsValue] = useState('');
  const [obsUnit, setObsUnit] = useState('%');
  const [obsLabName, setObsLabName] = useState('');
  const [obsDate, setObsDate] = useState(new Date().toISOString().slice(0, 10));

  // Report comparison state
  const [baselineDate, setBaselineDate] = useState('');
  const [comparisonDate, setComparisonDate] = useState('');
  const [comparison, setComparison] = useState<CompareReportsResponse | null>(null);

  // Medication/supplement form
  const [medType, setMedType] = useState<'MEDICATION' | 'SUPPLEMENT'>('SUPPLEMENT');
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medFrequency, setMedFrequency] = useState('');
  const [medPrescriber, setMedPrescriber] = useState('');

  // Consent grant form
  const [granteeName, setGranteeName] = useState('');
  const [granteeRole, setGranteeRole] = useState('DOCTOR');
  const [granteeUserId, setGranteeUserId] = useState('');
  const [grantPurpose, setGrantPurpose] = useState('Consultation and follow-up');
  const [grantDays, setGrantDays] = useState('30');
  const [grantScopes, setGrantScopes] = useState<string[]>(['LAB_REPORTS', 'BIOMARKERS']);

  // AI Health Assistant state
  const [aiConsentAcked, setAiConsentAcked] = useState(false);
  const [aiSessions, setAiSessions] = useState<HealthAiSession[]>([]);
  const [activeSessionUuid, setActiveSessionUuid] = useState('');
  const [aiMessages, setAiMessages] = useState<HealthAiMessage[]>([]);
  const [aiQuestion, setAiQuestion] = useState('');

  const loadWorkspace = useCallback(async (targetPatientId?: string) => {
    setLoading(true);
    try {
      const ov = await hi.getOverview(targetPatientId || undefined);
      setOverview(ov);
      const pid = targetPatientId || ov.patientId;
      setPatientId(pid);

      const [fam, recs, exts, cat, obs, meds, grants, logs, sessions, journeys] = await Promise.allSettled([
        hi.listFamilyPatients(),
        hi.listRecords(pid),
        hi.listExtractions(pid),
        hi.getBiomarkerCatalog(),
        hi.getObservations(pid),
        hi.listMedications(pid),
        hi.listConsents(pid),
        hi.getAccessLogs(),
        hi.listAiSessions(),
        hi.listCareJourneys(),
      ]);
      setProblems(findLoadProblems(['family profiles', 'medical records', 'lab extractions', 'biomarker catalog', 'observations', 'medications', 'consents', 'access logs', 'AI sessions', 'care journeys'], [fam, recs, exts, cat, obs, meds, grants, logs, sessions, journeys]));

      if (fam.status === 'fulfilled') setFamily(fam.value);
      if (recs.status === 'fulfilled') setRecords(recs.value);
      if (exts.status === 'fulfilled') {
        setExtractions(exts.value);
        const pending = exts.value.find((e) => e.status === 'PENDING_VERIFICATION');
        if (pending) {
          setActiveExtraction(pending);
          setEditableMeasurements(pending.extractedMeasurements);
        }
      }
      if (cat.status === 'fulfilled') setCatalog(cat.value);
      if (obs.status === 'fulfilled') {
        setObservations(obs.value);
        if (obs.value.length > 0 && !selectedCode) {
          setSelectedCode(obs.value[0].biomarkerCode);
        }
      }
      if (meds.status === 'fulfilled') setMedications(meds.value);
      if (grants.status === 'fulfilled') setConsents(grants.value);
      if (logs.status === 'fulfilled') setAccessLogs(logs.value);
      if (sessions.status === 'fulfilled') {
        setAiSessions(sessions.value);
        if (sessions.value.length > 0 && !activeSessionUuid) {
          setActiveSessionUuid(sessions.value[0].sessionUuid);
        }
      }
      if (journeys.status === 'fulfilled') setCareJourneys(journeys.value);
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Unable to load Health Intelligence.' });
    } finally {
      setLoading(false);
    }
  }, [activeSessionUuid, selectedCode]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!patientId || !selectedCode) {
      setTrend(null);
      return;
    }
    hi.getBiomarkerTrend(patientId, selectedCode).then(setTrend).catch(() => setTrend(null));
  }, [patientId, selectedCode]);

  useEffect(() => {
    if (!activeSessionUuid) {
      setAiMessages([]);
      return;
    }
    hi.getAiMessages(activeSessionUuid).then(setAiMessages).catch(() => setAiMessages([]));
  }, [activeSessionUuid]);

  const distinctDates = useMemo(
    () => Array.from(new Set(observations.map((o) => o.observedDate))).sort().reverse(),
    [observations],
  );

  const filteredObservations = useMemo(
    () => (selectedCategory === 'ALL' ? observations : observations.filter((o) => o.category === selectedCategory)),
    [observations, selectedCategory],
  );

  async function runAction(successMsg: string, fn: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: successMsg });
      await loadWorkspace(patientId);
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Action failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleExtractReport(e: FormEvent) {
    e.preventDefault();
    if (!patientId) return;
    await runAction('Report extracted. Review and confirm measurements below.', async () => {
      const extRes = reportFile
        ? await hi.uploadAndExtractReport({
            patientId,
            file: reportFile,
            labName: reportLabName.trim() || undefined,
            reportDate: reportDate || undefined,
          })
        : await hi.extractReportText({
            patientId,
            labName: reportLabName.trim() || undefined,
            reportDate: reportDate || undefined,
            rawText: reportRawText,
          });
      setActiveExtraction(extRes);
      setEditableMeasurements(extRes.extractedMeasurements);
      setReportFile(null);
      setReportRawText('');
    });
  }

  async function handleVerifyExtraction() {
    if (!activeExtraction) return;
    await runAction('Verified biomarkers saved to Health Trends.', async () => {
      await hi.verifyExtraction(activeExtraction.extractionUuid, {
        labName: activeExtraction.labName || reportLabName.trim() || undefined,
        reportDate: activeExtraction.reportDate || reportDate || undefined,
        createMedicalRecordIfAbsent: true,
        measurements: editableMeasurements,
      });
      setActiveExtraction(null);
      setEditableMeasurements([]);
    });
  }

  async function handleAddObservation(e: FormEvent) {
    e.preventDefault();
    if (!patientId || !obsValue.trim()) return;
    await runAction('Biomarker observation recorded.', async () => {
      const def = catalog.find((c) => c.code === obsCode);
      await hi.addObservation({
        patientId,
        biomarkerCode: obsCode,
        biomarkerName: def?.name,
        category: def?.category,
        numericValue: Number(obsValue),
        unit: obsUnit.trim() || def?.defaultUnit || 'unit',
        labName: obsLabName.trim() || undefined,
        observedDate: obsDate || undefined,
      });
      setObsValue('');
      setSelectedCode(obsCode);
    });
  }

  async function handleCompareReports() {
    if (!patientId || !baselineDate || !comparisonDate) return;
    setBusy(true);
    try {
      const res = await hi.compareReports(patientId, baselineDate, comparisonDate);
      setComparison(res);
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Unable to compare reports.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleExportBundle() {
    if (!patientId) return;
    setBusy(true);
    try {
      const bundle = await hi.exportSummary(patientId);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mana-health-summary-${patientId.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice({ variant: 'success', text: 'Consolidated health summary downloaded.' });
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Export failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMedication(e: FormEvent) {
    e.preventDefault();
    if (!patientId || !medName.trim()) return;
    await runAction(`${medType === 'SUPPLEMENT' ? 'Supplement' : 'Medication'} added.`, async () => {
      await hi.addMedication({
        patientId,
        itemType: medType,
        name: medName.trim(),
        dosage: medDosage.trim() || undefined,
        frequency: medFrequency.trim() || undefined,
        prescribedBy: medPrescriber.trim() || undefined,
      });
      setMedName('');
      setMedDosage('');
      setMedFrequency('');
      setMedPrescriber('');
    });
  }

  async function handleGrantConsent(e: FormEvent) {
    e.preventDefault();
    if (!patientId || !granteeName.trim() || grantScopes.length === 0) return;
    await runAction('Health sharing consent granted.', async () => {
      await hi.grantConsent({
        patientId,
        granteeUserId: granteeUserId.trim() ? Number(granteeUserId.trim()) : undefined,
        granteeName: granteeName.trim(),
        granteeRole,
        allowedScopes: grantScopes,
        purpose: grantPurpose.trim(),
        durationDays: Number(grantDays) || 30,
      });
      setGranteeName('');
      setGranteeUserId('');
    });
  }

  async function handleStartAiSession() {
    if (!patientId) return;
    if (!aiConsentAcked) {
      setNotice({ variant: 'error', text: 'Confirm AI health-context permission before starting a session.' });
      return;
    }
    setBusy(true);
    try {
      const created = await hi.createAiSession({ patientId, aiConsentAcked: true });
      setAiSessions((prev) => [created, ...prev]);
      setActiveSessionUuid(created.sessionUuid);
      setNotice({ variant: 'success', text: 'AI Health Assistant session started with explicit consent.' });
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Unable to start AI session.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAskAi(e: FormEvent) {
    e.preventDefault();
    if (!activeSessionUuid || !aiQuestion.trim()) return;
    const prompt = aiQuestion.trim();
    setBusy(true);
    setNotice(null);
    try {
      await hi.askAiAssistant(activeSessionUuid, prompt);
      setAiQuestion('');
      const msgs = await hi.getAiMessages(activeSessionUuid);
      setAiMessages(msgs);
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'AI assistant request failed.' });
    } finally {
      setBusy(false);
    }
  }

  function toggleScope(scope: string) {
    setGrantScopes((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title={`Health Hub${memberName ? ` · ${memberName}` : ''}`}
          description="Unified personal health records, lab report ingestion, biomarker trends, medicines & supplements, consent sharing, and grounded AI assistance."
        />
        <div className="flex flex-wrap items-center gap-2">
          {family.length > 0 && (
            <select
              aria-label="Select family health profile"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              value={patientId}
              onChange={(e) => void loadWorkspace(e.target.value)}
            >
              {family.map((m) => (
                <option key={m.patientUuid} value={m.patientUuid}>
                  {m.fullName} ({m.relationship})
                </option>
              ))}
            </select>
          )}
          <Button size="sm" variant="outline" onClick={() => void handleExportBundle()} disabled={busy || !patientId}>
            Export Summary
          </Button>
          <Link to="/health-safety" className="rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50">
            Appointments & SOS
          </Link>
        </div>
      </div>

      {notice && (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      )}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadWorkspace(patientId)} />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['overview', 'Health Overview'],
            ['records', 'My Health Records & Ingestion'],
            ['biomarkers', 'Health Metrics & Trends'],
            ['medications', 'Medicines & Supplements'],
            ['care-family', 'Care Journey & Family'],
            ['ai', 'AI Health Assistant'],
            ['privacy', 'Privacy & Sharing'],
          ] as Array<[HubTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="grid min-h-48 place-items-center">
          <Spinner label="Loading Mana Health Intelligence" />
        </div>
      ) : null}

      {!loading && tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Health Records" value={String(overview.recordsCount)} />
            <StatCard label="Upcoming Visits" value={String(overview.upcomingAppointmentsCount)} />
            <StatCard label="Biomarkers Tracked" value={String(overview.biomarkersTrackedCount)} />
            <StatCard label="Active Meds & Supps" value={String(overview.activeMedicationsCount)} />
            <StatCard label="Active Shares" value={String(overview.activeConsentsCount)} />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Latest Health Record & Measurements</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {overview.latestRecord ? (
                  <div className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{overview.latestRecord.title}</span>
                      <Badge variant="success">{overview.latestRecord.recordType}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">Recorded {overview.latestRecord.recordDate}</p>
                  </div>
                ) : (
                  <EmptyState title="No health records yet" description="Upload a lab report or prescription to build your personal vault." />
                )}

                {overview.recentMeasurements.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recent Biomarkers</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {overview.recentMeasurements.map((m) => (
                        <button
                          key={m.observationUuid}
                          type="button"
                          onClick={() => { setSelectedCode(m.biomarkerCode); setTab('biomarkers'); }}
                          className="rounded-lg border border-slate-200 p-3 text-left hover:border-emerald-400"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium">{m.biomarkerName}</span>
                            <Badge variant={statusVariant(m.statusFlag)}>{m.statusFlag}</Badge>
                          </div>
                          <p className="mt-1 text-lg font-bold text-slate-900">
                            {m.numericValue} <span className="text-xs font-normal text-slate-500">{m.unit}</span>
                          </p>
                          <p className="text-xs text-slate-500">{m.observedDate}{m.labName ? ` · ${m.labName}` : ''}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Your Next Steps</CardTitle></CardHeader>
              <CardContent className="space-y-2.5">
                {overview.nextSteps.map((step) => (
                  <div key={step.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="text-sm font-semibold">{step.title}</p>
                      <p className="text-xs text-slate-600">{step.description}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (step.actionType === 'AI_ASSISTANT') setTab('ai');
                        else if (step.actionType === 'CARE_JOURNEY') setTab('care-family');
                        else setTab('records');
                      }}
                    >
                      Open
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {!loading && tab === 'records' && (
        <div className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Upload & Extract Laboratory Report</CardTitle></CardHeader>
              <CardContent>
                <form className="space-y-3" onSubmit={handleExtractReport}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input placeholder="Laboratory name (optional)" value={reportLabName} onChange={(e) => setReportLabName(e.target.value)} />
                    <Input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} />
                  </div>
                  <label className="block text-xs font-medium text-slate-600">
                    Upload PDF, CSV, or report file
                    <input
                      type="file"
                      accept=".pdf,.csv,.txt,.png,.jpg,.jpeg"
                      className="mt-1 block w-full text-sm"
                      onChange={(e) => setReportFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  <textarea
                    rows={4}
                    className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                    placeholder="Or paste lab report text / CSV lines (e.g. HbA1c: 5.6 % (4.0 - 5.6))"
                    value={reportRawText}
                    onChange={(e) => setReportRawText(e.target.value)}
                  />
                  <Button type="submit" disabled={busy || (!reportFile && !reportRawText.trim())}>
                    Extract Measurements
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Verify Extracted Measurements</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {!activeExtraction ? (
                  <EmptyState title="No pending report extraction" description="Upload a report or paste lab values to review and verify before saving." />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span>{activeExtraction.labName || activeExtraction.sourceFilename || 'Uploaded report'} · {activeExtraction.reportDate}</span>
                      <Badge variant="warning">{activeExtraction.status}</Badge>
                    </div>
                    {activeExtraction.warnings.map((w, idx) => (
                      <NotificationBanner key={idx} variant="warning">{w}</NotificationBanner>
                    ))}
                    <div className="space-y-2">
                      {editableMeasurements.map((m, idx) => (
                        <div key={idx} className="grid grid-cols-4 items-center gap-2 rounded-lg border p-2 text-xs">
                          <span className="font-semibold">{m.biomarkerName}</span>
                          <Input
                            type="number"
                            step="any"
                            value={String(m.numericValue)}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setEditableMeasurements((prev) =>
                                prev.map((row, rIdx) => (rIdx === idx ? { ...row, numericValue: val } : row)),
                              );
                            }}
                          />
                          <Input
                            value={m.unit}
                            onChange={(e) => {
                              const unit = e.target.value;
                              setEditableMeasurements((prev) =>
                                prev.map((row, rIdx) => (rIdx === idx ? { ...row, unit } : row)),
                              );
                            }}
                          />
                          <Badge variant={statusVariant(m.statusFlag)}>{m.confidence}</Badge>
                        </div>
                      ))}
                    </div>
                    <Button disabled={busy || editableMeasurements.length === 0} onClick={() => void handleVerifyExtraction()}>
                      Confirm & Save to Biomarkers
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Add Health Record Manually</CardTitle></CardHeader>
            <CardContent>
              <form
                className="grid gap-3 sm:grid-cols-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!patientId || !recTitle.trim()) return;
                  void runAction('Health record saved to vault.', async () => {
                    await hi.addRecord({
                      patientId,
                      recordType: recType,
                      title: recTitle.trim(),
                      recordDate: recDate || undefined,
                      clinicalNotes: recNotes.trim() || undefined,
                    });
                    setRecTitle('');
                    setRecNotes('');
                  });
                }}
              >
                <select
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={recType}
                  onChange={(e) => setRecType(e.target.value as HealthMedicalRecordItem['recordType'])}
                >
                  <option value="PRESCRIPTION">Prescription</option>
                  <option value="LAB_REPORT">Lab Report</option>
                  <option value="DISCHARGE_SUMMARY">Discharge Summary</option>
                  <option value="VACCINATION">Vaccination</option>
                  <option value="ALLERGY">Allergy</option>
                  <option value="CONDITION">Condition</option>
                </select>
                <Input required placeholder="Record title (e.g. Cardiology Rx)" value={recTitle} onChange={(e) => setRecTitle(e.target.value)} />
                <Input type="date" value={recDate} onChange={(e) => setRecDate(e.target.value)} />
                <Input placeholder="Notes / Doctor name (optional)" value={recNotes} onChange={(e) => setRecNotes(e.target.value)} />
                <Button type="submit" disabled={busy || !recTitle.trim()}>Save Record</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>My Health Records ({records.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {records.length === 0 ? (
                <EmptyState title="No stored health records" description="Confirmed extractions and uploaded prescriptions appear here." />
              ) : (
                records.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{r.title}</p>
                      <p className="text-xs text-slate-500">{r.recordDate}{r.clinicalNotes ? ` · ${r.clinicalNotes}` : ''}</p>
                    </div>
                    <Badge>{r.recordType}</Badge>
                  </div>
                ))
              )}
              {extractions.length > 0 && (
                <p className="pt-2 text-xs text-slate-500">Report extraction history: {extractions.length} job(s)</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'biomarkers' && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <Button
                key={cat}
                size="sm"
                variant={selectedCategory === cat ? 'primary' : 'outline'}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat.replace('_', ' & ')}
              </Button>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Biomarker Observations ({filteredObservations.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {filteredObservations.length === 0 ? (
                  <EmptyState title="No biomarkers recorded" description="Extract a lab report or add a measurement manually." />
                ) : (
                  filteredObservations.map((o) => (
                    <button
                      key={o.observationUuid}
                      type="button"
                      onClick={() => setSelectedCode(o.biomarkerCode)}
                      className={`flex w-full items-center justify-between rounded-lg border p-3 text-left text-sm ${
                        selectedCode === o.biomarkerCode ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-200'
                      }`}
                    >
                      <div>
                        <p className="font-semibold">{o.biomarkerName}</p>
                        <p className="text-xs text-slate-500">
                          {o.observedDate}{o.labName ? ` · ${o.labName}` : ''}{o.labReferenceText ? ` · Ref: ${o.labReferenceText}` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">{o.numericValue} {o.unit}</p>
                        <Badge variant={statusVariant(o.statusFlag)}>{o.statusFlag}</Badge>
                      </div>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Biomarker Trend & Reference Intervals</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {!trend ? (
                  <EmptyState title="Select a biomarker" description="Click any measurement to inspect historical trends and clinical reference intervals." />
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-semibold">{trend.definition.name}</h3>
                        <p className="text-xs text-slate-500">
                          {trend.definition.category}{trend.definition.fhirLoincCode ? ` · LOINC ${trend.definition.fhirLoincCode}` : ''}
                        </p>
                      </div>
                      <Badge variant="default">{trend.trendDirection}</Badge>
                    </div>
                    {trend.definition.educationalSummary && (
                      <p className="text-xs text-slate-600">{trend.definition.educationalSummary}</p>
                    )}
                    <TrendSparkline points={trend.points} />
                    <p className="text-sm text-slate-700">{trend.trendExplanation}</p>
                    {trend.definition.referenceRanges.length > 0 && (
                      <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                        <p className="font-semibold text-slate-700">Source-Attributed Reference Intervals</p>
                        {trend.definition.referenceRanges.map((r, idx) => (
                          <p key={idx} className="text-slate-600">
                            {r.rangeTier} ({r.sex}): {r.lowValue ?? '–'} to {r.highValue ?? '–'} {r.unit} — Source: {r.sourceName}
                          </p>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Log Biomarker Reading Manually</CardTitle></CardHeader>
              <CardContent>
                <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleAddObservation}>
                  <select
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    value={obsCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setObsCode(code);
                      const def = catalog.find((c) => c.code === code);
                      if (def) setObsUnit(def.defaultUnit);
                    }}
                  >
                    {(catalog.length > 0 ? catalog : [{ code: 'HBA1C', name: 'HbA1c', defaultUnit: '%' }]).map((c) => (
                      <option key={c.code} value={c.code}>{c.name}</option>
                    ))}
                  </select>
                  <Input type="number" step="any" required placeholder="Measured value" value={obsValue} onChange={(e) => setObsValue(e.target.value)} />
                  <Input placeholder="Unit" value={obsUnit} onChange={(e) => setObsUnit(e.target.value)} />
                  <Input type="date" value={obsDate} onChange={(e) => setObsDate(e.target.value)} />
                  <Input placeholder="Lab / Diagnostic centre (optional)" value={obsLabName} onChange={(e) => setObsLabName(e.target.value)} />
                  <Button type="submit" disabled={busy || !obsValue.trim()}>Save Measurement</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Compare Two Laboratory Reports</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={baselineDate} onChange={(e) => setBaselineDate(e.target.value)}>
                    <option value="">Baseline report date</option>
                    {distinctDates.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <select className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={comparisonDate} onChange={(e) => setComparisonDate(e.target.value)}>
                    <option value="">Comparison report date</option>
                    {distinctDates.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <Button size="sm" disabled={busy || !baselineDate || !comparisonDate} onClick={() => void handleCompareReports()}>
                    Compare
                  </Button>
                </div>
                {comparison && (
                  <div className="space-y-2 text-xs">
                    {comparison.rows.map((row) => (
                      <div key={row.biomarkerCode} className="flex items-center justify-between rounded border p-2">
                        <span className="font-medium">{row.biomarkerName}</span>
                        <span>
                          {row.baselineValue ?? '—'} → {row.comparisonValue ?? '—'} {row.unit}
                          {row.delta !== null && row.delta !== undefined ? ` (${row.delta > 0 ? '+' : ''}${row.delta})` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {!loading && tab === 'medications' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Add Medicine or Supplement</CardTitle></CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={handleAddMedication}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={medType} onChange={(e) => setMedType(e.target.value as 'MEDICATION' | 'SUPPLEMENT')}>
                    <option value="SUPPLEMENT">Supplement</option>
                    <option value="MEDICATION">Medication</option>
                  </select>
                  <Input required placeholder="Name (e.g. Vitamin D3)" value={medName} onChange={(e) => setMedName(e.target.value)} />
                  <Input placeholder="Dosage (e.g. 2000 IU)" value={medDosage} onChange={(e) => setMedDosage(e.target.value)} />
                  <Input placeholder="Frequency (e.g. Once daily)" value={medFrequency} onChange={(e) => setMedFrequency(e.target.value)} />
                </div>
                <Input placeholder="Prescribed / recommended by (optional)" value={medPrescriber} onChange={(e) => setMedPrescriber(e.target.value)} />
                <Button type="submit" disabled={busy || !medName.trim()}>Save Item</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Active Medicines & Supplements ({medications.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {medications.length === 0 ? (
                <EmptyState title="None recorded" description="Track prescribed medicines and daily supplements alongside biomarker trends." />
              ) : (
                medications.map((m) => (
                  <div key={m.itemUuid} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{m.name} <Badge variant={m.isActive ? 'success' : 'default'}>{m.itemType}</Badge></p>
                      <p className="text-xs text-slate-500">
                        {[m.dosage, m.frequency, m.prescribedBy].filter(Boolean).join(' · ') || `Started ${m.startDate}`}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void runAction('Updated status.', async () => {
                        await hi.setMedicationActive(m.itemUuid, !m.isActive);
                      })}
                    >
                      {m.isActive ? 'Pause' : 'Resume'}
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'care-family' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Care Journeys ({careJourneys.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {careJourneys.length === 0 ? (
                <EmptyState title="No active care journeys" description="Booked consultations and diagnostic follow-up timelines appear here." />
              ) : (
                careJourneys.map((cj) => (
                  <div key={cj.careJourneyUuid} className="space-y-2 rounded-lg border p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">Journey #{cj.id}</span>
                      <Badge variant="success">{cj.currentStage.replace(/_/g, ' ')}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {cj.steps.map((s) => (
                        <Badge key={s.stage} variant={s.completed ? 'success' : 'default'}>
                          {s.label}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Family Health Profiles ({family.length})</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form
                className="grid gap-2 sm:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!famName.trim()) return;
                  void runAction('Family profile added.', async () => {
                    await hi.addFamilyPatient({
                      fullName: famName.trim(),
                      relationship: famRel,
                      dateOfBirth: famDob || undefined,
                      bloodGroup: famBlood.trim() || undefined,
                    });
                    setFamName('');
                    setFamDob('');
                    setFamBlood('');
                  });
                }}
              >
                <Input required placeholder="Full name" value={famName} onChange={(e) => setFamName(e.target.value)} />
                <select className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={famRel} onChange={(e) => setFamRel(e.target.value as 'SPOUSE' | 'CHILD' | 'PARENT' | 'DEPENDENT')}>
                  <option value="SPOUSE">Spouse</option>
                  <option value="CHILD">Child</option>
                  <option value="PARENT">Parent</option>
                  <option value="DEPENDENT">Dependent</option>
                </select>
                <Input type="date" value={famDob} onChange={(e) => setFamDob(e.target.value)} />
                <Input placeholder="Blood group (optional)" value={famBlood} onChange={(e) => setFamBlood(e.target.value)} />
                <Button type="submit" disabled={busy || !famName.trim()}>Add Family Profile</Button>
              </form>
              <div className="space-y-2">
                {family.map((m) => (
                  <div key={m.patientUuid} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                    <div>
                      <p className="font-semibold">{m.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {[m.relationship, m.dateOfBirth ? `DOB ${m.dateOfBirth}` : null, m.bloodGroup ? `Blood ${m.bloodGroup}` : null].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => void loadWorkspace(m.patientUuid)}>
                      Switch
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'ai' && (
        <div className="space-y-4">
          <NotificationBanner variant="warning">
            AI Health Assistant summarizes only your authorized Mana Health records with explicit source citations. It does not diagnose conditions, prescribe medications, or replace your doctor.
          </NotificationBanner>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card>
              <CardHeader><CardTitle>AI Consent & Sessions</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <label className="flex items-start gap-2 text-xs text-slate-700">
                  <input type="checkbox" checked={aiConsentAcked} onChange={(e) => setAiConsentAcked(e.target.checked)} className="mt-0.5" />
                  <span>I explicitly permit the AI Health Assistant to read this profile&apos;s authorized Mana health records and biomarkers.</span>
                </label>
                <Button size="sm" disabled={busy || !aiConsentAcked} onClick={() => void handleStartAiSession()}>
                  New Grounded Session
                </Button>
                <div className="space-y-1.5 pt-2">
                  {aiSessions.map((s) => (
                    <button
                      key={s.sessionUuid}
                      type="button"
                      onClick={() => setActiveSessionUuid(s.sessionUuid)}
                      className={`w-full rounded-lg border p-2 text-left text-xs ${
                        activeSessionUuid === s.sessionUuid ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200'
                      }`}
                    >
                      <p className="font-semibold">{s.title || 'Health Session'}</p>
                      <p className="text-slate-500">{s.updatedAt.slice(0, 10)}</p>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader><CardTitle>Ask About Your Health Records</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {!activeSessionUuid ? (
                  <EmptyState title="Start a consented AI session" description="Confirm AI permission on the left to ask about lab reports, historical changes, medications, or visit preparation." />
                ) : (
                  <>
                    <div className="max-h-96 space-y-3 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3">
                      {aiMessages.length === 0 ? (
                        <p className="text-xs text-slate-500">Try asking: &ldquo;Explain my latest Vitamin D change&rdquo; or &ldquo;Prepare questions for my doctor visit&rdquo;.</p>
                      ) : (
                        aiMessages.map((msg) => (
                          <div key={msg.id} className={`rounded-lg p-3 text-sm ${msg.role === 'USER' ? 'ml-8 bg-emerald-700 text-white' : 'mr-8 border bg-white text-slate-800'}`}>
                            <p className="whitespace-pre-line">{msg.content}</p>
                            {msg.sources && msg.sources.length > 0 && (
                              <div className="mt-2 border-t pt-2 text-xs text-slate-500">
                                Sources: {msg.sources.map((s) => `${s.title}${s.date ? ` (${s.date})` : ''}`).join(', ')}
                              </div>
                            )}
                            {msg.missingDataNotes && (
                              <p className="mt-1 text-xs text-amber-700">Missing data: {msg.missingDataNotes}</p>
                            )}
                            {msg.safetyNotice && (
                              <p className="mt-1 text-[11px] text-slate-500">{msg.safetyNotice}</p>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                    <form className="flex gap-2" onSubmit={handleAskAi}>
                      <Input
                        placeholder="Ask about a biomarker, report change, or visit prep…"
                        value={aiQuestion}
                        onChange={(e) => setAiQuestion(e.target.value)}
                      />
                      <Button type="submit" disabled={busy || !aiQuestion.trim()}>Ask</Button>
                    </form>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {!loading && tab === 'privacy' && (
        <div className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Share My Health Records (Granular Consent)</CardTitle></CardHeader>
              <CardContent>
                <form className="space-y-3" onSubmit={handleGrantConsent}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input required placeholder="Recipient name (e.g. Dr. Sharma)" value={granteeName} onChange={(e) => setGranteeName(e.target.value)} />
                    <select className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={granteeRole} onChange={(e) => setGranteeRole(e.target.value)}>
                      <option value="DOCTOR">Doctor</option>
                      <option value="HOSPITAL">Hospital</option>
                      <option value="LAB">Diagnostic Lab</option>
                      <option value="CAREGIVER">Caregiver</option>
                      <option value="TRAINER">Sports Trainer</option>
                    </select>
                    <Input placeholder="Recipient User ID (optional)" value={granteeUserId} onChange={(e) => setGranteeUserId(e.target.value)} />
                    <Input type="number" placeholder="Duration (days)" value={grantDays} onChange={(e) => setGrantDays(e.target.value)} />
                  </div>
                  <Input required placeholder="Purpose" value={grantPurpose} onChange={(e) => setGrantPurpose(e.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    {CONSENT_SCOPES.map((scope) => (
                      <label key={scope} className="flex items-center gap-1.5 rounded border px-2 py-1 text-xs">
                        <input type="checkbox" checked={grantScopes.includes(scope)} onChange={() => toggleScope(scope)} />
                        <span>{scope}</span>
                      </label>
                    ))}
                  </div>
                  <Button type="submit" disabled={busy || !granteeName.trim() || grantScopes.length === 0}>
                    Grant Consent
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Active Sharing Consents ({consents.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {consents.length === 0 ? (
                  <EmptyState title="No active shares" description="Your records remain private unless you explicitly grant time-bound consent." />
                ) : (
                  consents.map((c) => (
                    <div key={c.grantUuid} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                      <div>
                        <p className="font-semibold">{c.granteeName} <Badge>{c.granteeRole}</Badge></p>
                        <p className="text-xs text-slate-500">Scopes: {c.allowedScopes.join(', ')} · Purpose: {c.purpose}</p>
                        {c.validUntil && <p className="text-xs text-slate-400">Expires: {c.validUntil.slice(0, 10)}</p>}
                      </div>
                      {!c.revoked && (
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy}
                          onClick={() => void runAction('Sharing consent revoked.', async () => {
                            await hi.revokeConsent(c.grantUuid);
                          })}
                        >
                          Revoke
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Health Record Access Audit Log ({accessLogs.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {accessLogs.length === 0 ? (
                <EmptyState title="No access events logged" description="Every external or consented view of your records is logged here." />
              ) : (
                accessLogs.slice(0, 20).map((log) => (
                  <div key={log.id} className="flex items-center justify-between rounded border p-2 text-xs">
                    <span>{log.accessorType} #{log.accessorId} · {log.recordType} ({log.accessPurpose || 'VIEW'})</span>
                    <span className="text-slate-500">{log.accessedAt}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
