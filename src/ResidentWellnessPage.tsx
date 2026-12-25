import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type { WellnessBasketPlanSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);

export default function ResidentWellnessPage() {
  const [calories, setCalories] = useState('2000');
  const [steps, setSteps] = useState('8000');
  const [plans, setPlans] = useState<WellnessBasketPlanSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [prof, bp] = await Promise.all([
        eco.getWellnessProfile().catch(() => null),
        eco.getWellnessBasketPlans().catch(() => []),
      ]);
      if (prof?.dailyCalorieGoal) setCalories(String(prof.dailyCalorieGoal));
      if (prof?.dailyStepGoal) setSteps(String(prof.dailyStepGoal));
      setPlans(Array.isArray(bp) ? bp : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function saveGoals(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await eco.updateWellnessProfile({ dailyCalorieGoal: Number(calories), dailyStepGoal: Number(steps) });
      setNotice('Wellness goals updated.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Wellness & Basket" description="Manage daily health goals and curated wellness basket subscriptions." />
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Daily Targets</h2>
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={saveGoals}>
          <Input type="number" placeholder="Daily calories" value={calories} onChange={(e) => setCalories(e.target.value)} />
          <Input type="number" placeholder="Daily steps" value={steps} onChange={(e) => setSteps(e.target.value)} />
          <Button type="submit" size="sm" disabled={busy}>Save goals</Button>
        </form>
      </CardContent></Card>

      {loading ? <Spinner label="Loading wellness plans" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {plans.map((p) => (
            <Card key={p.planType}><CardContent className="flex items-center justify-between p-5">
              <div><h3 className="font-semibold">{p.displayName}</h3><p className="text-sm text-slate-600">{p.deliveriesPerMonth} deliveries/month</p></div>
              <Badge variant="success">₹{p.pricePerMonth}/mo</Badge>
            </CardContent></Card>
          ))}
        </div>
      )}
    </div>
  );
}
