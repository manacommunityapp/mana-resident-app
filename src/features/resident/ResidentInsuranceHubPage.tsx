import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { unavailableReason } from '../../lib/availability';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from '../../lib/loadProblems';
import { LoadProblemsBanner } from '../../components/LoadProblemsBanner';

const ext = createPortalModulesApi(api);
type InsTab = 'catalogue' | 'policies' | 'claims-group' | 'consents';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

const NOTICE_VERSION = 'v1';

const POLICY_KINDS = [
  ['HEALTH', 'Health'],
  ['FAMILY_FLOATER', 'Family health'],
  ['PARENTS', 'Parents'],
  ['LIFE_TERM', 'Term life'],
  ['MOTOR_CAR', 'Car'],
  ['MOTOR_TWO_WHEELER', 'Two-wheeler'],
  ['HOME', 'Home'],
  ['TRAVEL', 'Travel'],
  ['PERSONAL_ACCIDENT', 'Personal accident'],
  ['OTHER', 'Other'],
] as const;

const CONSENT_NAMES: Record<string, string> = {
  QUOTE_SHARING: 'Sharing my details for quotes',
  POLICY_STORAGE: 'Storing my policies',
  CLAIMS_ASSISTANCE: 'Help with claims',
  GROUP_ENQUIRY: 'Group cover enquiries',
  MARKETING: 'Offers and news',
};

