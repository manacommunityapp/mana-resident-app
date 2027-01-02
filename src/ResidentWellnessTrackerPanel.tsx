import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';

interface MealLog {
  id?: number;
  mealType?: string;
  mealDate?: string;
  originalInput?: string;
  totalCalories?: number;
  totalProtein?: number;
  totalCarbs?: number;
  totalFat?: number;
  notes?: string;
}

interface WaterLog {
  id?: number;
  logDate?: string;
  amountMl?: number;
  notes?: string;
}

interface DailySummary {
  totalCalories?: number;
  calorieGoal?: number;
  totalProtein?: number;
  totalCarbs?: number;
  totalFat?: number;
  waterMl?: number;
  totalWaterMl?: number;
}

type ChallengeRow = Record<string, unknown>;

const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;

function todayIso(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function ResidentWellnessTrackerPanel() {
  const [date, setDate] = useState(todayIso);
  const [meals, setMeals] = useState<MealLog[]>([]);
  const [waterLogs, setWaterLogs] = useState<WaterLog[]>([]);
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [challenges, setChallenges] = useState<ChallengeRow[]>([]);

  const [mealType, setMealType] = useState<(typeof MEAL_TYPES)[number]>('BREAKFAST');
  const [mealInput, setMealInput] = useState('');
  const [mealCalories, setMealCalories] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const load = useCallback(async () => {
    setLoading(true);
    const [mRes, wRes, sRes, cRes] = await Promise.allSettled([
      api.get<MealLog[]>(`/wellness/meals?date=${date}`),
      api.get<WaterLog[]>(`/wellness/water?date=${date}`),
      api.get<DailySummary>(`/wellness/summary?date=${date}`),
      api.get<ChallengeRow[]>('/wellness/challenges'),
    ]);
    setProblems(findLoadProblems(['meals', 'water logs', 'daily summary', 'challenges'], [mRes, wRes, sRes, cRes]));
    if (mRes.status === 'fulfilled') setMeals(Array.isArray(mRes.value) ? mRes.value : []);
    if (wRes.status === 'fulfilled') setWaterLogs(Array.isArray(wRes.value) ? wRes.value : []);
    if (sRes.status === 'fulfilled') setSummary(sRes.value ?? null);
    if (cRes.status === 'fulfilled') setChallenges(Array.isArray(cRes.value) ? cRes.value : []);
    setLoading(false);
  }, [date]);

  useEffect(() => {
    void load();
  }, [load]);

  async function logMeal(event: FormEvent) {
    event.preventDefault();
    if (!mealInput.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await api.post('/wellness/meals', {
        mealType,
        mealDate: date,
        originalInput: mealInput.trim(),
        totalCalories: mealCalories ? Number(mealCalories) : undefined,
      });
      setMealInput('');
      setMealCalories('');
      setNotice({ variant: 'success', text: 'Meal logged to your food journal.' });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not log meal.' });
    } finally {
      setBusy(false);
    }
  }

  async function deleteMeal(id: number) {
    setBusy(true);
    setNotice(null);
    try {
      await api.delete(`/wellness/meals/${id}`);
      setNotice({ variant: 'success', text: 'Meal entry removed.' });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not remove meal.' });
    } finally {
      setBusy(false);
    }
  }

  async function addWater(amountMl: number) {
    setBusy(true);
    setNotice(null);
    try {
      await api.post('/wellness/water', { logDate: date, amountMl });
      setNotice({ variant: 'success', text: `Logged ${amountMl} ml of water.` });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not log water intake.' });
    } finally {
      setBusy(false);
    }
  }

  const totalWaterMl = waterLogs.reduce((sum, entry) => sum + (Number(entry.amountMl) || 0), 0)
    || Number(summary?.waterMl ?? summary?.totalWaterMl ?? 0);
  const totalCalories = Number(summary?.totalCalories ?? 0)
    || meals.reduce((sum, entry) => sum + (Number(entry.totalCalories) || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Daily Tracker — Food Journal, Hydration &amp; Challenges</h2>
          <p className="text-sm text-[var(--muted-foreground)]">Track daily meals, water intake, and active community wellness challenges.</p>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-[var(--muted-foreground)]">
          Date
          <Input type="date" className="w-40" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      {notice ? (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      ) : null}

      <LoadProblemsBanner problems={problems} onRetry={() => void load()} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Calories logged" value={loading ? '…' : `${totalCalories} kcal`} />
        <StatCard label="Water intake" value={loading ? '…' : `${totalWaterMl} ml`} />
        <StatCard label="Active challenges" value={loading ? '…' : String(challenges.length)} />
      </div>

      {loading ? (
        <Card><CardContent className="grid min-h-28 place-items-center p-6"><Spinner label="Loading daily tracker" /></CardContent></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Food Journal ({meals.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form className="grid gap-2 sm:grid-cols-4" onSubmit={(e) => void logMeal(e)}>
                <select
                  aria-label="Meal type"
                  className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-2 text-sm"
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value as (typeof MEAL_TYPES)[number])}
                >
                  {MEAL_TYPES.map((t) => <option key={t} value={t}>{t.charAt(0) + t.slice(1).toLowerCase()}</option>)}
                </select>
                <Input required className="sm:col-span-2" placeholder="What did you eat?" value={mealInput} onChange={(e) => setMealInput(e.target.value)} />
                <Input type="number" min="0" placeholder="kcal" value={mealCalories} onChange={(e) => setMealCalories(e.target.value)} />
                <div className="sm:col-span-4">
                  <Button type="submit" size="sm" disabled={busy}>Log meal</Button>
                </div>
              </form>

              {meals.length === 0 ? (
                <EmptyState title="No meals logged" description={`No food journal entries recorded for ${date}.`} />
              ) : (
                <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                  {meals.map((m, idx) => (
                    <div key={String(m.id ?? idx)} className="flex items-center justify-between gap-2 p-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{m.originalInput || 'Meal entry'}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {m.mealType || 'MEAL'}{m.totalCalories != null ? ` · ${m.totalCalories} kcal` : ''}
                        </p>
                      </div>
                      {m.id ? (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void deleteMeal(m.id!)}>
                          Remove
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Hydration (Water Intake)</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void addWater(250)}>+250 ml</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void addWater(500)}>+500 ml</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void addWater(1000)}>+1 L</Button>
                </div>
                <p className="text-sm text-[var(--muted-foreground)]">
                  Total for {date}: <strong className="text-[var(--foreground)]">{totalWaterMl} ml</strong> ({waterLogs.length} logs)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Community Wellness Challenges</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {challenges.length === 0 ? (
                  <EmptyState title="No active challenges" description="Community fitness and hydration challenges appear here." />
                ) : (
                  challenges.slice(0, 6).map((ch, idx) => (
                    <div key={String(ch.id ?? idx)} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                      <span className="truncate font-medium">{String(ch.title ?? ch.name ?? 'Challenge')}</span>
                      <Badge variant="success">{String(ch.status ?? 'ACTIVE')}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
