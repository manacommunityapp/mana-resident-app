import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from '../../lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from '../../lib/loadProblems';
import { LoadProblemsBanner } from '../../components/LoadProblemsBanner';

const ext = createPortalModulesApi(api);
type FinanceTab = 'pfm' | 'fd-gold' | 'mf-loans' | 'recharge-khata';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

function firstTenure(product: PortalRecord): { tenureMonths: number; rate: number } {
  const tenures = (Array.isArray(product.tenures) ? product.tenures : []) as Array<{ months?: number; rate?: number }>;
  return { tenureMonths: Number(tenures[0]?.months ?? 12), rate: Number(tenures[0]?.rate ?? product.interestRate ?? 0) };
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
  const [txnAccountId, setTxnAccountId] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountType, setAccountType] = useState('SAVINGS');
  const [accountBalance, setAccountBalance] = useState('');
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goldInr, setGoldInr] = useState('1000');
  const [rechargeNumber, setRechargeNumber] = useState('');
  const [rechargeOperator, setRechargeOperator] = useState('');
  const [rechargeCircle, setRechargeCircle] = useState('');
  const [rechargeType, setRechargeType] = useState('PREPAID');
  const [rechargePlan, setRechargePlan] = useState('');
  const [plans, setPlans] = useState<PortalRecord[]>([]);
  const [khataName, setKhataName] = useState('');
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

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
      const names = ['personal finance dashboard', 'accounts', 'budgets', 'transactions', 'savings goals', ...(canViewSimulations ? ['FD products', 'my FDs', 'gold price', 'gold holdings', 'mutual funds', 'mutual fund holdings', 'loan offers', 'my loans'] : []), 'recharge operators', 'khata parties'];
      const tracked = [res[0], res[1], res[2], res[3], res[4], ...(canViewSimulations ? [res[5], res[6], res[7], res[8], res[9], res[10], res[11], res[12]] : []), res[13], res[14]];
      setProblems(findLoadProblems(names, tracked));
    } finally {
      setLoading(false);
    }
  }, [canViewSimulations]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const circlesOf = operators.find((op) => String(op.id) === rechargeOperator)?.circles;
  const circles = Array.isArray(circlesOf) ? circlesOf.map(String) : [];
  const chosenPlan = plans.find((plan) => String(plan.id) === rechargePlan);

  async function chooseOperator(operatorId: string) {
    setRechargeOperator(operatorId);
    setRechargeCircle('');
    setRechargePlan('');
    setPlans([]);
    if (!operatorId) return;
    try {
      const list = await api.get<PortalRecord[]>(`/v1/recharge/plans?operatorId=${encodeURIComponent(operatorId)}`);
      setPlans(Array.isArray(list) ? list : []);
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not load the plans.' });
    }
  }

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

  async function handleAddAccount(e: FormEvent) {
    e.preventDefault();
    if (!accountName.trim()) return;
    await runAction('Account added. You can now record expenses against it.', async () => {
      await api.post('/v1/personal-finance/accounts', { name: accountName.trim(), type: accountType, balance: Number(accountBalance) || 0 });
      setAccountName(''); setAccountBalance('');
    });
  }

  async function handleAddTransaction(e: FormEvent) {
    e.preventDefault();
    const accountId = txnAccountId || String(accounts[0]?.id ?? '');
    if (!txnTitle.trim() || !txnAmount || !accountId) return;
    await runAction('Expense/transaction recorded.', async () => {
      await ext.createPersonalTransaction({ description: txnTitle.trim(), amount: Number(txnAmount), type: 'EXPENSE', accountId });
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
      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Net Worth / Balance" value={`INR ${textOf(dash, 'netWorth', 'totalBalance')}`} />
        <StatCard label="Accounts" value={accounts.length} helper="Accounts you added" />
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
            <CardHeader><CardTitle>Your Accounts</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-slate-600">For your own records only. Nothing is linked to your bank.</p>
              <form className="flex flex-wrap gap-2" onSubmit={handleAddAccount}>
                <Input aria-label="Account name" placeholder="Account name" value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={80} required />
                <select aria-label="Kind of account" className="rounded-lg border px-3 py-2 text-sm" value={accountType} onChange={(e) => setAccountType(e.target.value)}>
                  <option value="SAVINGS">Savings</option>
                  <option value="CHECKING">Current</option>
                  <option value="CASH">Cash</option>
                </select>
                <Input aria-label="Current balance in INR" type="number" step="0.01" placeholder="Balance INR (0 if blank)" value={accountBalance} onChange={(e) => setAccountBalance(e.target.value)} />
                <Button type="submit" disabled={busy || !accountName.trim()}>Add Account</Button>
              </form>
              {accounts.map((a) => (
                <div key={String(a.id)} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{textOf(a, 'name', 'bankName')}</span>
                  <strong>INR {textOf(a, 'balance')}</strong>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Record Transaction</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {accounts.length === 0 ? <p className="text-sm text-slate-600">Add an account first, then record what you spent from it.</p> : null}
              <form className="flex flex-wrap gap-2" onSubmit={handleAddTransaction}>
                <Input placeholder="Description" value={txnTitle} onChange={(e) => setTxnTitle(e.target.value)} required />
                <Input type="number" placeholder="Amount INR" value={txnAmount} onChange={(e) => setTxnAmount(e.target.value)} required />
                <select
                  aria-label="Paid from account"
                  className="rounded-lg border px-3 py-2 text-sm"
                  value={txnAccountId || String(accounts[0]?.id ?? '')}
                  onChange={(e) => setTxnAccountId(e.target.value)}
                  required
                >
                  {accounts.length === 0 ? <option value="">No accounts yet</option> : null}
                  {accounts.map((a) => <option key={String(a.id)} value={String(a.id)}>{textOf(a, 'name', 'bankName')}</option>)}
                </select>
                <Button type="submit" disabled={busy || accounts.length === 0}>Add</Button>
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
                    <p className="font-semibold">{textOf(fd, 'bank', 'name')}</p>
                    <p className="text-xs text-slate-500">{textOf(fd, 'interestRate', 'rate')}% p.a. · {firstTenure(fd).tenureMonths} months</p>
                  </div>
                  <Button size="sm" disabled={busy} onClick={() => void runAction('FD booking submitted.', () => ext.bookFd({ productId: fd.id, principal: 10000, ...firstTenure(fd) }))}>Book INR 10k</Button>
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
                <Button disabled={busy} onClick={() => void runAction('Digital gold purchased.', () => ext.buyGold({ amount_inr: Number(goldInr) || 1000, purity: '24K' }))}>Buy Gold</Button>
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
                  <Button size="sm" disabled={busy} onClick={() => void runAction('SIP/investment initiated.', () => ext.investMutualFund({ fund_id: f.id, amount: 2000, type: 'LUMPSUM' }))}>Invest INR 2k</Button>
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
              <Input inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" value={rechargeNumber} onChange={(e) => setRechargeNumber(e.target.value.replace(/\D/g, ''))} />
              <div className="flex flex-wrap gap-2">
                <select aria-label="Operator" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={rechargeOperator} onChange={(e) => void chooseOperator(e.target.value)}>
                  <option value="">Operator</option>
                  {operators.map((op) => <option key={String(op.id)} value={String(op.id)}>{textOf(op, 'name')}</option>)}
                </select>
                <select aria-label="Circle" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={rechargeCircle} disabled={!rechargeOperator} onChange={(e) => setRechargeCircle(e.target.value)}>
                  <option value="">Circle</option>
                  {circles.map((circle) => <option key={circle} value={circle}>{circle}</option>)}
                </select>
                <select aria-label="Connection type" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={rechargeType} onChange={(e) => setRechargeType(e.target.value)}>
                  <option value="PREPAID">Prepaid</option>
                  <option value="POSTPAID">Postpaid</option>
                </select>
              </div>
              <select aria-label="Plan" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={rechargePlan} disabled={!rechargeOperator} onChange={(e) => setRechargePlan(e.target.value)}>
                <option value="">Plan</option>
                {plans.map((plan) => <option key={String(plan.id)} value={String(plan.id)}>INR {textOf(plan, 'price')} · {textOf(plan, 'validity')} · {textOf(plan, 'data')}</option>)}
              </select>
              <Button
                disabled={busy || rechargeNumber.length !== 10 || !chosenPlan || !rechargeCircle}
                onClick={() => chosenPlan && void runAction('Recharge saved as pending. No payment has been taken.', () => ext.initiateRecharge({
                  mobileNumber: rechargeNumber,
                  operatorId: rechargeOperator,
                  circle: rechargeCircle,
                  planId: chosenPlan.id,
                  amount: Number(chosenPlan.price),
                  rechargeType,
                }))}
              >
                Request recharge
              </Button>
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
