import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  createHubApi,
  type CalendarEventDto,
  type CalendarType,
  type PersonalEventRequest,
} from '@manacommunityapp/api-sdk';
import { api } from '../../lib/api';
import {
  ALL_CALENDAR_TYPES,
  buildSingleIcs,
  CALENDAR_CONFIG,
  formatEventDateRangeLabel,
  getEventDateBounds,
  getPersonalEventNumericId,
  isAddress,
  resolveResidentEventDeepLink,
} from './calendarUtils';

const hubApi = createHubApi(api);

const DETAIL_REMINDER_OPTIONS = [
  { label: 'None', value: -1 },
  { label: '15 min before', value: 15 },
  { label: '30 min before', value: 30 },
  { label: '1 hour before', value: 60 },
  { label: '1 day before', value: 1440 },
];

function fmtDatetime(iso: string, tz?: string) {
  return new Date(iso).toLocaleString('en-IN', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: tz || Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

export function EventDetailModal({
  event,
  onClose,
  onEdit,
  onDelete,
  onReminderChanged,
}: {
  event: CalendarEventDto;
  onClose: () => void;
  onEdit?: (event: CalendarEventDto) => void;
  onDelete?: (id: string) => void;
  onReminderChanged?: () => void;
}) {
  const cfg = CALENDAR_CONFIG[event.calendarType] ?? CALENDAR_CONFIG.COMMUNITY_CALENDAR;
  const navigate = useNavigate();
  const isPersonal = event.eventSource === 'PERSONAL';
  const metadata = (event.metadata ?? {}) as Record<string, unknown>;
  const organizerName = typeof metadata.organizerName === 'string' ? metadata.organizerName : undefined;
  const category = typeof metadata.category === 'string' ? metadata.category : undefined;
  const capacity = typeof metadata.capacity === 'number' ? metadata.capacity : undefined;
  const bannerUrl = typeof metadata.imageUrl === 'string' ? metadata.imageUrl : undefined;
  const [reminderVal, setReminderVal] = useState(event.hasReminder ? 15 : -1);
  const [savingReminder, setSavingReminder] = useState(false);
  const [reminderStatus, setReminderStatus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const rangeLabel = formatEventDateRangeLabel(event);
  const { particularDate } = getEventDateBounds(event);
  const deepLink = resolveResidentEventDeepLink(event);

  useEffect(() => {
    setReminderVal(event.hasReminder ? 15 : -1);
    setReminderStatus(null);
    setConfirmDelete(false);
  }, [event.id, event.hasReminder]);

  const handleReminderSave = async () => {
    setSavingReminder(true);
    setReminderStatus(null);
    try {
      if (reminderVal === -1) {
        await hubApi.removeCalendarReminder(event.eventSource, event.sourceId);
        setReminderStatus('Reminder removed');
      } else {
        await hubApi.setCalendarReminder({
          eventSource: event.eventSource,
          sourceId: event.sourceId,
          minutesBefore: reminderVal,
          eventStartTime: event.startTime,
        });
        setReminderStatus('Reminder saved');
      }
      onReminderChanged?.();
    } catch {
      setReminderStatus('Could not update reminder. Please try again.');
    } finally {
      setSavingReminder(false);
    }
  };

  const handleAddToCalendar = () => {
    const ics = buildSingleIcs(event);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.title.replace(/\s+/g, '-')}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="calendar-event-title"
        className="flex h-full w-full flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl sm:max-w-[520px] sm:rounded-l-2xl"
      >
        {bannerUrl ? <img src={bannerUrl} alt="" className="h-36 w-full shrink-0 object-cover" /> : null}
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: cfg.pastelBg, color: cfg.pastelText }}
              >
                {cfg.icon} {cfg.label}
              </span>
              {event.isCancelled ? (
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                  CANCELLED
                </span>
              ) : null}
            </div>
            <h2
              id="calendar-event-title"
              className={`mt-1.5 text-lg font-extrabold text-[#1E255E] ${event.isCancelled ? 'line-through opacity-70' : ''}`}
            >
              {event.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">When</div>
            <div className="mt-1 font-semibold text-[#1E255E]">
              {event.allDay
                ? `${particularDate.toLocaleDateString('en-IN', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })} · All day`
                : fmtDatetime(event.startTime, event.timezone)}
            </div>
            {!event.allDay ? (
              <div className="text-xs text-slate-500">to {fmtDatetime(event.endTime, event.timezone)}</div>
            ) : null}
            {rangeLabel ? (
              <div className="mt-1 text-xs font-semibold text-indigo-600">Schedule window: {rangeLabel}</div>
            ) : null}
          </div>

          {event.location ? (
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Location</div>
              <div className="mt-1 text-slate-700">
                {event.location}
                {isAddress(event.location) ? (
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(event.location)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Map ↗
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}

          {event.description ? (
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Details</div>
              <p className="mt-1 leading-relaxed text-slate-600">{event.description}</p>
            </div>
          ) : null}

          {organizerName || category || capacity !== undefined ? (
            <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              {organizerName ? (
                <div>
                  Organized by <strong className="text-[#1E255E]">{organizerName}</strong>
                </div>
              ) : null}
              {category ? <div>Category: {category}</div> : null}
              {capacity !== undefined ? <div>Capacity: {capacity} attendees</div> : null}
            </div>
          ) : null}

          <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
            <div className="text-xs font-bold text-[#1E255E]">Reminder</div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Reminder lead time"
                value={reminderVal}
                onChange={(e) => setReminderVal(Number(e.target.value))}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#1E255E]"
              >
                {DETAIL_REMINDER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleReminderSave()}
                disabled={savingReminder}
                className="cursor-pointer rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#4338CA] disabled:opacity-60"
              >
                {savingReminder ? 'Saving…' : 'Save'}
              </button>
            </div>
            {reminderStatus ? (
              <div className={`text-xs font-semibold ${reminderStatus.startsWith('Could not') ? 'text-rose-600' : 'text-emerald-700'}`}>
                {reminderStatus}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-3">
          <button
            type="button"
            onClick={handleAddToCalendar}
            className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Add to phone calendar (.ics)
          </button>
          <div className="flex-1" />
          {deepLink ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(deepLink.to);
              }}
              className="cursor-pointer rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#4338CA]"
            >
              {deepLink.label} ↗
            </button>
          ) : null}
          {isPersonal && onDelete ? (
            confirmDelete ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onDelete(event.id)}
                  className="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="cursor-pointer rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Delete
              </button>
            )
          ) : null}
          {isPersonal && onEdit ? (
            <button
              type="button"
              onClick={() => onEdit(event)}
              className="cursor-pointer rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
            >
              Edit
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const PRESET_COLORS = ['#4F46E5', '#7C3AED', '#059669', '#16A34A', '#EA580C', '#0284C7', '#DB2777', '#475569'];
const STEPS = ['Basics', 'Schedule', 'Location', 'Audience', 'Registration', 'Review'];
type Recurrence = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

function buildRrule(value: Recurrence): string | undefined {
  return value === 'NONE' ? undefined : `FREQ=${value}`;
}

function toLocalDateTime(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalDateTime(value: string): string {
  if (!value) return '';
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value;
  return new Date(normalized).toISOString();
}

function defaultStart(day?: Date): string {
  const value = day ? new Date(day) : new Date();
  value.setMinutes(0, 0, 0);
  value.setHours(value.getHours() + 1);
  return toLocalDateTime(value.toISOString());
}

function defaultEnd(start: string): string {
  if (!start) return '';
  const value = new Date(start);
  value.setHours(value.getHours() + 1);
  return toLocalDateTime(value.toISOString());
}

export function PersonalEventModal({
  event,
  defaultDate,
  onClose,
  onSaved,
}: {
  event?: CalendarEventDto;
  defaultDate?: Date;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = Boolean(event);
  const [title, setTitle] = useState(event?.title ?? '');
  const [calendarType, setCalendarType] = useState<CalendarType>(event?.calendarType ?? 'MY_CALENDAR');
  const [start, setStart] = useState(event ? toLocalDateTime(event.startTime) : defaultStart(defaultDate));
  const [end, setEnd] = useState(event ? toLocalDateTime(event.endTime) : '');
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [location, setLocation] = useState(event?.location ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [recurrence, setRecurrence] = useState<Recurrence>('NONE');
  const [color, setColor] = useState(event?.color ?? PRESET_COLORS[0]);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!end && start) setEnd(defaultEnd(start));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartChange = (value: string) => {
    const nextStart = allDay && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T09:00` : value;
    setStart(nextStart);
    if (end && end < nextStart) setEnd(defaultEnd(nextStart));
  };

  const handleAllDayChange = (checked: boolean) => {
    setAllDay(checked);
    if (!checked && start) {
      const normalizedStart = /^\d{4}-\d{2}-\d{2}$/.test(start) ? `${start}T09:00` : start;
      setStart(normalizedStart);
      if (!end || end <= normalizedStart) {
        setEnd(defaultEnd(normalizedStart));
      }
    }
  };

  const next = () => {
    setError(null);
    if (step === 0 && !title.trim()) {
      setError('Add a title before continuing.');
      return;
    }
    if (step === 1) {
      if (!start) {
        setError('Choose a start date and time.');
        return;
      }
      if (!allDay && (!end || new Date(end) < new Date(start))) {
        setError('Choose an end time after the start.');
        return;
      }
    }
    setStep((value) => Math.min(value + 1, STEPS.length - 1));
  };

  const save = async () => {
    if (!title.trim() || !start || (!allDay && (!end || new Date(end) < new Date(start)))) {
      setError('Check the title and event dates before saving.');
      setStep(!title.trim() ? 0 : 1);
      return;
    }
    setSaving(true);
    setError(null);
    const request: PersonalEventRequest = {
      title: title.trim(),
      description: description.trim() || undefined,
      location: location.trim() || undefined,
      startTime: fromLocalDateTime(start),
      endTime: allDay ? fromLocalDateTime(start) : fromLocalDateTime(end),
      allDay,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      calendarType,
      rrule: buildRrule(recurrence),
      color,
    };
    try {
      if (editing && event) {
        await hubApi.updatePersonalCalendarEvent(getPersonalEventNumericId(event), request);
      } else {
        await hubApi.createPersonalCalendarEvent(request);
      }
      onSaved();
      onClose();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not save this calendar item.');
    } finally {
      setSaving(false);
    }
  };

  const inputStyle: CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    border: '1px solid #dbe2ee',
    borderRadius: 10,
    padding: '9px 11px',
    background: 'white',
    color: '#1e255e',
    fontSize: 13,
  };
  const fieldLabel: CSSProperties = {
    display: 'block',
    marginBottom: 5,
    color: '#64748b',
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: '.06em',
  };

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-5"
      onClick={(ev) => ev.target === ev.currentTarget && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="calendar-wizard-title"
        className="flex max-h-[92vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <header className="border-b border-slate-100 px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="calendar-wizard-title" className="text-base font-extrabold text-[#1E255E]">
                {editing ? 'Edit calendar item' : 'Create an event'}
              </h2>
              <p className="mt-1 text-[11px] text-slate-500">
                Step {step + 1} of {STEPS.length} · {STEPS[step]}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close event wizard"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              ✕
            </button>
          </div>
          <div aria-label="Creation progress" className="mt-3 grid grid-cols-6 gap-1">
            {STEPS.map((name, index) => (
              <div
                key={name}
                title={name}
                className={`h-1 rounded-full ${index <= step ? 'bg-indigo-600' : 'bg-slate-200'}`}
              />
            ))}
          </div>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          {step === 0 ? (
            <>
              <label className="block">
                <span style={fieldLabel}>TITLE *</span>
                <input
                  autoFocus
                  style={inputStyle}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Give your event a clear name"
                />
              </label>
              <label className="block">
                <span style={fieldLabel}>DESCRIPTION</span>
                <textarea
                  style={{ ...inputStyle, minHeight: 100, resize: 'vertical' }}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share a few details"
                />
              </label>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => handleAllDayChange(e.target.checked)}
                />{' '}
                All day
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span style={fieldLabel}>START *</span>
                  <input
                    style={inputStyle}
                    type={allDay ? 'date' : 'datetime-local'}
                    value={allDay ? start.slice(0, 10) : start}
                    onChange={(e) => handleStartChange(e.target.value)}
                  />
                </label>
                {!allDay ? (
                  <label className="block">
                    <span style={fieldLabel}>END *</span>
                    <input
                      style={inputStyle}
                      type="datetime-local"
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                    />
                  </label>
                ) : null}
              </div>
              <label className="block">
                <span style={fieldLabel}>REPEAT</span>
                <select
                  style={inputStyle}
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as Recurrence)}
                >
                  <option value="NONE">Does not repeat</option>
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                  <option value="YEARLY">Yearly</option>
                </select>
              </label>
            </>
          ) : null}

          {step === 2 ? (
            <div className="space-y-2">
              <label className="block">
                <span style={fieldLabel}>VENUE OR MEETING LINK</span>
                <input
                  style={inputStyle}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Optional location"
                />
              </label>
              <p className="text-xs text-slate-500">
                Add a place people can find, or leave it blank for a flexible or online activity.
              </p>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-3">
              <label className="block">
                <span style={fieldLabel}>CALENDAR</span>
                <select
                  style={inputStyle}
                  value={calendarType}
                  onChange={(e) => setCalendarType(e.target.value as CalendarType)}
                >
                  {ALL_CALENDAR_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {CALENDAR_CONFIG[type].icon} {CALENDAR_CONFIG[type].label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                This item is visible according to the selected calendar&apos;s access rules. Community events and tournaments are created in their source modules.
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-xs leading-relaxed text-indigo-900">
                Registration, attendee capacity, and payments belong to the Events module. This wizard creates personal or family items through the calendar API.
              </div>
              <Link
                to="/events"
                onClick={onClose}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline"
              >
                Open Events ↗
              </Link>
            </div>
          ) : null}

          {step === 5 ? (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-sm font-extrabold text-[#1E255E]">{title || 'Untitled event'}</h3>
                <p className="mt-1 text-xs text-slate-600">
                  {start ? new Date(start).toLocaleString() : 'Choose a date'}
                  {!allDay && end ? ` – ${new Date(end).toLocaleTimeString()}` : allDay ? ' · All day' : ''}
                </p>
                {location ? <p className="mt-1 text-xs text-slate-600">{location}</p> : null}
                {description ? <p className="mt-2 text-xs leading-relaxed text-slate-500">{description}</p> : null}
                <div className="mt-3 text-xs font-bold text-indigo-700">
                  {CALENDAR_CONFIG[calendarType].label} ·{' '}
                  {recurrence === 'NONE' ? 'Does not repeat' : `Repeats ${recurrence.toLowerCase()}`}
                </div>
              </div>
              <div>
                <span style={fieldLabel}>EVENT COLOR</span>
                <div className="flex flex-wrap gap-2">
                  {PRESET_COLORS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-label={`Choose color ${value}`}
                      aria-pressed={color === value}
                      onClick={() => setColor(value)}
                      className={`h-7 w-7 cursor-pointer rounded-full ${color === value ? 'ring-2 ring-indigo-700 ring-offset-2' : ''}`}
                      style={{ background: value }}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-slate-100 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <div className="flex gap-2">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setStep((v) => v - 1);
                  setError(null);
                }}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
            ) : null}
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={next}
                className="cursor-pointer rounded-xl bg-[#4F46E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4338CA]"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving}
                className="cursor-pointer rounded-xl bg-[#4F46E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4338CA] disabled:opacity-60"
              >
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create event'}
              </button>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
