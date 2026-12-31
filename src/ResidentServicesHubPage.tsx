import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

interface SplitBill {
  id: string;
  title: string;
  total_amount: number;
  pending_amount: number;
  status: string;
  category?: string;
}

interface EvCharger {
  id: string | number;
  name?: string;
  chargerCode?: string;
  status?: string;
  powerKw?: number;
}

interface InsurancePolicy {
  id: string | number;
  policyNumber?: string;
  providerName?: string;
  category?: string;
  status?: string;
}

export default function ResidentServicesHubPage({ memberName = 'Me' }: { memberName?: string }) {
  const [splits, setSplits] = useState<SplitBill[]>([]);
  const [chargers, setChargers] = useState<EvCharger[]>([]);
  const [policies, setPolicies] = useState<InsurancePolicy[]>([]);
  const [splitTitle, setSplitTitle] = useState('');
  const [splitTotal, setSplitTotal] = useState('');
  const [splitWith, setSplitWith] = useState('');
  const [chatPrompt, setChatPrompt] = useState('');
  const [chatReply, setChatReply] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, ch, pol] = await Promise.all([
        api.get<SplitBill[]>('/v1/split/my-splits').catch(() => []),
        api.get<EvCharger[]>('/parking/ev/chargers').catch(() => []),
        api.get<InsurancePolicy[]>('/insurance/policies').catch(() => []),
      ]);
      setSplits(Array.isArray(s) ? s : []);
      setChargers(Array.isArray(ch) ? ch : []);
      setPolicies(Array.isArray(pol) ? pol : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createSplit(event: FormEvent) {
    event.preventDefault();
    const others = splitWith.split(',').map((name) => name.trim()).filter(Boolean);
    if (!splitTitle.trim() || !Number(splitTotal) || others.length === 0) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const share = Math.round((Number(splitTotal) / (others.length + 1)) * 100) / 100;
      await api.post('/v1/split/create', {
        title: splitTitle.trim(),
        total_amount: Number(splitTotal),
        split_type: 'EQUAL',
        category: 'OTHER',
        // The first person is the one who creates the split.
        members: [memberName, ...others].map((name) => ({ name, share_amount: share })),
      });
      setSplitTitle('');
      setSplitTotal('');
      setSplitWith('');
      setNotice('Split bill created.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the split.');
    } finally {
      setBusy(false);
    }
  }

  async function askAi(event: FormEvent) {
    event.preventDefault();
    if (!chatPrompt.trim()) return;
    setBusy(true);
    try {
      const res = await api.post<{ reply?: string; message?: string }>('/ai/chat', { message: chatPrompt.trim() });
      setChatReply(res?.reply || res?.message || 'Response received from Mana AI Concierge.');
      setChatPrompt('');
    } catch {
      setChatReply('AI Concierge service is currently disabled in this environment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Split Bills, EV & Assistant"
        description="Split shared resident expenses, check EV charger availability, ask the Mana AI concierge, and review policies."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Split Bills" value={String(splits.length)} />
        <StatCard label="EV Chargers" value={String(chargers.length)} />
        <StatCard label="Insurance Policies" value={String(policies.length)} />
      </div>

      {loading ? <Spinner label="Loading resident tools" /> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Split Shared Expense</h2>
            <form className="grid gap-2 sm:grid-cols-2" onSubmit={createSplit}>
              <Input required placeholder="Expense title (e.g. Badminton Lights)" value={splitTitle} onChange={(e) => setSplitTitle(e.target.value)} />
              <Input required type="number" min="1" placeholder="Total ₹" value={splitTotal} onChange={(e) => setSplitTotal(e.target.value)} />
              <Input required placeholder="Split with (names, separated by commas)" value={splitWith} onChange={(e) => setSplitWith(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Create split</Button>
            </form>
            {splits.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded border p-2.5 text-sm">
                <span><strong>{s.title}</strong> · ₹{s.total_amount}</span>
                <Badge variant={s.status === 'SETTLED' ? 'success' : 'warning'}>{s.status}</Badge>
              </div>
            ))}
          </CardContent></Card>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Mana AI Community Assistant</h2>
            <form className="flex gap-2" onSubmit={askAi}>
              <Input required placeholder="Ask about dues, bookings, or society rules..." value={chatPrompt} onChange={(e) => setChatPrompt(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Ask AI</Button>
            </form>
            {chatReply ? <p className="rounded bg-slate-50 p-3 text-sm text-slate-700">{chatReply}</p> : null}
          </CardContent></Card>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Community EV Chargers ({chargers.length})</h2>
            {chargers.length === 0 ? <p className="text-sm text-slate-600">No EV chargers listed.</p> : chargers.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded border p-2.5 text-sm">
                <span>{c.name || c.chargerCode || `Charger #${c.id}`}</span>
                <Badge variant={c.status === 'AVAILABLE' ? 'success' : 'warning'}>{c.status || 'ONLINE'}</Badge>
              </div>
            ))}
          </CardContent></Card>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Insurance Vault ({policies.length})</h2>
            {policies.length === 0 ? <p className="text-sm text-slate-600">No linked insurance policies.</p> : policies.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded border p-2.5 text-sm">
                <span>{p.providerName || 'Policy'} · {p.policyNumber || p.id}</span>
                <Badge>{p.status || 'ACTIVE'}</Badge>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
