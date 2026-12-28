import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { unavailableReason } from '../../lib/availability';

const ext = createPortalModulesApi(api);
type InsTab = 'catalogue' | 'policies' | 'claims-group' | 'consents';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function ResidentInsuranceHubPage() {
  const [tab, setTab] = useState<InsTab>('catalogue');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [catalogue, setCatalogue] = useState<PortalRecord[]>([]);
  const [policies, setPolicies] = useState<PortalRecord[]>([]);
  const [claims, setClaims] = useState<PortalRecord[]>([]);
  const [enquiries, setEnquiries] = useState<PortalRecord[]>([]);
  const [consents, setConsents] = useState<PortalRecord[]>([]);
  const [disabledError, setDisabledError] = useState<string | null>(null);

  const [policyNo, setPolicyNo] = useState('');
  const [providerName, setProviderName] = useState('');
  const [policyCategory, setPolicyCategory] = useState('HEALTH');
  const [claimDesc, setClaimDesc] = useState('');
  const [groupTitle, setGroupTitle] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listInsuranceCatalogue(),
        ext.listInsurancePolicies(),
        ext.listClaimsAssistance(),
        ext.listGroupEnquiries(),
        ext.listInsuranceConsents(),
      ]);
      if (res[0].status === 'fulfilled') setCatalogue(res[0].value);
      if (res[1].status === 'fulfilled') setPolicies(res[1].value);
      if (res[2].status === 'fulfilled') setClaims(res[2].value);
      if (res[3].status === 'fulfilled') setEnquiries(res[3].value);
      if (res[4].status === 'fulfilled') setConsents(res[4].value);
      const allFailed = res.every((r) => r.status === 'rejected');
      if (allFailed) {
        const firstErr = (res[0] as PromiseRejectedResult).reason;
        setDisabledError(unavailableReason(firstErr, 'Insurance'));
      } else {
        setDisabledError(null);
      }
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

  async function handleAddPolicy(e: FormEvent) {
    e.preventDefault();
    if (!policyNo.trim()) return;
    await runAction('Insurance policy saved to vault.', async () => {
      await ext.addInsurancePolicy({ policyNumber: policyNo.trim(), providerName: providerName.trim(), category: policyCategory });
      setPolicyNo(''); setProviderName('');
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insurance Hub, Claims Assistance & Group Cover"
        description="Browse vetted insurance plans, store household policies, request quotes, submit claim assistance tickets, and manage DPDP insurer consents."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Catalogue Plans" value={disabledError ? '—' : catalogue.length} />
        <StatCard label="Saved Policies" value={disabledError ? '—' : policies.length} />
        <StatCard label="Claims & Group" value={disabledError ? '—' : claims.length + enquiries.length} />
        <StatCard label="Active Consents" value={disabledError ? '—' : consents.length} />
      </div>

      {!loading && disabledError ? (
        <Card><CardContent className="p-6"><EmptyState title="Insurance Hub unavailable" description={disabledError} /></CardContent></Card>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['catalogue', 'Plans & Quotes'],
            ['policies', 'My Policies Vault'],
            ['claims-group', 'Claims & Group Cover'],
            ['consents', 'Insurer Consents'],
          ] as Array<[InsTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading insurance hub" /></div> : null}

      {!loading && tab === 'catalogue' && (
        <div className="grid gap-3 md:grid-cols-2">
          {catalogue.length === 0 ? <EmptyState title="No catalogue products" description="Insurance partner products appear here." /> : catalogue.map((plan, idx) => (
            <Card key={String(plan.id ?? idx)}><CardContent className="flex items-center justify-between gap-3 p-4 text-sm">
              <div>
                <p className="font-semibold">{textOf(plan, 'name', 'title')}</p>
                <p className="text-xs text-slate-500">{textOf(plan, 'category', 'providerName')}</p>
              </div>
              <Button size="sm" disabled={busy} onClick={() => void runAction('Quote request submitted.', () => ext.requestInsuranceQuote({ productId: plan.id, category: textOf(plan, 'category') }))}>Request Quote</Button>
            </CardContent></Card>
          ))}
        </div>
      )}

      {!loading && tab === 'policies' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Add Policy to Vault</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-3 md:grid-cols-4" onSubmit={handleAddPolicy}>
                <Input placeholder="Policy number" value={policyNo} onChange={(e) => setPolicyNo(e.target.value)} required />
                <Input placeholder="Insurer name" value={providerName} onChange={(e) => setProviderName(e.target.value)} />
                <Input placeholder="Category (HEALTH/HOME/MOTOR)" value={policyCategory} onChange={(e) => setPolicyCategory(e.target.value)} />
                <Button type="submit" disabled={busy}>Save Policy</Button>
              </form>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {policies.map((p, idx) => (
              <Card key={String(p.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(p, 'policyNumber', 'name')}</p><p className="text-xs text-slate-500">{textOf(p, 'providerName', 'category')}</p></div>
                <Badge>{textOf(p, 'status')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'claims-group' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Claims Assistance Desk</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input placeholder="Claim details / hospital / policy" value={claimDesc} onChange={(e) => setClaimDesc(e.target.value)} />
                <Button disabled={busy || !claimDesc.trim()} onClick={() => void runAction('Claim assistance ticket opened.', async () => {
                  await ext.createClaimAssistance({ description: claimDesc.trim() });
                  setClaimDesc('');
                })}>Request Help</Button>
              </div>
              {claims.map((c, idx) => (
                <div key={String(c.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(c, 'description', 'claimNumber')}</span>
                  <Badge>{textOf(c, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Society Group Insurance Enquiries</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input placeholder="Group cover enquiry (e.g. Tower Senior Care)" value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} />
                <Button disabled={busy || !groupTitle.trim()} onClick={() => void runAction('Group enquiry sent.', async () => {
                  await ext.createGroupEnquiry({ notes: groupTitle.trim(), category: 'GROUP_HEALTH' });
                  setGroupTitle('');
                })}>Enquire</Button>
              </div>
              {enquiries.map((eq, idx) => (
                <div key={String(eq.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(eq, 'notes', 'category')}</span>
                  <Badge>{textOf(eq, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'consents' && (
        <div className="space-y-3">
          <Button disabled={busy} onClick={() => void runAction('Insurer data sharing consent granted.', () => ext.grantInsuranceConsent({ scope: 'QUOTE_COMPARISON' }))}>
            Grant Quote Comparison Consent
          </Button>
          <div className="grid gap-3 md:grid-cols-2">
            {consents.length === 0 ? <EmptyState title="No active insurer consents" description="Data sharing consents granted to partner insurers appear here." /> : consents.map((con, idx) => (
              <Card key={String(con.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(con, 'scope', 'partnerName')}</p><p className="text-xs text-slate-500">Status: {textOf(con, 'status')}</p></div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Consent withdrawn.', () => ext.withdrawInsuranceConsent(String(con.id ?? idx)))}>Withdraw</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
