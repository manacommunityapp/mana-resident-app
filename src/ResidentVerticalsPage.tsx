import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type {
  DiningEventSummary,
  FoodMealPlanSummary,
  InteriorDesignerSummary,
  JewelleryVendorSummary,
  PetSummary,
  VehicleCareSummary,
} from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);
type Tab = 'jewellery' | 'interiors' | 'food' | 'pets-vehicles';

export default function ResidentVerticalsPage({ initialTab = 'jewellery' }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [jewellers, setJewellers] = useState<JewelleryVendorSummary[]>([]);
  const [designers, setDesigners] = useState<InteriorDesignerSummary[]>([]);
  const [plans, setPlans] = useState<FoodMealPlanSummary[]>([]);
  const [dining, setDining] = useState<DiningEventSummary[]>([]);
  const [pets, setPets] = useState<PetSummary[]>([]);
  const [vehicles, setVehicles] = useState<VehicleCareSummary[]>([]);
  const [regNo, setRegNo] = useState('');
  const [makeModel, setMakeModel] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [jw, id, mp, de, pt, vh] = await Promise.all([
        eco.getNearbyJewelleryVendors().catch(() => []),
        eco.getInteriorDesigners().catch(() => []),
        eco.getFoodMealPlans().catch(() => []),
        eco.getDiningEvents().catch(() => []),
        eco.getMyPets().catch(() => []),
        eco.getMyVehicles().catch(() => []),
      ]);
      setJewellers(Array.isArray(jw) ? jw : []);
      setDesigners(Array.isArray(id) ? id : []);
      setPlans(Array.isArray(mp) ? mp : []);
      setDining(Array.isArray(de) ? de : []);
      setPets(Array.isArray(pt) ? pt : []);
      setVehicles(Array.isArray(vh) ? vh : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveDesigner(id: number) {
    setBusy(true);
    try {
      await eco.saveInteriorDesigner(id);
      setNotice('Interior designer saved to your shortlist.');
    } finally {
      setBusy(false);
    }
  }

  async function subscribeMeal(planId: number) {
    setBusy(true);
    try {
      await eco.subscribeFoodPlan({ planId });
      setNotice('Meal plan subscription requested.');
    } finally {
      setBusy(false);
    }
  }

  async function registerVehicle(event: FormEvent) {
    event.preventDefault();
    if (!regNo.trim()) return;
    setBusy(true);
    try {
      await eco.addVehicle({ registrationNumber: regNo.trim(), makeModel: makeModel.trim() || undefined, vehicleType: 'CAR' });
      setRegNo('');
      setMakeModel('');
      setNotice('Vehicle added to Vehicle Care.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lifestyle, Dining & Verticals"
        description="Explore verified community jewellers, interior designers, food subscriptions, pets, and vehicle care."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={tab === 'jewellery' ? 'primary' : 'outline'} onClick={() => setTab('jewellery')}>Jewellery ({jewellers.length})</Button>
        <Button size="sm" variant={tab === 'interiors' ? 'primary' : 'outline'} onClick={() => setTab('interiors')}>Interiors ({designers.length})</Button>
        <Button size="sm" variant={tab === 'food' ? 'primary' : 'outline'} onClick={() => setTab('food')}>Food & Dining ({plans.length})</Button>
        <Button size="sm" variant={tab === 'pets-vehicles' ? 'primary' : 'outline'} onClick={() => setTab('pets-vehicles')}>Pets & Vehicles</Button>
      </div>

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading vertical services" /></div> : null}

      {!loading && tab === 'jewellery' ? (
        jewellers.length === 0 ? <EmptyState title="No jewellers nearby" description="Verified community jewellers will appear here." /> : (
          <div className="grid gap-4 md:grid-cols-2">
            {jewellers.map((j) => (
              <Card key={j.id}><CardContent className="space-y-2 p-5">
                <div className="flex items-center justify-between"><h2 className="font-semibold">{j.businessName}</h2>{j.verified ? <Badge variant="success">Verified</Badge> : null}</div>
                <p className="text-sm text-slate-600">{[j.specialties, j.city].filter(Boolean).join(' · ') || 'Jewellery storefront'}</p>
              </CardContent></Card>
            ))}
          </div>
        )
      ) : null}

      {!loading && tab === 'interiors' ? (
        designers.length === 0 ? <EmptyState title="No interior designers found" description="Turnkey interior studios will appear here." /> : (
          <div className="grid gap-4 md:grid-cols-2">
            {designers.map((d) => {
              const targetId = d.providerId ?? d.id;
              return (
                <Card key={targetId}><CardContent className="space-y-3 p-5">
                  <div className="flex items-center justify-between"><h2 className="font-semibold">{d.businessName}</h2><Badge>{d.specialty || 'Interiors'}</Badge></div>
                  <p className="text-sm text-slate-600">{d.city || 'Community studio'}</p>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void saveDesigner(targetId)}>Save designer</Button>
                </CardContent></Card>
              );
            })}
          </div>
        )
      ) : null}

      {!loading && tab === 'food' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {plans.map((p) => (
            <Card key={p.id}><CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between"><h2 className="font-semibold">{p.title}</h2><Badge variant="success">₹{p.price}</Badge></div>
              <p className="text-sm text-slate-600">{p.kitchenName || 'Community Kitchen'} · {p.mealType || 'Daily Plan'}</p>
              <Button size="sm" disabled={busy} onClick={() => void subscribeMeal(p.id)}>Subscribe plan</Button>
            </CardContent></Card>
          ))}
          {dining.map((e) => (
            <Card key={`d-${e.id}`}><CardContent className="space-y-1 p-5">
              <h2 className="font-semibold">{e.title}</h2>
              <p className="text-sm text-slate-600">{e.venue || 'Clubhouse'} · {e.eventDate || 'Upcoming'}</p>
            </CardContent></Card>
          ))}
        </div>
      ) : null}

      {!loading && tab === 'pets-vehicles' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Registered Pets ({pets.length})</h2>
            {pets.length === 0 ? <p className="text-sm text-slate-500">No pets registered yet.</p> : pets.map((pet) => (
              <div key={pet.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{pet.name}</strong> · {pet.species}{pet.breed ? ` (${pet.breed})` : ''}</span>
                <Badge variant={pet.vaccinated ? 'success' : 'warning'}>{pet.vaccinated ? 'Vaccinated' : 'Pending'}</Badge>
              </div>
            ))}
          </CardContent></Card>
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">My Vehicles ({vehicles.length})</h2>
            <form className="flex flex-wrap gap-2" onSubmit={registerVehicle}>
              <Input required placeholder="Registration (e.g. TS09AB1234)" value={regNo} onChange={(e) => setRegNo(e.target.value)} />
              <Input placeholder="Make & model" value={makeModel} onChange={(e) => setMakeModel(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Add vehicle</Button>
            </form>
            {vehicles.map((v) => (
              <div key={v.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{v.registrationNumber}</strong> {v.makeModel ? `· ${v.makeModel}` : ''}</span>
                <Badge>{v.vehicleType || 'CAR'}</Badge>
              </div>
            ))}
          </CardContent></Card>
        </div>
      ) : null}
    </div>
  );
}
