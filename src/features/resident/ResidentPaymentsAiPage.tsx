import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { isSwitchedOffError, unavailableReason } from '../../lib/availability';

const ext = createPortalModulesApi(api);
export type PaymentsAiTab = 'upi' | 'ai-chat' | 'mkit';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function ResidentPaymentsAiPage({ initialTab = 'upi' }: { initialTab?: PaymentsAiTab }) {
  const [tab, setTab] = useState<PaymentsAiTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  // UPI History & Deep-link Builder
  const [txns, setTxns] = useState<PortalRecord[]>([]);
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [upiAmount, setUpiAmount] = useState('');
  const [upiNote, setUpiNote] = useState('');
  const [upiUri, setUpiUri] = useState('');

  // AI Chat
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);

  // mKit Calculators
  const [principal, setPrincipal] = useState('500000');
  const [annualRate, setAnnualRate] = useState('8.5');
  const [months, setMonths] = useState('60');
  const [unitsKwh, setUnitsKwh] = useState('250');
  const [ratePerKwh, setRatePerKwh] = useState('7.5');
  const [sqFt, setSqFt] = useState('1200');
  const [staffBase, setStaffBase] = useState('6000');
  const [staffPresentDays, setStaffPresentDays] = useState('28');

  useEffect(() => { setTab(initialTab); }, [initialTab]);

  const loadTxns = useCallback(async () => {
    setLoading(true);
    try {
      const list = await ext.listMyPaymentTransactions().catch(() => []);
      setTxns(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadTxns(); }, [loadTxns]);

  function handleBuildUpi(e: FormEvent) {
    e.preventDefault();
    const amt = Number(upiAmount);
    if (!upiId.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const tr = `MANA-WEB-${Date.now()}`;
    const uri = `upi://pay?pa=${encodeURIComponent(upiId.trim())}&pn=${encodeURIComponent(payeeName.trim() || 'Mana Resident')}&am=${amt.toFixed(2)}&cu=INR&tr=${tr}${upiNote.trim() ? `&tn=${encodeURIComponent(upiNote.trim())}` : ''}`;
    setUpiUri(uri);
    setNotice({ variant: 'success', text: 'UPI payment intent generated. Open in any mobile UPI app or scan on phone.' });
  }

  async function handleAskAi(e: FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const question = chatInput.trim();
    setChatInput('');
    setMessages((prev) => [...prev, { role: 'user', text: question }]);
    setBusy(true);
    try {
      const res = await api.post<PortalRecord>('/ai/chat', { message: question });
      const reply = textOf(res, 'reply', 'answer', 'message', 'response');
      setMessages((prev) => [...prev, { role: 'assistant', text: reply === '-' ? JSON.stringify(res) : reply }]);
    } catch (err) {
      const msg = isSwitchedOffError(err)
        ? 'AI Concierge is currently switched off in this environment.'
        : unavailableReason(err, 'AI Concierge');
      setMessages((prev) => [...prev, { role: 'assistant', text: msg }]);
    } finally {
      setBusy(false);
    }
  }

  // mKit calculations
  const p = Number(principal) || 0;
  const r = (Number(annualRate) || 0) / 12 / 100;
  const n = Math.max(Number(months) || 1, 1);
  const emi = r === 0 ? p / n : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const estElectricity = (Number(unitsKwh) || 0) * (Number(ratePerKwh) || 0);
  const sqMeters = (Number(sqFt) || 0) * 0.092903;
  const staffPayable = ((Number(staffBase) || 0) / 30) * (Number(staffPresentDays) || 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="UPI Payments, AI Concierge & Resident mKit"
        description="View payment & UPI ledger history, generate UPI payment links, chat with Mana AI Concierge, and calculate EMI, EB bills, area conversions, and staff payouts."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['upi', 'UPI Pay & History'],
            ['ai-chat', 'AI Concierge Chat'],
            ['mkit', 'mKit Utilities'],
          ] as Array<[PaymentsAiTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {tab === 'upi' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>UPI Payment Link / Scan-to-Pay Intent</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form className="space-y-3" onSubmit={handleBuildUpi}>
                <Input placeholder="Payee UPI ID (e.g. name@upi)" value={upiId} onChange={(e) => setUpiId(e.target.value)} required />
                <Input placeholder="Payee name" value={payeeName} onChange={(e) => setPayeeName(e.target.value)} />
                <Input type="number" placeholder="Amount (INR)" value={upiAmount} onChange={(e) => setUpiAmount(e.target.value)} required />
                <Input placeholder="Note (optional)" value={upiNote} onChange={(e) => setUpiNote(e.target.value)} />
                <Button type="submit">Generate UPI Link</Button>
              </form>
              {upiUri ? (
                <div className="rounded-lg bg-slate-50 p-3 text-xs break-all">
                  <p className="font-semibold text-slate-700">Generated UPI Deep Link:</p>
                  <a href={upiUri} className="text-emerald-700 underline">{upiUri}</a>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>UPI & Payment History</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {loading ? <Spinner label="Loading transactions" /> : txns.length === 0 ? (
                <EmptyState title="No UPI/payment history yet" description="Maintenance, BBPS, and resident payment intents appear here." />
              ) : txns.slice(0, 12).map((t, idx) => (
                <div key={String(t.intentId ?? t.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <div>
                    <p className="font-medium">{textOf(t, 'domain', 'description', 'paymentRail')}</p>
                    <p className="text-xs text-slate-500">{textOf(t, 'receiptNumber', 'intentId')}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">INR {textOf(t, 'amount')}</p>
                    <Badge>{textOf(t, 'status')}</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'ai-chat' && (
        <Card>
          <CardHeader><CardTitle>Mana Community AI Concierge</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="max-h-96 space-y-3 overflow-y-auto rounded-lg border bg-slate-50 p-4">
              {messages.length === 0 ? (
                <p className="text-sm text-slate-500">Ask about society bylaws, gate passes, maintenance bills, booked amenities, or helpdesk tickets.</p>
              ) : messages.map((m, idx) => (
                <div key={idx} className={`rounded-lg p-3 text-sm ${m.role === 'user' ? 'ml-auto max-w-xl bg-emerald-700 text-white' : 'mr-auto max-w-xl bg-white border text-slate-800'}`}>
                  <p className="text-xs font-semibold opacity-75">{m.role === 'user' ? 'You' : 'Mana AI'}</p>
                  <p className="mt-1 whitespace-pre-wrap">{m.text}</p>
                </div>
              ))}
            </div>
            <form className="flex gap-2" onSubmit={handleAskAi}>
              <Input placeholder="Ask Mana AI..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} />
              <Button type="submit" disabled={busy || !chatInput.trim()}>{busy ? 'Thinking...' : 'Send'}</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === 'mkit' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Loan / Home EMI Calculator</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <Input type="number" placeholder="Principal" value={principal} onChange={(e) => setPrincipal(e.target.value)} />
                <Input type="number" placeholder="Rate %" value={annualRate} onChange={(e) => setAnnualRate(e.target.value)} />
                <Input type="number" placeholder="Months" value={months} onChange={(e) => setMonths(e.target.value)} />
              </div>
              <StatCard label="Estimated Monthly EMI" value={`INR ${Math.round(emi).toLocaleString('en-IN')}`} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Electricity Estimator</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" placeholder="Units (kWh)" value={unitsKwh} onChange={(e) => setUnitsKwh(e.target.value)} />
                <Input type="number" placeholder="Tariff / kWh" value={ratePerKwh} onChange={(e) => setRatePerKwh(e.target.value)} />
              </div>
              <StatCard label="Estimated EB Bill" value={`INR ${estElectricity.toFixed(2)}`} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Area Unit Converter</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Input type="number" placeholder="Square Feet" value={sqFt} onChange={(e) => setSqFt(e.target.value)} />
              <StatCard label="Equivalent Area" value={`${sqMeters.toFixed(2)} sq.m · ${((Number(sqFt) || 0) / 9).toFixed(2)} sq.yd`} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Domestic Staff Prorated Salary Calculator</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" placeholder="Monthly Salary INR" value={staffBase} onChange={(e) => setStaffBase(e.target.value)} />
                <Input type="number" placeholder="Present Days (/30)" value={staffPresentDays} onChange={(e) => setStaffPresentDays(e.target.value)} />
              </div>
              <StatCard label="Payable Salary" value={`INR ${Math.round(staffPayable).toLocaleString('en-IN')}`} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
