import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';

const ext = createPortalModulesApi(api);
type FinanceTab = 'pfm' | 'fd-gold' | 'mf-loans' | 'recharge-khata';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function ResidentPersonalFinancePage({
  canViewSimulations = false,
}: {
  canViewSimulations?: boolean;
}) {
  const [tab, setTab] = useState<FinanceTab>('pfm');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [dash, setDash] = useState<PortalRecord>({});
  const [accounts, setAccounts] = useState<PortalRecord[]>([]);
  const [budgets, setBudgets] = useState<PortalRecord[]>([]);
  const [txns, setTxns] = useState<PortalRecord[]>([]);
  const [goals, setGoals] = useState<PortalRecord[]>([]);
  const [fdProducts, setFdProducts] = useState<PortalRecord[]>([]);
  const [myFds, setMyFds] = useState<PortalRecord[]>([]);
  const [goldPrice, setGoldPrice] = useState<PortalRecord>({});
  const [goldHoldings, setGoldHoldings] = useState<PortalRecord[]>([]);
  const [funds, setFunds] = useState<PortalRecord[]>([]);
  const [mfHoldings, setMfHoldings] = useState<PortalRecord[]>([]);
  const [loanOffers, setLoanOffers] = useState<PortalRecord[]>([]);
  const [myLoans, setMyLoans] = useState<PortalRecord[]>([]);
  const [operators, setOperators] = useState<PortalRecord[]>([]);
  const [khataParties, setKhataParties] = useState<PortalRecord[]>([]);

  const [txnTitle, setTxnTitle] = useState('');
  const [txnAmount, setTxnAmount] = useState('');
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goldInr, setGoldInr] = useState('1000');
  const [rechargeNumber, setRechargeNumber] = useState('');
  const [rechargeAmount, setRechargeAmount] = useState('299');
  const [khataName, setKhataName] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.getPersonalFinanceDashboard(),
        ext.listPersonalAccounts(),
        ext.listPersonalBudgets(),
        ext.listPersonalTransactions(),
        ext.listPersonalGoals(),
        canViewSimulations ? ext.listFdProducts() : Promise.resolve([]),
        canViewSimulations ? ext.listMyFds() : Promise.resolve([]),
        canViewSimulations ? ext.getGoldPrice() : Promise.resolve({}),
        canViewSimulations ? ext.getGoldHoldings() : Promise.resolve([]),
        canViewSimulations ? ext.listMutualFunds() : Promise.resolve([]),
        canViewSimulations ? ext.getMutualFundHoldings() : Promise.resolve([]),
        canViewSimulations ? ext.listLoanOffers() : Promise.resolve([]),
        canViewSimulations ? ext.listMyLoans() : Promise.resolve([]),
        ext.listRechargeOperators(),
        ext.listPersonalKhataParties(),
      ]);
      if (res[0].status === 'fulfilled') setDash(res[0].value);
      if (res[1].status === 'fulfilled') setAccounts(res[1].value);
      if (res[2].status === 'fulfilled') setBudgets(res[2].value);
      if (res[3].status === 'fulfilled') setTxns(res[3].value);
      if (res[4].status === 'fulfilled') setGoals(res[4].value);
      if (res[5].status === 'fulfilled') setFdProducts(res[5].value);
      if (res[6].status === 'fulfilled') setMyFds(res[6].value);
      if (res[7].status === 'fulfilled') setGoldPrice(res[7].value);
      if (res[8].status === 'fulfilled') setGoldHoldings(res[8].value);
      if (res[9].status === 'fulfilled') setFunds(res[9].value);
      if (res[10].status === 'fulfilled') setMfHoldings(res[10].value);
      if (res[11].status === 'fulfilled') setLoanOffers(res[11].value);
      if (res[12].status === 'fulfilled') setMyLoans(res[12].value);
      if (res[13].status === 'fulfilled') setOperators(res[13].value);
      if (res[14].status === 'fulfilled') setKhataParties(res[14].value);
    } finally {
      setLoading(false);
    }
  }, [canViewSimulations]);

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

  async function handleAddTransaction(e: FormEvent) {
    e.preventDefault();
    if (!txnTitle.trim() || !txnAmount) return;
    await runAction('Expense/transaction recorded.', async () => {
      await ext.createPersonalTransaction({ description: txnTitle.trim(), amount: Number(txnAmount), type: 'EXPENSE' });
      setTxnTitle(''); setTxnAmount('');
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal Finance, Wealth & Khata"
        description="Track personal budgets and savings goals, book Fixed Deposits, buy Digital Gold, explore Mutual Funds & Loans, recharge, and manage personal Khata."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Net Worth / Balance" value={`INR ${textOf(dash, 'netWorth', 'totalBalance')}`} />
        <StatCard label="Accounts" value={accounts.length} helper="Linked financial accounts" />
        <StatCard label="Active Goals & FDs" value={goals.length + myFds.length} />
        <StatCard label="24K Gold Rate" value={`INR ${textOf(goldPrice, 'pricePerGram', 'buyPrice')}/g`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['pfm', 'Budgets, Txns & Goals'],
            ['fd-gold', 'Fixed Deposits & Gold'],
            ['mf-loans', 'Mutual Funds & Loans'],
            ['recharge-khata', 'Recharges & Khata'],
          ] as Array<[FinanceTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading personal finance studio" /></div> : null}

      {!loading && tab === 'pfm' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Record Transaction</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form className="flex flex-wrap gap-2" onSubmit={handleAddTransaction}>
                <Input placeholder="Description" value={txnTitle} onChange={(e) => setTxnTitle(e.target.value)} required />
                <Input type="number" placeholder="Amount INR" value={txnAmount} onChange={(e) => setTxnAmount(e.target.value)} required />
                <Button type="submit" disabled={busy}>Add</Button>
              </form>
              {txns.slice(0, 8).map((t, idx) => (
                <div key={String(t.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(t, 'description', 'category')}</span>
                  <strong>INR {textOf(t, 'amount')}</strong>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Savings Goals & Budgets</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Goal title" value={goalName} onChange={(e) => setGoalName(e.target.value)} />
                <Input type="number" placeholder="Target INR" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} />
                <Button disabled={busy || !goalName.trim()} onClick={() => void runAction('Savings goal created.', async () => {
                  await ext.createPersonalGoal({ name: goalName.trim(), targetAmount: Number(goalTarget) || 50000 });
                  setGoalName(''); setGoalTarget('');
                })}>Add Goal</Button>
              </div>
              {goals.map((g, idx) => (
                <div key={String(g.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(g, 'name', 'title')}</span>
                  <Badge>INR {textOf(g, 'targetAmount')}</Badge>
                </div>
              ))}
              {budgets.map((b, idx) => (
                <div key={'b-' + String(b.id ?? idx)} className="flex items-center justify-between rounded-lg bg-slate-50 p-2.5 text-xs">
                  <span>Budget: {textOf(b, 'category', 'name')}</span>
                  <span>Limit INR {textOf(b, 'limitAmount', 'amount')}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'fd-gold' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Fixed Deposit Products</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {fdProducts.map((fd, idx) => (
                <div key={String(fd.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <p className="font-semibold">{textOf(fd, 'name', 'bankName')}</p>
                    <p className="text-xs text-slate-500">{textOf(fd, 'interestRate', 'rate')}% p.a. · {textOf(fd, 'tenureMonths')} months</p>
                  </div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('FD booking submitted.', () => ext.bookFd({ productId: fd.id, amount: 10000 }))}>Book INR 10k</Button>
                </div>
              ))}
              {myFds.length > 0 && <p className="pt-2 text-xs font-semibold text-slate-600">My Active FDs: {myFds.length}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Digital Gold Vault</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input type="number" placeholder="Buy amount INR" value={goldInr} onChange={(e) => setGoldInr(e.target.value)} />
                <Button disabled={busy} onClick={() => void runAction('Digital gold purchased.', () => ext.buyGold({ amountInr: Number(goldInr) || 1000 }))}>Buy Gold</Button>
              </div>
              {goldHoldings.length === 0 ? <EmptyState title="No gold holdings yet" description="Start with as little as INR 100." /> : goldHoldings.map((h, idx) => (
                <div key={String(h.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(h, 'grams', 'quantity')} g</span>
                  <Badge variant="success">INR {textOf(h, 'currentValue', 'amountInr')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'mf-loans' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Mutual Funds & SIPs</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {funds.slice(0, 6).map((f, idx) => (
                <div key={String(f.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <p className="font-semibold">{textOf(f, 'fundName', 'name')}</p>
                    <p className="text-xs text-slate-500">NAV INR {textOf(f, 'nav')} · {textOf(f, 'category')}</p>
                  </div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('SIP/investment initiated.', () => ext.investMutualFund({ fundId: f.id, amount: 2000 }))}>Invest INR 2k</Button>
                </div>
              ))}
              {mfHoldings.length > 0 && <p className="text-xs text-slate-500">Existing MF folios: {mfHoldings.length}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Pre-Approved Credit & Loans</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {loanOffers.length === 0 && myLoans.length === 0 ? <EmptyState title="No active loan offers" description="Personalized resident loan offers appear here." /> : (
                <>
                  {loanOffers.map((l, idx) => (
                    <div key={String(l.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                      <span>{textOf(l, 'title', 'lenderName')}</span>
                      <Badge>Up to INR {textOf(l, 'maxAmount')}</Badge>
                    </div>
                  ))}
                  {myLoans.map((l, idx) => (
                    <div key={'ml-' + String(l.id ?? idx)} className="flex items-center justify-between rounded-lg bg-slate-50 p-2.5 text-xs">
                      <span>Loan #{textOf(l, 'id', 'accountNumber')}</span>
                      <span>INR {textOf(l, 'outstandingAmount', 'principal')}</span>
                    </div>
                  ))}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'recharge-khata' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Mobile / Utility Recharge</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-slate-500">Supported operators loaded: {operators.length}</p>
              <Input placeholder="Subscriber / Mobile number" value={rechargeNumber} onChange={(e) => setRechargeNumber(e.target.value)} />
              <Input type="number" placeholder="Amount INR" value={rechargeAmount} onChange={(e) => setRechargeAmount(e.target.value)} />
              <Button disabled={busy || !rechargeNumber.trim()} onClick={() => void runAction('Recharge request submitted.', () => ext.initiateRecharge({ subscriberNumber: rechargeNumber.trim(), amount: Number(rechargeAmount) || 299 }))}>Recharge Now</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Personal Khata Ledger</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input placeholder="Contact name" value={khataName} onChange={(e) => setKhataName(e.target.value)} />
                <Button disabled={busy || !khataName.trim()} onClick={() => void runAction('Khata party added.', async () => {
                  await ext.createPersonalKhataParty({ name: khataName.trim() });
                  setKhataName('');
                })}>Add Contact</Button>
              </div>
              {khataParties.map((p, idx) => (
                <div key={String(p.id ?? idx)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(p, 'name', 'partyName')}</span>
                  <Badge>INR {textOf(p, 'balance')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
