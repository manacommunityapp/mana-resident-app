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
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';

type AnyRec = Record<string, unknown>;

function asList(value: unknown): AnyRec[] {
  if (Array.isArray(value)) return value as AnyRec[];
  if (value && typeof value === 'object') {
    const obj = value as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

export default function ResidentFoodDiningPanel() {
  const [chefs, setChefs] = useState<AnyRec[]>([]);
  const [recipes, setRecipes] = useState<AnyRec[]>([]);
  const [reservations, setReservations] = useState<AnyRec[]>([]);
  const [caterers, setCaterers] = useState<AnyRec[]>([]);
  const [kitchens, setKitchens] = useState<AnyRec[]>([]);

  const [recipeTitle, setRecipeTitle] = useState('');
  const [recipeCuisine, setRecipeCuisine] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const load = useCallback(async () => {
    setLoading(true);
    const [chRes, rRes, rsRes, catRes, kRes] = await Promise.allSettled([
      api.get<unknown>('/food/home-chefs'),
      api.get<unknown>('/food/recipes'),
      api.get<unknown>('/v1/food/dining/reservations/mine'),
      api.get<unknown>('/food/catering/caterers'),
      api.get<unknown>('/food/community-kitchens'),
    ]);
    setProblems(findLoadProblems(['home chefs', 'recipes', 'dining reservations', 'caterers', 'community kitchens'], [chRes, rRes, rsRes, catRes, kRes]));
    if (chRes.status === 'fulfilled') setChefs(asList(chRes.value));
    if (rRes.status === 'fulfilled') setRecipes(asList(rRes.value));
    if (rsRes.status === 'fulfilled') setReservations(asList(rsRes.value));
    if (catRes.status === 'fulfilled') setCaterers(asList(catRes.value));
    if (kRes.status === 'fulfilled') setKitchens(asList(kRes.value));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function shareRecipe(event: FormEvent) {
    event.preventDefault();
    if (!recipeTitle.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await api.post('/food/recipes', {
        title: recipeTitle.trim(),
        cuisine: recipeCuisine.trim() || undefined,
      });
      setRecipeTitle('');
      setRecipeCuisine('');
      setNotice({ variant: 'success', text: 'Recipe shared with your community.' });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not share recipe.' });
    } finally {
      setBusy(false);
    }
  }

  async function cancelReservation(id: number) {
    setBusy(true);
    setNotice(null);
    try {
      await api.post(`/v1/food/dining/reservations/${id}/cancel`);
      setNotice({ variant: 'success', text: 'Table reservation cancelled.' });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not cancel reservation.' });
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <Card><CardContent className="grid min-h-28 place-items-center p-6"><Spinner label="Loading home chefs, recipes & dining" /></CardContent></Card>
    );
  }

  return (
    <div className="space-y-4">
      {notice ? (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      ) : null}

      <LoadProblemsBanner problems={problems} onRetry={() => void load()} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Home Chefs ({chefs.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {chefs.length === 0 ? (
              <EmptyState title="No home chefs listed" description="Verified neighborhood home chefs will appear here." />
            ) : (
              chefs.slice(0, 8).map((c, idx) => (
                <div key={String(c.id ?? idx)} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{textOf(c, 'kitchenName', 'businessName', 'name')}</p>
                    <p className="text-xs text-[var(--muted-foreground)]">{textOf(c, 'cuisines', 'specialties', 'specialty')}</p>
                  </div>
                  <Badge variant="success">{textOf(c, 'status') === '—' ? 'Available' : textOf(c, 'status')}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Community Recipes ({recipes.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <form className="flex flex-wrap gap-2" onSubmit={(e) => void shareRecipe(e)}>
              <Input required placeholder="Recipe title" className="min-w-36 flex-1" value={recipeTitle} onChange={(e) => setRecipeTitle(e.target.value)} />
              <Input placeholder="Cuisine" className="w-32" value={recipeCuisine} onChange={(e) => setRecipeCuisine(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Share</Button>
            </form>
            {recipes.length === 0 ? (
              <EmptyState title="No recipes yet" description="Share a family favorite recipe with your community." />
            ) : (
              recipes.slice(0, 8).map((r, idx) => (
                <div key={String(r.id ?? idx)} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                  <span className="truncate font-medium">{textOf(r, 'title', 'name')}</span>
                  <Badge variant="default">{textOf(r, 'cuisine', 'category')}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>My Table Reservations ({reservations.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {reservations.length === 0 ? (
              <EmptyState title="No table bookings" description="Your restaurant table reservations appear here." />
            ) : (
              reservations.slice(0, 8).map((rs, idx) => {
                const id = Number(rs.id);
                const status = textOf(rs, 'status');
                return (
                  <div key={String(id || idx)} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{textOf(rs, 'restaurantName', 'venueName', 'tableNumber')}</p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {textOf(rs, 'reservationDate', 'date')} · {textOf(rs, 'partySize', 'guests')} guests
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="default">{status}</Badge>
                      {id && status.toUpperCase() !== 'CANCELLED' ? (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void cancelReservation(id)}>
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Caterers &amp; Community Kitchens</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {caterers.length === 0 && kitchens.length === 0 ? (
              <EmptyState title="No caterers or kitchens listed" description="Verified caterers and shared kitchens appear here." />
            ) : (
              <>
                {caterers.slice(0, 4).map((c, idx) => (
                  <div key={`cat-${String(c.id ?? idx)}`} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                    <span className="truncate font-medium">{textOf(c, 'businessName', 'name')}</span>
                    <Badge variant="default">Caterer</Badge>
                  </div>
                ))}
                {kitchens.slice(0, 4).map((k, idx) => (
                  <div key={`kit-${String(k.id ?? idx)}`} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                    <span className="truncate font-medium">{textOf(k, 'name', 'kitchenName')}</span>
                    <Badge variant="success">Kitchen</Badge>
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
