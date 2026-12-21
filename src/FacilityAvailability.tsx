import { useEffect, useState } from 'react';
import { Button, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type FacilitySlot = {
  startTime: string;
  endTime: string;
  available: boolean;
};

type SlotState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; slots: FacilitySlot[] };

export default function FacilityAvailability({ resourceId, date, refreshVersion, disabled, onSelect }: {
  resourceId: string;
  date: string;
  refreshVersion: number;
  disabled: boolean;
  onSelect(start: string, end: string): void;
}) {
  const [state, setState] = useState<SlotState>({ status: 'loading' });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    api.get<FacilitySlot[]>(`/resource-booking/resources/${encodeURIComponent(resourceId)}/slots?date=${encodeURIComponent(date)}`)
      .then((slots) => {
        if (active) setState({ status: 'ready', slots: slots.map(({ startTime, endTime, available }) => ({ startTime, endTime, available })) });
      })
      .catch(() => {
        if (active) setState({ status: 'error' });
      });
    return () => { active = false; };
  }, [resourceId, date, refreshVersion, retry]);

  return <div className="space-y-3 rounded-lg border border-slate-200 p-4 sm:col-span-2 xl:col-span-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-medium">Facility availability</h3>
      <Button type="button" variant="outline" size="sm" disabled={disabled || state.status === 'loading'} onClick={() => setRetry((value) => value + 1)}>Refresh slots</Button>
    </div>
    {state.status === 'loading' ? <Spinner label="Checking availability" /> :
      state.status === 'error' ? <p role="alert" className="text-sm text-red-700">Could not load available slots. Try refreshing.</p> :
      state.slots.length === 0 ? <p className="text-sm text-slate-600">No scheduled slots are available for this date.</p> :
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {state.slots.map((slot) => {
          const start = slot.startTime.slice(0, 5);
          const end = slot.endTime.slice(0, 5);
          const selectable = slot.available && start < end;
          return <Button key={`${slot.startTime}-${slot.endTime}`} type="button" variant="outline" size="sm" disabled={disabled || !selectable} onClick={() => onSelect(start, end)}>
            {start}–{end} · {selectable ? 'Available' : slot.available ? 'Overnight' : 'Unavailable'}
          </Button>;
        })}
      </div>}
    <p className="text-xs text-slate-500">Select an available daytime slot to fill the booking times. Availability is confirmed again when the request is submitted.</p>
  </div>;
}
