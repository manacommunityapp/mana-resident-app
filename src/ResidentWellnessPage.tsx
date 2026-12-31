import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type {
  WellnessBasketPlanSummary,
  WellnessClusterSummary,
  WellnessMenuWeekSummary,
  WellnessSubscriberSummary,
  WellnessSwapSummary,
  WellnessSwapWindowStatus,
} from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import ResidentWellnessTrackerPanel from './ResidentWellnessTrackerPanel';

const eco = createEcosystemApi(api);
const GOALS = ['WEIGHT_LOSS', 'MUSCLE_GAIN', 'DIABETIC_FRIENDLY', 'HEART_HEALTH', 'GENERAL_WELLNESS', 'KIDS_NUTRITION'] as const;
const PORTIONS = ['SMALL', 'STANDARD', 'LARGE'] as const;

export default function ResidentWellnessPage() {
  const [calories, setCalories] = useState('2000');
  const [waterMl, setWaterMl] = useState('2000');
  const [plans, setPlans] = useState<WellnessBasketPlanSummary[]>([]);
  const [subscription, setSubscription] = useState<WellnessSubscriberSummary | null>(null);
  const [menuWeek, setMenuWeek] = useState<WellnessMenuWeekSummary | null>(null);
  const [swapWindow, setSwapWindow] = useState<WellnessSwapWindowStatus | null>(null);
  const [mySwaps, setMySwaps] = useState<WellnessSwapSummary[]>([]);
  const [clusters, setClusters] = useState<WellnessClusterSummary[]>([]);

  const [planType, setPlanType] = useState('PREMIUM');
  const [portionSize, setPortionSize] = useState('STANDARD');
  const [goalType, setGoalType] = useState('WEIGHT_LOSS');
  const [dislikes, setDislikes] = useState('');
  const [block, setBlock] = useState('');
  const [flatNo, setFlatNo] = useState('');
  const [extraNotes, setExtraNotes] = useState('');
  const [pauseFrom, setPauseFrom] = useState('');
  const [pauseUntil, setPauseUntil] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prof, bp, sub, menu, win, swaps, cls] = await Promise.all([
        eco.getWellnessProfile().catch(() => null),
        eco.getWellnessBasketPlans().catch(() => []),
        eco.getWellnessSubscription().catch(() => null),
        eco.getWellnessMenuWeek().catch(() => null),
        eco.getWellnessSwapWindow().catch(() => null),
        eco.getMyWellnessSwaps().catch(() => []),
        eco.getWellnessClusters().catch(() => []),
      ]);
      const saved = prof as { dailyCalorieTarget?: number | null; dailyWaterTargetMl?: number | null } | null;
      if (saved?.dailyCalorieTarget) setCalories(String(saved.dailyCalorieTarget));
      if (saved?.dailyWaterTargetMl) setWaterMl(String(saved.dailyWaterTargetMl));
      setPlans(Array.isArray(bp) ? bp : []);
      setSubscription(sub);
      setMenuWeek(menu);
      setSwapWindow(win);
      setMySwaps(Array.isArray(swaps) ? swaps : []);
      setClusters(Array.isArray(cls) ? cls : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function saveGoals(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      // Saving replaces the whole profile, so the rest of it is sent back unchanged.
      const current = await api.get<Record<string, unknown>>('/wellness/profile');
      await api.put('/wellness/profile', { ...current, dailyCalorieTarget: Number(calories), dailyWaterTargetMl: Number(waterMl) });
      setNotice('Daily wellness targets updated.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save targets.');
    } finally {
      setBusy(false);
    }
  }

  async function subscribePlan(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const dislikedIngredients = dislikes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await eco.subscribeWellnessBasket({
        planType,
        portionSize,
        goalType,
        dislikedIngredients,
        block: block.trim() || undefined,
        flatNo: flatNo.trim() || undefined,
        extraNotes: extraNotes.trim() || undefined,
      });
      setSubscription(updated);
      setNotice(`Subscribed to ${updated.planType} Wellness Basket.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start subscription.');
    } finally {
      setBusy(false);
    }
  }

  async function pausePlan(event: FormEvent) {
    event.preventDefault();
    if (!pauseFrom || !pauseUntil) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await eco.pauseWellnessBasket({ pauseFrom, pauseUntil });
      setSubscription(updated);
      setNotice(`Subscription paused from ${pauseFrom} to ${pauseUntil}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not pause subscription.');
    } finally {
      setBusy(false);
    }
  }

  async function resumePlan() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await eco.resumeWellnessBasket();
      setSubscription(updated);
      setNotice('Subscription resumed.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not resume subscription.');
    } finally {
      setBusy(false);
    }
  }

  async function cancelPlan() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await eco.cancelWellnessBasket();
      setNotice('Subscription cancelled.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not cancel subscription.');
    } finally {
      setBusy(false);
    }
  }

  async function requestSwap(deliveryDate: string, originalProductId: number, requestedProductId: number) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await eco.requestWellnessSwap({ deliveryDate, originalProductId, requestedProductId });
      setNotice(`Swap submitted for ${deliveryDate}.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit menu swap.');
    } finally {
      setBusy(false);
    }
  }

  const primaryCluster = clusters[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wellness & Basket"
        description="Manage daily health goals, dietitian-curated Mon–Sat morning boxes, weekly swaps, and society delivery cluster progress."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Daily Targets</h2>
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={saveGoals}>
          <Input type="number" aria-label="Daily calories" placeholder="Daily calories" value={calories} onChange={(e) => setCalories(e.target.value)} />
          <Input type="number" aria-label="Daily water in ml" placeholder="Daily water (ml)" value={waterMl} onChange={(e) => setWaterMl(e.target.value)} />
          <Button type="submit" size="sm" disabled={busy}>Save goals</Button>
        </form>
      </CardContent></Card>

      <ResidentWellnessTrackerPanel />

      {primaryCluster ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Society Cluster" value={primaryCluster.societyName} />
          <StatCard label="Cluster Status" value={primaryCluster.status} />
          <StatCard label="Subscribers" value={`${primaryCluster.currentSubscriberCount} / ${primaryCluster.activationThreshold}`} />
        </div>
      ) : null}

      {loading ? <Spinner label="Loading wellness basket" /> : (
        <>
          {subscription ? (
            <Card><CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold">Your Subscription ({subscription.planType})</h2>
                  <p className="text-sm text-slate-600">
                    Portion: {subscription.portionSize} · Goal: {subscription.goalType || 'GENERAL_WELLNESS'} · Society: {subscription.clusterSocietyName || 'Assigned'}
                  </p>
                </div>
                <Badge variant={subscription.subscriptionStatus === 'ACTIVE' ? 'success' : 'warning'}>
                  {subscription.subscriptionStatus}
                </Badge>
              </div>
              {subscription.subscriptionStatus === 'ACTIVE' ? (
                <form className="flex flex-wrap items-end gap-3" onSubmit={pausePlan}>
                  <label className="text-xs font-medium text-slate-600">Pause from
                    <Input type="date" required value={pauseFrom} onChange={(e) => setPauseFrom(e.target.value)} />
                  </label>
                  <label className="text-xs font-medium text-slate-600">Pause until
                    <Input type="date" required value={pauseUntil} onChange={(e) => setPauseUntil(e.target.value)} />
                  </label>
                  <Button type="submit" size="sm" variant="outline" disabled={busy}>Pause</Button>
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void cancelPlan()}>Cancel plan</Button>
                </form>
              ) : subscription.subscriptionStatus === 'PAUSED' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-sm text-slate-600">Paused {subscription.pauseFrom} to {subscription.pauseUntil}</p>
                  <Button size="sm" disabled={busy} onClick={() => void resumePlan()}>Resume deliveries</Button>
                </div>
              ) : null}
            </CardContent></Card>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((p) => (
              <Card key={p.planType}><CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{p.displayName}</h3>
                    <p className="text-sm text-slate-600">{p.description}</p>
                  </div>
                  <Badge variant="success">₹{p.pricePerMonth}/mo</Badge>
                </div>
                <p className="text-xs font-medium text-emerald-700">
                  ₹{p.pricePerDelivery}/delivery · {p.deliveriesPerMonth} Mon–Sat deliveries/month
                </p>
                {Array.isArray(p.includedFeatures) && p.includedFeatures.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-4 text-xs text-slate-600">
                    {p.includedFeatures.map((feat) => <li key={feat}>{feat}</li>)}
                  </ul>
                ) : null}
                <Button
                  size="sm"
                  variant={planType === p.planType ? 'primary' : 'outline'}
                  onClick={() => setPlanType(p.planType)}
                >
                  {planType === p.planType ? `Selected: ${p.planType}` : `Select ${p.planType}`}
                </Button>
              </CardContent></Card>
            ))}
          </div>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">{subscription ? 'Update Wellness Basket Subscription' : 'Subscribe to Wellness Basket'}</h2>
            <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={subscribePlan}>
              <label className="text-xs font-medium text-slate-600">Plan
                <select className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={planType} onChange={(e) => setPlanType(e.target.value)}>
                  {plans.length > 0 ? plans.map((p) => <option key={p.planType} value={p.planType}>{p.displayName} ({p.planType})</option>) : <>
                    <option value="BASIC">Basic Wellness Box (BASIC)</option>
                    <option value="PREMIUM">Premium Wellness Box (PREMIUM)</option>
                  </>}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600">Portion size
                <select className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={portionSize} onChange={(e) => setPortionSize(e.target.value)}>
                  {PORTIONS.map((ps) => <option key={ps} value={ps}>{ps}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600">Primary goal
                <select className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={goalType} onChange={(e) => setGoalType(e.target.value)}>
                  {GOALS.map((g) => <option key={g} value={g}>{g.replaceAll('_', ' ')}</option>)}
                </select>
              </label>
              <Input placeholder="Disliked ingredients (comma separated)" value={dislikes} onChange={(e) => setDislikes(e.target.value)} />
              <Input placeholder="Block / Tower (optional)" value={block} onChange={(e) => setBlock(e.target.value)} />
              <Input placeholder="Flat number (optional)" value={flatNo} onChange={(e) => setFlatNo(e.target.value)} />
              <Input placeholder="Dietitian notes (optional)" value={extraNotes} onChange={(e) => setExtraNotes(e.target.value)} />
              <Button type="submit" size="sm" disabled={busy}>
                {subscription ? 'Update subscription' : 'Start subscription'}
              </Button>
            </form>
          </CardContent></Card>

          <Card><CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">Weekly Mon–Sat Menu Rotation {menuWeek ? `(Cycle Week ${menuWeek.cycleWeek})` : ''}</h2>
                {swapWindow ? <p className="text-xs text-slate-600">{swapWindow.message}</p> : null}
              </div>
              {swapWindow ? (
                <Badge variant={swapWindow.isOpen ? 'success' : 'default'}>
                  {swapWindow.isOpen ? 'Swap window OPEN' : 'Swap window CLOSED'}
                </Badge>
              ) : null}
            </div>
            {!menuWeek || menuWeek.days.length === 0 ? (
              <EmptyState title="No weekly menu published" description="Weekly rotation items will appear once dietitian menus are configured." />
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {menuWeek.days.map((day) => {
                  const firstProduct = day.products[0];
                  const firstAlt = day.alternativeProducts[0];
                  return (
                    <div key={day.deliveryDate} className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{day.dayOfWeekName} ({day.deliveryDate})</span>
                        {day.isSwapped ? <Badge variant="warning">{day.activeSwapStatus || 'SWAPPED'}</Badge> : null}
                      </div>
                      <p className="text-xs text-slate-500">
                        {Math.round(day.totalEnergyKcal)} kcal · {Math.round(day.totalProteinG)}g protein · {Math.round(day.totalFibreG)}g fibre
                      </p>
                      <ul className="space-y-1 text-xs text-slate-700">
                        {day.products.map((item) => <li key={item.productId}>{item.productName}</li>)}
                      </ul>
                      {subscription?.subscriptionStatus === 'ACTIVE' && firstProduct && firstAlt ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void requestSwap(day.deliveryDate, firstProduct.productId, firstAlt.productId)}
                        >
                          Swap {firstProduct.productName} → {firstAlt.productName}
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent></Card>

          {mySwaps.length > 0 ? (
            <Card><CardContent className="space-y-2 p-5">
              <h2 className="font-semibold">My Swap Requests ({mySwaps.length})</h2>
              {mySwaps.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2.5 text-sm">
                  <span>{s.deliveryDate}: {s.originalProductName} → {s.requestedProductName}</span>
                  <Badge variant={s.status === 'APPROVED' ? 'success' : s.status === 'REJECTED' ? 'danger' : 'warning'}>{s.status}</Badge>
                </div>
              ))}
            </CardContent></Card>
          ) : null}
        </>
      )}
    </div>
  );
}