export default function ResidentInsuranceHubPage() {
  const [tab, setTab] = useState<InsTab>('catalogue');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const [catalogue, setCatalogue] = useState<PortalRecord[]>([]);
  const [policies, setPolicies] = useState<PortalRecord[]>([]);
  const [claims, setClaims] = useState<PortalRecord[]>([]);
  const [enquiries, setEnquiries] = useState<PortalRecord[]>([]);
  const [consents, setConsents] = useState<PortalRecord[]>([]);
  const [disabledError, setDisabledError] = useState<string | null>(null);

  const [policyNo, setPolicyNo] = useState('');
  const [insurerName, setInsurerName] = useState('');
  const [productName, setProductName] = useState('');
  const [policyCategory, setPolicyCategory] = useState('HEALTH');
  const [claimDesc, setClaimDesc] = useState('');
  const [claimType, setClaimType] = useState('CASHLESS');
  const [groupTitle, setGroupTitle] = useState('');
  const [groupScope, setGroupScope] = useState('GROUP_POLICY');
  const [groupCover, setGroupCover] = useState('GROUP_HEALTH');
  const [groupMembers, setGroupMembers] = useState('');
  const [groupContact, setGroupContact] = useState('PHONE');
  const [groupNotes, setGroupNotes] = useState('');
  const [agreed, setAgreed] = useState<Record<string, boolean>>({});

  /** The newest record of a purpose decides whether consent stands. */
  function activeConsent(purpose: string): PortalRecord | undefined {
    const latest = consents.filter((c) => c.purpose === purpose && c.partnerId == null).sort((a, b) => Number(b.id) - Number(a.id))[0];
    return latest?.eventType === 'GRANTED' ? latest : undefined;
  }

  /** Consent is recorded only after the resident ticked its box. */
  async function ensureConsent(purpose: string): Promise<unknown> {
    const existing = activeConsent(purpose);
    if (existing) return existing.id;
    const granted = await ext.grantInsuranceConsent({ purpose, noticeVersion: NOTICE_VERSION });
    return granted.id;
  }

  const mayUse = (purpose: string) => Boolean(activeConsent(purpose)) || Boolean(agreed[purpose]);

  function consentBox(purpose: string, text: string) {
    if (activeConsent(purpose)) return null;
    return (
      <label className="flex items-start gap-2 text-xs text-slate-600">
        <input type="checkbox" className="mt-0.5" checked={Boolean(agreed[purpose])} onChange={(e) => setAgreed((current) => ({ ...current, [purpose]: e.target.checked }))} />
        {text}
      </label>
    );
  }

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
        setProblems(NO_PROBLEMS);
      } else {
        setDisabledError(null);
        setProblems(findLoadProblems(['catalogue', 'policies', 'claims assistance', 'group enquiries', 'consents'], res));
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
    if (!policyNo.trim() || !insurerName.trim() || !productName.trim() || !mayUse('POLICY_STORAGE')) return;
    await runAction('Insurance policy saved to vault.', async () => {
      await ensureConsent('POLICY_STORAGE');
      await ext.addInsurancePolicy({ policyNumber: policyNo.trim(), insurerName: insurerName.trim(), productName: productName.trim(), category: policyCategory });
      setPolicyNo(''); setInsurerName(''); setProductName('');
    });
  }

  const activeConsents = Object.keys(CONSENT_NAMES).map(activeConsent).filter((c): c is PortalRecord => Boolean(c));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insurance Hub, Claims Assistance & Group Cover"
        description="Browse vetted insurance plans, store household policies, request quotes, submit claim assistance tickets, and manage DPDP insurer consents."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}
      {!disabledError ? <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} /> : null}

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Catalogue Plans" value={disabledError ? '—' : catalogue.length} />
        <StatCard label="Saved Policies" value={disabledError ? '—' : policies.length} />
        <StatCard label="Claims & Group" value={disabledError ? '—' : claims.length + enquiries.length} />
        <StatCard label="Active Consents" value={disabledError ? '—' : activeConsents.length} />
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
            <Card key={String(plan.productVersionId ?? idx)}><CardContent className="flex items-center justify-between gap-3 p-4 text-sm">
              <div>
                <p className="font-semibold">{textOf(plan, 'name', 'title')}</p>
                <p className="text-xs text-slate-500">{textOf(plan, 'category')} · {textOf(plan, 'insurerName')}</p>
              </div>
              {typeof plan.brochureUrl === 'string' && plan.brochureUrl.startsWith('https://') ? <a className="text-sm font-medium underline" href={plan.brochureUrl} target="_blank" rel="noreferrer">Brochure</a> : null}
            </CardContent></Card>
          ))}
        </div>
      )}

      {!loading && tab === 'policies' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Add Policy to Vault</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-3 md:grid-cols-3" onSubmit={handleAddPolicy}>
                <Input placeholder="Policy number" value={policyNo} onChange={(e) => setPolicyNo(e.target.value)} required />
                <Input placeholder="Insurer name" value={insurerName} onChange={(e) => setInsurerName(e.target.value)} required />
                <Input placeholder="Plan name" value={productName} onChange={(e) => setProductName(e.target.value)} required />
                <select aria-label="Kind of policy" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={policyCategory} onChange={(e) => setPolicyCategory(e.target.value)}>
                  {POLICY_KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                {consentBox('POLICY_STORAGE', 'I agree that Mana stores these policy details for me.')}
                <Button type="submit" disabled={busy || !mayUse('POLICY_STORAGE')}>Save Policy</Button>
              </form>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {policies.map((p, idx) => (
              <Card key={String(p.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(p, 'productName')}</p><p className="text-xs text-slate-500">{textOf(p, 'insurerName')} · {textOf(p, 'maskedPolicyNumber')}</p></div>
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
              <div className="flex flex-wrap gap-2">
                <select aria-label="Kind of claim" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={claimType} onChange={(e) => setClaimType(e.target.value)}>
                  <option value="CASHLESS">Cashless treatment</option>
                  <option value="REIMBURSEMENT">Reimbursement</option>
                  <option value="MOTOR">Vehicle</option>
                  <option value="HOME">Home</option>
                  <option value="OTHER">Other</option>
                </select>
                <Input placeholder="Claim details / hospital / policy" value={claimDesc} onChange={(e) => setClaimDesc(e.target.value)} />
                {consentBox('CLAIMS_ASSISTANCE', 'I agree that the insurance desk uses these details to help with my claim.')}
                <Button disabled={busy || !claimDesc.trim() || !mayUse('CLAIMS_ASSISTANCE')} onClick={() => void runAction('Claim assistance ticket opened.', async () => {
                  await ensureConsent('CLAIMS_ASSISTANCE');
                  await ext.createClaimAssistance({ claimType, description: claimDesc.trim() });
                  setClaimDesc('');
                })}>Request Help</Button>
              </div>
              {claims.map((c, idx) => (
                <div key={String(c.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(c, 'description', 'caseRef')}</span>
                  <Badge>{textOf(c, 'assistanceStatus')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Society Group Insurance Enquiries</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Society or group name" value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} />
                <select aria-label="Who is covered" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={groupScope} onChange={(e) => setGroupScope(e.target.value)}>
                  <option value="GROUP_POLICY">One policy for the group</option>
                  <option value="INDIVIDUAL_RESIDENT">Each resident</option>
                  <option value="COMMON_PROPERTY">Common property</option>
                </select>
                <select aria-label="Cover wanted" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={groupCover} onChange={(e) => setGroupCover(e.target.value)}>
                  <option value="GROUP_HEALTH">Health</option>
                  <option value="PERSONAL_ACCIDENT">Personal accident</option>
                  <option value="PROPERTY">Property</option>
                </select>
                <Input type="number" min="2" placeholder="Number of people" value={groupMembers} onChange={(e) => setGroupMembers(e.target.value)} className="max-w-40" />
                <select aria-label="Contact me by" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={groupContact} onChange={(e) => setGroupContact(e.target.value)}>
                  <option value="PHONE">Call me</option>
                  <option value="EMAIL">Email me</option>
                </select>
                <Input placeholder="Anything else (optional)" value={groupNotes} onChange={(e) => setGroupNotes(e.target.value)} />
                {consentBox('GROUP_ENQUIRY', 'I agree to be contacted about this group enquiry.')}
                <Button disabled={busy || !groupTitle.trim() || Number(groupMembers) < 2 || !mayUse('GROUP_ENQUIRY')} onClick={() => void runAction('Group enquiry sent.', async () => {
                  const consentId = await ensureConsent('GROUP_ENQUIRY');
                  await ext.createGroupEnquiry({
                    organisationName: groupTitle.trim(),
                    organisationType: 'Housing Society / RWA',
                    coverageScope: groupScope,
                    coverageSought: groupCover,
                    approxMembers: Number(groupMembers),
                    requirements: groupNotes.trim() || undefined,
                    contactMethod: groupContact,
                    consentId,
                  });
                  setGroupTitle('');
                  setGroupMembers('');
                  setGroupNotes('');
                })}>Enquire</Button>
              </div>
              {enquiries.map((eq, idx) => (
                <div key={String(eq.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(eq, 'organisationName')} · {textOf(eq, 'enquiryRef')}</span>
                  <Badge>{textOf(eq, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'consents' && (
        <div className="space-y-3">
          {activeConsent('QUOTE_SHARING') ? null : (
            <Button disabled={busy} onClick={() => void runAction('Insurer data sharing consent granted.', () => ext.grantInsuranceConsent({ purpose: 'QUOTE_SHARING', noticeVersion: NOTICE_VERSION }))}>
              Allow sharing my details for quotes
            </Button>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {activeConsents.length === 0 ? <EmptyState title="No active insurer consents" description="Data sharing consents granted to partner insurers appear here." /> : activeConsents.map((con, idx) => (
              <Card key={String(con.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{CONSENT_NAMES[String(con.purpose)] ?? textOf(con, 'purpose')}</p><p className="text-xs text-slate-500">Given on {textOf(con, 'createdAt').slice(0, 10)}</p></div>
                <Button size="sm" variant="outline" disabled={busy || con.id == null} onClick={() => con.id != null && void runAction('Consent withdrawn.', () => ext.withdrawInsuranceConsent(String(con.id)))}>Withdraw</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
