import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';

interface PropertyUnit {
  id: string;
  unitNumber: string;
  tower: string;
  floor: number;
  carpetAreaSqFt?: number;
  configuration?: string;
  ownershipType: string;
  currentTenant?: { name: string; phone: string; leaseEndDate: string; monthlyRent: number };
}

interface NocRecord {
  id: string;
  unitNumber: string;
  residentName: string;
  type: 'MOVE_IN' | 'MOVE_OUT';
  scheduledDate: string;
  timeSlot?: string;
  status: string;
  notes?: string;
}

interface FlatDocument {
  id: string;
  title: string;
  category: string;
  fileSize?: string;
  lastUpdated?: string;
}

interface TowerSummary {
  tower: string;
  totalFloors: number;
  totalUnits: number;
  occupiedCount: number;
  vacantCount: number;
  rentedCount: number;
}

interface AiInsight {
  id: string;
  type: string;
  title: string;
  insight: string;
  recommendation: string;
  confidenceScore?: number;
}

function asArray<T>(data: unknown, nestedKey?: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && nestedKey && Array.isArray((data as Record<string, unknown>)[nestedKey])) {
    return (data as Record<string, unknown>)[nestedKey] as T[];
  }
  return [];
}

export default function ResidentPropertyPage() {
  const [properties, setProperties] = useState<PropertyUnit[]>([]);
  const [nocs, setNocs] = useState<NocRecord[]>([]);
  const [documents, setDocuments] = useState<FlatDocument[]>([]);
  const [towers, setTowers] = useState<TowerSummary[]>([]);
  const [insights, setInsights] = useState<AiInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const [nocType, setNocType] = useState<'MOVE_IN' | 'MOVE_OUT'>('MOVE_IN');
  const [unitNumber, setUnitNumber] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [propsRes, nocsRes, docsRes, towersRes, aiRes] = await Promise.allSettled([
        api.get<PropertyUnit[]>('/cpos/properties/mine'),
        api.get<{ content?: NocRecord[] } | NocRecord[]>('/cpos/nocs'),
        api.get<{ content?: FlatDocument[] } | FlatDocument[]>('/cpos/documents'),
        api.get<{ towers?: TowerSummary[] } | TowerSummary[]>('/cpos/towers/summary'),
        api.get<{ insights?: AiInsight[] } | AiInsight[]>('/cpos/ai-insights'),
      ]);
      setProblems(findLoadProblems(['my units', 'move-in/out NOCs', 'flat documents', 'tower summary', 'AI insights'], [propsRes, nocsRes, docsRes, towersRes, aiRes]));
      if (propsRes.status === 'fulfilled') {
        const list = asArray<PropertyUnit>(propsRes.value);
        setProperties(list);
        if (list[0]?.unitNumber && !unitNumber) setUnitNumber(list[0].unitNumber);
      }
      if (nocsRes.status === 'fulfilled') setNocs(asArray<NocRecord>(nocsRes.value, 'content'));
      if (docsRes.status === 'fulfilled') setDocuments(asArray<FlatDocument>(docsRes.value, 'content'));
      if (towersRes.status === 'fulfilled') setTowers(asArray<TowerSummary>(towersRes.value, 'towers'));
      if (aiRes.status === 'fulfilled') setInsights(asArray<AiInsight>(aiRes.value, 'insights'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load property details.');
    } finally {
      setLoading(false);
    }
  }, [unitNumber]);

  useEffect(() => { void load(); }, [load]);

  async function submitNoc(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!unitNumber.trim() || !scheduledDate.trim()) {
      setError('Unit number and scheduled date are required.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.post('/cpos/nocs', {
        unitNumber: unitNumber.trim(),
        type: nocType,
        scheduledDate: scheduledDate.trim(),
        notes: notes.trim() || undefined,
      });
      setScheduledDate('');
      setNotes('');
      setNotice('Move-in/out NOC request submitted.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit NOC request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="My Property & NOCs"
          description="Your units, active leases, move-in/out NOC clearances, flat documents, and tower directory."
        />
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>
      </div>

      {error && <NotificationBanner variant="error" title="Property error">{error}</NotificationBanner>}
      {notice && <NotificationBanner variant="success" title="Updated">{notice}</NotificationBanner>}
      <LoadProblemsBanner problems={problems} onRetry={() => void load()} />

      {loading ? (
        <Spinner label="Loading property workspace" />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {properties.map((unit) => (
              <Card key={unit.id}>
                <CardContent className="space-y-2 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">Unit {unit.unitNumber}</h2>
                    <Badge variant={unit.ownershipType === 'RENTED_OUT' ? 'warning' : 'success'}>
                      {unit.ownershipType.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <p className="text-sm text-slate-600">
                    {unit.tower} · Floor {unit.floor}
                    {unit.configuration ? ` · ${unit.configuration}` : ''}
                    {unit.carpetAreaSqFt ? ` · ${unit.carpetAreaSqFt} sq.ft` : ''}
                  </p>
                  {unit.currentTenant && (
                    <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                      Tenant: <strong>{unit.currentTenant.name}</strong> ({unit.currentTenant.phone}) · Rent ₹
                      {unit.currentTenant.monthlyRent.toLocaleString()}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardContent className="space-y-4 p-5">
                <h2 className="font-semibold">Request Move-In / Move-Out NOC</h2>
                <form className="space-y-3" onSubmit={(e) => void submitNoc(e)}>
                  <div className="flex gap-2">
                    {(['MOVE_IN', 'MOVE_OUT'] as const).map((t) => (
                      <Button
                        key={t}
                        type="button"
                        size="sm"
                        variant={nocType === t ? 'primary' : 'outline'}
                        onClick={() => setNocType(t)}
                      >
                        {t.replace(/_/g, ' ')}
                      </Button>
                    ))}
                  </div>
                  <label className="block space-y-1 text-sm font-medium">
                    <span>Unit Number</span>
                    <Input
                      placeholder="e.g. A-1204"
                      value={unitNumber}
                      onChange={(e) => setUnitNumber(e.target.value)}
                    />
                  </label>
                  <label className="block space-y-1 text-sm font-medium">
                    <span>Scheduled Date</span>
                    <Input
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                    />
                  </label>
                  <label className="block space-y-1 text-sm font-medium">
                    <span>Notes (optional)</span>
                    <Input
                      placeholder="Freight lift timing or mover details"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </label>
                  <Button type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit NOC Request'}</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-semibold">My NOC Requests ({nocs.length})</h2>
                {nocs.length === 0 ? (
                  <p className="text-sm text-slate-600">No NOC requests filed yet.</p>
                ) : (
                  <ul className="divide-y">
                    {nocs.map((noc) => (
                      <li key={noc.id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{noc.type.replace(/_/g, ' ')} · Unit {noc.unitNumber}</span>
                          <Badge variant={noc.status === 'APPROVED' || noc.status === 'COMPLETED' ? 'success' : 'warning'}>
                            {noc.status}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500">Scheduled: {noc.scheduledDate}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-semibold">Flat &amp; Society Documents ({documents.length})</h2>
                {documents.length === 0 ? (
                  <p className="text-sm text-slate-600">No documents available in your vault.</p>
                ) : (
                  <ul className="divide-y">
                    {documents.map((doc) => (
                      <li key={doc.id} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
                        <div>
                          <div className="font-medium">{doc.title}</div>
                          <div className="text-xs text-slate-500">{doc.category}</div>
                        </div>
                        <span className="text-xs text-slate-500">{doc.lastUpdated || '—'}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-semibold">Tower Occupancy Overview ({towers.length})</h2>
                {towers.length === 0 ? (
                  <p className="text-sm text-slate-600">No tower directory data available.</p>
                ) : (
                  <ul className="divide-y">
                    {towers.map((tw) => (
                      <li key={tw.tower} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
                        <span className="font-medium">{tw.tower}</span>
                        <span className="text-xs text-slate-600">
                          {tw.occupiedCount} occ · {tw.rentedCount} rented · {tw.vacantCount} vacant ({tw.totalUnits} total)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {insights.length > 0 && (
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-semibold">Property Insights</h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {insights.map((ai) => (
                    <div key={ai.id} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between">
                        <Badge variant="info">{ai.type}</Badge>
                        {ai.confidenceScore != null && <span className="text-xs text-emerald-700">{ai.confidenceScore}% confidence</span>}
                      </div>
                      <div className="mt-1 font-medium">{ai.title}</div>
                      <p className="text-xs text-slate-600">{ai.insight}</p>
                      <p className="mt-1 text-xs font-medium text-emerald-800">{ai.recommendation}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
