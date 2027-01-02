import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  createHubApi,
  type CalendarDomain,
  type CalendarEventDto,
  type CalendarType,
  type FamilyCalendarMemberSummary,
  type ManaCalendarEventItem,
} from '@manacommunityapp/api-sdk';
import { Button, NotificationBanner, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { CalendarTimeGrid } from './features/calendar/CalendarTimeGrid';
import { EventDetailModal, PersonalEventModal } from './features/calendar/CalendarModals';
import {
  ALL_CALENDAR_TYPES,
  buildFeedIcsUrl,
  buildSingleIcs,
  CALENDAR_CONFIG,
  eventsOnDay,
  fmtLocalDate,
  formatEventDateRangeLabel,
  getEventDateBounds,
  getPersonalEventNumericId,
  isActionableEvent,
  isAddress,
  isEventInMonth,
  isSameDay,
  resolveResidentEventDeepLink,
} from './features/calendar/calendarUtils';

const hubApi = createHubApi(api);
const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

type WorkspaceSection = 'overview' | 'calendar' | 'my-schedule' | 'discover' | 'timeline' | 'admin';
type ViewMode = 'month' | 'week' | 'day' | 'agenda';
type AgendaFilterMode = 'all' | 'actions' | 'history';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const REMINDER_OPTIONS = [
  { label: '15 min before', value: 15 },
  { label: '30 min before', value: 30 },
  { label: '1 hour before', value: 60 },
  { label: '1 day before', value: 1440 },
];

const DOMAIN_METADATA: Record<CalendarDomain, { label: string; color: string; pill: string }> = {
  EVENT: { label: 'Events', color: '#8B5CF6', pill: 'bg-purple-50 text-purple-700 border-purple-200' },
  POOJA: { label: 'Pooja', color: '#F97316', pill: 'bg-orange-50 text-orange-700 border-orange-200' },
  SPORTS: { label: 'Sports', color: '#10B981', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ACADEMY: { label: 'Academy', color: '#6366F1', pill: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  TRIP: { label: 'Trips', color: '#06B6D4', pill: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  GOVERNANCE: { label: 'Governance', color: '#F59E0B', pill: 'bg-amber-50 text-amber-700 border-amber-200' },
  GROUP_BUY_PICKUP: { label: 'Group Buy Pickup', color: '#F43F5E', pill: 'bg-rose-50 text-rose-700 border-rose-200' },
  BOOKING: { label: 'Bookings', color: '#3B82F6', pill: 'bg-blue-50 text-blue-700 border-blue-200' },
  PAYMENT: { label: 'Payments', color: '#EF4444', pill: 'bg-red-50 text-red-700 border-red-200' },
  MAINTENANCE: { label: 'Maintenance', color: '#64748B', pill: 'bg-slate-100 text-slate-700 border-slate-300' },
  COMMUNITY_MARKET: { label: 'Markets', color: '#14B8A6', pill: 'bg-teal-50 text-teal-700 border-teal-200' },
};

function fmtMonthYear(d: Date) {
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

function fmtTime(iso: string, tz: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: tz || 'Asia/Kolkata',
    });
  } catch {
    return '';
  }
}

function fmtDatetime(iso: string, tz: string) {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: tz || 'Asia/Kolkata',
    });
  } catch {
    return iso;
  }
}

function startOfWeek(d: Date) {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  start.setDate(start.getDate() - start.getDay());
  return start;
}

function getWeekDays(d: Date) {
  const start = startOfWeek(d);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    return day;
  });
}

function shiftDate(d: Date, view: ViewMode, amount: number) {
  if (view === 'month' || view === 'agenda') return new Date(d.getFullYear(), d.getMonth() + amount, 1);
  const next = new Date(d);
  next.setDate(next.getDate() + amount * (view === 'week' ? 7 : 1));
  return next;
}

function getMonthCells(d: Date): (Date | null)[] {
  const year = d.getFullYear();
  const month = d.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const cells: (Date | null)[] = [];
  for (let i = 0; i < first.getDay(); i++) cells.push(null);
  for (let day = 1; day <= last.getDate(); day++) cells.push(new Date(year, month, day));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function groupAgendaEvents(events: CalendarEventDto[], viewDate: Date, mode: AgendaFilterMode = 'all') {
  const start = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
  const end = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0);
  const nowMs = Date.now();
  const source =
    mode === 'actions'
      ? events.filter(isActionableEvent)
      : mode === 'history'
        ? events.filter((e) => new Date(e.endTime).getTime() < nowMs)
        : events;
  const days: { date: Date; events: CalendarEventDto[] }[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dateEvents = eventsOnDay(source, new Date(d));
    if (dateEvents.length > 0) {
      days.push({
        date: new Date(d),
        events: dateEvents.sort((a, b) => a.startTime.localeCompare(b.startTime)),
      });
    }
  }
  if (mode === 'history') days.reverse();
  return days;
}

function EventCard({
  event,
  compact = false,
  isSelected = false,
  onClick,
}: {
  event: CalendarEventDto;
  compact?: boolean;
  isSelected?: boolean;
  onClick: (event: CalendarEventDto) => void;
}) {
  const cfg = CALENDAR_CONFIG[event.calendarType] ?? CALENDAR_CONFIG.COMMUNITY_CALENDAR;
  const accentColor = event.color || cfg.color;
  const startLabel = event.allDay ? 'All day' : fmtTime(event.startTime, event.timezone);
  const rangeLabel = formatEventDateRangeLabel(event);

  if (compact) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick(event);
        }}
        title={`${event.title}${startLabel ? ` · ${startLabel}` : ''}${rangeLabel ? ` (${rangeLabel})` : ''}`}
        className={`w-full cursor-pointer rounded-[7px] border px-1.5 py-1 text-left transition-all ${
          isSelected ? 'ring-2 ring-[#4F46E5] ring-offset-1' : 'hover:brightness-95'
        }`}
        style={{
          backgroundColor: cfg.pastelBg,
          borderColor: cfg.pastelBorder,
          borderLeftWidth: 3,
          borderLeftColor: accentColor,
          opacity: event.isCancelled ? 0.55 : 1,
        }}
      >
        <div
          className={`flex items-center gap-1 truncate text-[11px] font-semibold leading-tight ${
            event.isCancelled ? 'line-through' : ''
          }`}
          style={{ color: cfg.pastelText }}
        >
          <span className="flex-1 truncate">{event.title}</span>
          {event.hasReminder ? <span className="shrink-0 text-[9px]">🔔</span> : null}
        </div>
        {startLabel || rangeLabel ? (
          <div className="mt-0.5 truncate text-[9.5px] font-medium leading-tight opacity-80" style={{ color: cfg.pastelText }}>
            {rangeLabel ? `${startLabel} · ${rangeLabel}` : startLabel}
          </div>
        ) : null}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onClick(event)}
      className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-left transition-all ${
        isSelected
          ? 'border-[#4F46E5] ring-2 ring-[#4F46E5]/15 shadow-sm'
          : 'border-slate-200/85 hover:border-indigo-200 hover:shadow-xs'
      }`}
      style={{
        borderLeftWidth: 4,
        borderLeftColor: accentColor,
        opacity: event.isCancelled ? 0.65 : 1,
      }}
    >
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-sm"
        style={{ backgroundColor: cfg.pastelBg, borderColor: cfg.pastelBorder }}
      >
        {cfg.icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="rounded-full border px-2 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: cfg.pastelBg, color: cfg.pastelText, borderColor: cfg.pastelBorder }}
          >
            {cfg.label}
          </span>
          {event.isCancelled ? (
            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">
              Cancelled
            </span>
          ) : null}
          {event.hasReminder ? (
            <span className="rounded-full bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#4F46E5]">
              🔔 Reminder
            </span>
          ) : null}
        </div>
        <div className={`mt-1 truncate text-sm font-bold text-[#1E255E] ${event.isCancelled ? 'line-through' : ''}`}>
          {event.title}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
          <span>
            {event.allDay
              ? 'All day'
              : `${fmtTime(event.startTime, event.timezone)} – ${fmtTime(event.endTime, event.timezone)}`}
          </span>
          {rangeLabel ? (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
              {rangeLabel}
            </span>
          ) : null}
          {event.location ? <span className="max-w-[220px] truncate">{event.location}</span> : null}
        </div>
      </div>
    </button>
  );
}

export default function ResidentCalendarPage({
  canManageEvents = false,
  canManageSports = false,
}: {
  canManageEvents?: boolean;
  canManageSports?: boolean;
}) {
  const navigate = useNavigate();
  const [section, setSection] = useState<WorkspaceSection>('overview');
  const [view, setView] = useState<ViewMode>('month');
  const [viewDate, setViewDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(() => new Date());
  const [activeCalendars, setActiveCalendars] = useState<CalendarType[]>([]);
  const [events, setEvents] = useState<CalendarEventDto[]>([]);
  const [familyMembers, setFamilyMembers] = useState<FamilyCalendarMemberSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqSeqRef = useRef(0);

  const [panelEvent, setPanelEvent] = useState<CalendarEventDto | null>(null);
  const [modalEvent, setModalEvent] = useState<CalendarEventDto | null>(null);
  const [editEvent, setEditEvent] = useState<CalendarEventDto | undefined>(undefined);
  const [showCreate, setShowCreate] = useState(false);
  const [createDate, setCreateDate] = useState<Date | undefined>(undefined);
  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [collectionCategory, setCollectionCategory] = useState<CalendarType | 'ALL'>('ALL');
  const [agendaMode, setAgendaMode] = useState<AgendaFilterMode>('all');
  const [reminderVal, setReminderVal] = useState(30);
  const [savingReminder, setSavingReminder] = useState(false);
  const [reminderSaved, setReminderSaved] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandDesc, setExpandDesc] = useState(false);

  // Unified 11-Domain Community Timeline state (/api/calendar/timeline)
  const [timelineEvents, setTimelineEvents] = useState<ManaCalendarEventItem[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineDomain, setTimelineDomain] = useState<CalendarDomain | 'ALL'>('ALL');
  const [timelineOnlyMine, setTimelineOnlyMine] = useState(false);

  const canManageCalendar = canManageEvents || canManageSports;
  const calKey = activeCalendars.slice().sort().join(',');

  const loadCalendar = useCallback(async (date: Date, cals: CalendarType[]) => {
    const seq = ++reqSeqRef.current;
    setLoading(true);
    const from = new Date(date.getFullYear(), date.getMonth(), 1);
    from.setDate(from.getDate() - 7);
    const to = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    to.setDate(to.getDate() + 7);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const data = await hubApi.getCalendarEvents(
        fmtLocalDate(from),
        fmtLocalDate(to),
        cals.length ? cals : undefined,
        tz,
      );
      if (seq !== reqSeqRef.current) return;
      setEvents(data);
      setError(null);
    } catch (e: unknown) {
      if (seq !== reqSeqRef.current) return;
      setError(e instanceof Error ? e.message : 'Failed to load calendar.');
    } finally {
      if (seq === reqSeqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCalendar(viewDate, activeCalendars);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewDate.getFullYear(), viewDate.getMonth(), calKey, loadCalendar]);

  useEffect(() => {
    hubApi.getFamilyCalendarMembers().then(setFamilyMembers).catch(() => setFamilyMembers([]));
  }, []);

  const loadTimeline = useCallback(async () => {
    if (section !== 'timeline') return;
    setTimelineLoading(true);
    try {
      const rows = await hubApi.getCalendarTimeline({
        domain: timelineDomain === 'ALL' ? undefined : timelineDomain,
        onlyMine: timelineOnlyMine || undefined,
        q: searchQuery.trim() || undefined,
      });
      setTimelineEvents(rows ?? []);
    } catch {
      setTimelineEvents([]);
    } finally {
      setTimelineLoading(false);
    }
  }, [section, timelineDomain, timelineOnlyMine, searchQuery]);

  useEffect(() => {
    void loadTimeline();
  }, [loadTimeline]);

  const reload = useCallback(() => {
    void loadCalendar(viewDate, activeCalendars);
    if (section === 'timeline') void loadTimeline();
  }, [loadCalendar, loadTimeline, viewDate, activeCalendars, section]);

  const toggleCalendar = (c: CalendarType) =>
    setActiveCalendars((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events
      .filter((e) => collectionCategory === 'ALL' || e.calendarType === collectionCategory)
      .filter((e) =>
        !q ? true : `${e.title} ${e.description ?? ''} ${e.location ?? ''} ${e.eventSource}`.toLowerCase().includes(q),
      );
  }, [events, searchQuery, collectionCategory]);

  const cells = useMemo(() => getMonthCells(viewDate), [viewDate.getFullYear(), viewDate.getMonth()]);
  const today = new Date();
  const weekDays = useMemo(
    () => getWeekDays(viewDate),
    [viewDate.getFullYear(), viewDate.getMonth(), viewDate.getDate()],
  );
  const weekEnd = weekDays[6];

  const todayCount = eventsOnDay(events, today).length;
  const monthEvents = useMemo(
    () => events.filter((e) => isEventInMonth(e, viewDate.getFullYear(), viewDate.getMonth())),
    [events, viewDate.getFullYear(), viewDate.getMonth()],
  );
  const visibleMonthEvents = useMemo(
    () => filteredEvents.filter((e) => isEventInMonth(e, viewDate.getFullYear(), viewDate.getMonth())),
    [filteredEvents, viewDate.getFullYear(), viewDate.getMonth()],
  );

  const monthCount = monthEvents.length;
  const weekCount = events.filter((ev) => weekDays.some((d) => eventsOnDay([ev], d).length > 0)).length;
  const pendingActionCount = monthEvents.filter(isActionableEvent).length;

  const selectedDayEvents = selectedDay
    ? eventsOnDay(filteredEvents, selectedDay).sort((a, b) => a.startTime.localeCompare(b.startTime))
    : [];
  const agendaDays = useMemo(
    () => groupAgendaEvents(filteredEvents, viewDate, agendaMode),
    [filteredEvents, viewDate.getFullYear(), viewDate.getMonth(), agendaMode],
  );

  const featuredEvent = useMemo(() => {
    if (panelEvent) {
      const fresh = filteredEvents.find((e) => e.id === panelEvent.id);
      if (fresh) return fresh;
    }
    if (selectedDayEvents.length > 0) return selectedDayEvents[0];
    const nowMs = Date.now();
    const upcoming = [...visibleMonthEvents]
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .find((e) => new Date(e.endTime).getTime() >= nowMs);
    return upcoming ?? visibleMonthEvents[0] ?? filteredEvents[0] ?? null;
  }, [panelEvent, selectedDayEvents, visibleMonthEvents, filteredEvents]);

  useEffect(() => {
    setReminderSaved(false);
    setReminderError(null);
    setConfirmDeleteId(null);
    setActionError(null);
    setExpandDesc(false);
  }, [featuredEvent?.id]);

  const relatedEvents = useMemo(
    () =>
      [...visibleMonthEvents]
        .filter((e) => e.id !== featuredEvent?.id)
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
        .slice(0, 3),
    [visibleMonthEvents, featuredEvent],
  );

  const handleSectionChange = (next: WorkspaceSection) => {
    setSection(next);
    setAgendaMode('all');
    setCollectionCategory('ALL');
    if (next === 'my-schedule') {
      setActiveCalendars(['MY_CALENDAR', 'FAMILY_CALENDAR', 'SPORTS_CALENDAR', 'APPOINTMENT_CALENDAR', 'PAYMENT_DUES']);
      setView('agenda');
    } else if (next === 'discover') {
      setActiveCalendars(['COMMUNITY_CALENDAR', 'SPORTS_CALENDAR', 'TRIP_EVENT_CALENDAR']);
      setView('month');
    } else {
      setActiveCalendars([]);
      if (next === 'calendar') setView('month');
    }
  };

  const handleExportIcs = () => {
    const from =
      view === 'week'
        ? fmtLocalDate(weekDays[0])
        : view === 'day'
          ? fmtLocalDate(viewDate)
          : fmtLocalDate(new Date(viewDate.getFullYear(), viewDate.getMonth(), 1));
    const to =
      view === 'week'
        ? fmtLocalDate(weekEnd)
        : view === 'day'
          ? fmtLocalDate(viewDate)
          : fmtLocalDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0));
    window.location.href = buildFeedIcsUrl(
      API_BASE,
      from,
      to,
      activeCalendars.length ? activeCalendars : undefined,
    );
  };

  const handleDelete = async (id: string) => {
    const target = events.find((e) => e.id === id) ?? panelEvent ?? modalEvent;
    const numericId = target ? getPersonalEventNumericId(target) : id;
    setActionError(null);
    try {
      await hubApi.deletePersonalCalendarEvent(numericId);
      setConfirmDeleteId(null);
      if (panelEvent?.id === id) setPanelEvent(null);
      if (modalEvent?.id === id) setModalEvent(null);
      reload();
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Failed to delete event.');
    }
  };

  const handleSaveReminder = async () => {
    if (!featuredEvent) return;
    setSavingReminder(true);
    setReminderSaved(false);
    setReminderError(null);
    try {
      await hubApi.setCalendarReminder({
        eventSource: featuredEvent.eventSource,
        sourceId: featuredEvent.sourceId,
        minutesBefore: reminderVal,
        eventStartTime: featuredEvent.startTime,
      });
      setReminderSaved(true);
      reload();
    } catch {
      setReminderError('Could not save reminder. Please try again.');
    } finally {
      setSavingReminder(false);
    }
  };

  const handleRemoveReminder = async () => {
    if (!featuredEvent) return;
    setSavingReminder(true);
    setReminderSaved(false);
    setReminderError(null);
    try {
      await hubApi.removeCalendarReminder(featuredEvent.eventSource, featuredEvent.sourceId);
      reload();
    } catch {
      setReminderError('Could not remove reminder. Please try again.');
    } finally {
      setSavingReminder(false);
    }
  };

  const handleSingleIcs = (ev: CalendarEventDto) => {
    const ics = buildSingleIcs(ev);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ev.title.replace(/[^a-z0-9]/gi, '_')}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShareEvent = async (ev: CalendarEventDto) => {
    const summary = `${ev.title} — ${fmtDatetime(ev.startTime, ev.timezone)}${
      ev.location ? ` @ ${ev.location}` : ''
    }`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
        setCopiedId(ev.id);
        setTimeout(() => setCopiedId(null), 2000);
      }
    } catch {
      // ignore clipboard denial
    }
  };

  const rangeLabel =
    view === 'week'
      ? `${weekDays[0].toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })} – ${weekEnd.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}`
      : view === 'day'
        ? viewDate.toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
        : fmtMonthYear(viewDate);

  const featuredCfg = featuredEvent
    ? CALENDAR_CONFIG[featuredEvent.calendarType] ?? CALENDAR_CONFIG.COMMUNITY_CALENDAR
    : CALENDAR_CONFIG.COMMUNITY_CALENDAR;
  const featuredRangeLabel = featuredEvent ? formatEventDateRangeLabel(featuredEvent) : null;
  const featuredParticularDate = featuredEvent ? getEventDateBounds(featuredEvent).particularDate : null;
  const featuredDeepLink = featuredEvent ? resolveResidentEventDeepLink(featuredEvent) : null;

  const sectionTabs: Array<{ id: WorkspaceSection; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'my-schedule', label: 'My Schedule' },
    { id: 'discover', label: 'Discover' },
    { id: 'timeline', label: '11-Domain Timeline' },
    ...(canManageCalendar ? [{ id: 'admin' as const, label: 'Admin Calendar' }] : []),
  ];

  const availableCategories = [...new Set(events.map((e) => e.calendarType))];
  const adminCounts = events.reduce((acc, ev) => {
    acc[ev.calendarType] = (acc[ev.calendarType] ?? 0) + 1;
    return acc;
  }, {} as Partial<Record<CalendarType, number>>);

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[#1E255E]">
            {section === 'my-schedule'
              ? 'My Schedule'
              : section === 'discover'
                ? 'Discover Activities'
                : section === 'timeline'
                  ? 'Unified Community Timeline'
                  : section === 'admin'
                    ? 'Admin Calendar'
                    : 'Community Calendar'}
          </h1>
          <p className="text-xs text-slate-500">
            Personal, family{familyMembers.length > 0 ? ` (${familyMembers.length} linked)` : ''}, community events, sports, bookings, appointments, dues, and trips in one schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={reload} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </Button>
          <Button size="sm" variant="outline" onClick={handleExportIcs}>
            Export .ICS
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setCreateDate(selectedDay ?? viewDate);
              setShowCreate(true);
            }}
          >
            + Create Event
          </Button>
        </div>
      </div>

      <nav aria-label="Calendar sections" className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs">
        {sectionTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-current={section === tab.id ? 'page' : undefined}
            onClick={() => handleSectionChange(tab.id)}
            className={`shrink-0 cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
              section === tab.id
                ? 'bg-[#4F46E5] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50 hover:text-[#1E255E]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {error ? (
        <NotificationBanner variant="error">
          <div className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={reload} className="cursor-pointer font-bold underline">
              Retry
            </button>
          </div>
        </NotificationBanner>
      ) : null}

      {section === 'my-schedule' || section === 'discover' ? (
        <section className="space-y-4">
          <div
            className={`rounded-2xl border p-5 ${
              section === 'discover'
                ? 'border-violet-200 bg-gradient-to-r from-violet-50 to-indigo-50'
                : 'border-indigo-200 bg-gradient-to-r from-indigo-50 to-sky-50'
            }`}
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-indigo-600">
                  {section === 'discover' ? 'Community activities' : 'Your calendar'}
                </div>
                <h2 className="mt-1 text-xl font-extrabold text-[#1E255E]">
                  {section === 'discover' ? 'Discover activities' : 'My Schedule'}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {section === 'discover'
                    ? 'Browse community events, sports tournaments, and trips.'
                    : 'See personal and family events alongside bookings, appointments, sports, and dues.'}
                </p>
              </div>
              <div className="inline-flex items-center gap-1 rounded-xl border border-white/80 bg-white/90 px-2 py-1 text-xs font-bold text-[#1E255E]">
                <button
                  type="button"
                  onClick={() => setViewDate(shiftDate(viewDate, 'month', -1))}
                  className="cursor-pointer rounded px-2 py-1 text-slate-500 hover:bg-slate-100"
                  aria-label="Previous month"
                >
                  ‹
                </button>
                <span className="px-1.5">{fmtMonthYear(viewDate)}</span>
                <button
                  type="button"
                  onClick={() => setViewDate(shiftDate(viewDate, 'month', 1))}
                  className="cursor-pointer rounded px-2 py-1 text-slate-500 hover:bg-slate-100"
                  aria-label="Next month"
                >
                  ›
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setViewDate(now);
                    setSelectedDay(now);
                  }}
                  className="ml-1 cursor-pointer rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-600"
                >
                  Today
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={section === 'discover' ? 'Search activities…' : 'Search your schedule…'}
                className="min-w-[210px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#1E255E] sm:max-w-sm"
              />
              <select
                aria-label="Filter by calendar category"
                value={collectionCategory}
                onChange={(e) => setCollectionCategory(e.target.value as CalendarType | 'ALL')}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#1E255E]"
              >
                <option value="ALL">All categories</option>
                {availableCategories.map((type) => (
                  <option key={type} value={type}>
                    {CALENDAR_CONFIG[type]?.label ?? type}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                onClick={() => {
                  setCreateDate(undefined);
                  setShowCreate(true);
                }}
              >
                Add personal event
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="grid min-h-36 place-items-center rounded-2xl border border-slate-200 bg-white">
              <Spinner label="Loading calendar activities" />
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
              <p className="text-sm font-bold text-[#1E255E]">Nothing matching these filters</p>
              <p className="mt-1 text-xs text-slate-500">
                Try another category or search term, or add a personal event.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {[...filteredEvents]
                .sort((a, b) => a.startTime.localeCompare(b.startTime))
                .map((ev) => {
                  const { particularDate } = getEventDateBounds(ev);
                  const dateBadge = particularDate.toLocaleDateString('en-IN', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                  });
                  return (
                    <article key={ev.id} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-500">{dateBadge}</span>
                        {ev.hasReminder ? (
                          <span className="text-[10px] font-semibold text-emerald-700">Reminder set</span>
                        ) : null}
                      </div>
                      <EventCard event={ev} onClick={(clicked) => setModalEvent(clicked)} />
                    </article>
                  );
                })}
            </div>
          )}
        </section>
      ) : section === 'timeline' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 p-5 text-white">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                Mana Calendar · 11-Domain Community Timeline
              </div>
              <h2 className="mt-1 text-lg font-bold">Published Community Schedule</h2>
              <p className="mt-0.5 text-xs text-slate-300">
                Unified feed across Events, Pooja, Sports, Academy, Trips, Governance, Group Buy Pickups, Bookings, Payments, Maintenance, and Markets.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTimelineOnlyMine((v) => !v)}
              className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                timelineOnlyMine
                  ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                  : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {timelineOnlyMine ? '✓ My Items Only' : 'Show All Community'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTimelineDomain('ALL')}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold ${
                timelineDomain === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              All Domains
            </button>
            {(Object.keys(DOMAIN_METADATA) as CalendarDomain[]).map((dom) => {
              const meta = DOMAIN_METADATA[dom];
              const active = timelineDomain === dom;
              return (
                <button
                  key={dom}
                  type="button"
                  onClick={() => setTimelineDomain(active ? 'ALL' : dom)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    active ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
                  {meta.label}
                </button>
              );
            })}
          </div>

          {timelineLoading ? (
            <div className="grid min-h-36 place-items-center rounded-2xl border border-slate-200 bg-white">
              <Spinner label="Loading community timeline" />
            </div>
          ) : timelineEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No community timeline items match the active domain filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {timelineEvents.map((ev) => {
                const meta = DOMAIN_METADATA[ev.domain] ?? DOMAIN_METADATA.EVENT;
                return (
                  <div
                    key={ev.id}
                    className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
                  >
                    <div className="absolute bottom-0 left-0 top-0 w-1.5" style={{ backgroundColor: meta.color }} />
                    <div className="space-y-2 pl-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${meta.pill}`}>
                          {meta.label}
                        </span>
                        {ev.badge ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            {ev.badge}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-sm font-bold text-[#1E255E]">{ev.title}</h3>
                      {ev.description ? <p className="line-clamp-2 text-xs text-slate-500">{ev.description}</p> : null}
                      <div className="text-xs text-slate-600">
                        {fmtDatetime(ev.startTime, 'Asia/Kolkata')}
                        {ev.location ? ` · ${ev.location}` : ''}
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 pl-2">
                      {ev.googleCalendarUrl ? (
                        <a
                          href={ev.googleCalendarUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-semibold text-slate-600 hover:text-indigo-600"
                        >
                          + Google Cal ↗
                        </a>
                      ) : (
                        <span />
                      )}
                      {ev.targetRoute && ev.targetRoute !== '/calendar' ? (
                        <Button size="sm" onClick={() => navigate(ev.targetRoute)}>
                          {ev.actionLabel || 'Open'}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : section === 'admin' && canManageCalendar ? (
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-extrabold text-[#1E255E]">Organizer calendar tools</h2>
            <p className="mt-1 text-xs text-slate-500">
              Manage community events and sports tournaments directly in their source modules.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {canManageEvents ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-extrabold text-[#1E255E]">Community events</div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                      {adminCounts.COMMUNITY_CALENDAR ?? 0} calendar items
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">Review upcoming community events and registrations.</p>
                  <Link to="/events" className="mt-3 inline-block text-xs font-bold text-indigo-600 hover:underline">
                    Open Events ↗
                  </Link>
                </div>
              ) : null}
              {canManageSports ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-extrabold text-[#1E255E]">Sports schedule</div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                      {adminCounts.SPORTS_CALENDAR ?? 0} calendar items
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">View tournaments, fixtures, and training sessions.</p>
                  <Link to="/sports/schedule" className="mt-3 inline-block text-xs font-bold text-indigo-600 hover:underline">
                    Open Sports ↗
                  </Link>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : (
        <>
          {section === 'overview' ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                {
                  label: "Today's Activities",
                  value: todayCount,
                  cta: 'View today →',
                  bg: '#EAF4FF',
                  bd: '#CFE3FF',
                  fg: '#2563EB',
                  onClick: () => {
                    const now = new Date();
                    setViewDate(now);
                    setSelectedDay(now);
                    setAgendaMode('all');
                    setView('day');
                  },
                },
                {
                  label: 'This Week',
                  value: weekCount,
                  cta: 'View week →',
                  bg: '#E7F9F1',
                  bd: '#BBEBD5',
                  fg: '#059669',
                  onClick: () => {
                    setAgendaMode('all');
                    setView('week');
                  },
                },
                {
                  label: 'Community Activities',
                  value: monthCount,
                  cta: 'View month →',
                  bg: '#F3EAFF',
                  bd: '#DFCCFF',
                  fg: '#6D28D9',
                  onClick: () => {
                    setAgendaMode('all');
                    setView('agenda');
                  },
                },
                {
                  label: 'Pending Actions',
                  value: pendingActionCount,
                  cta: 'View actions →',
                  bg: '#FFF2E2',
                  bd: '#FEDCB8',
                  fg: '#EA580C',
                  onClick: () => {
                    setAgendaMode('actions');
                    setView('agenda');
                  },
                },
              ].map((card) => (
                <button
                  key={card.label}
                  type="button"
                  onClick={card.onClick}
                  style={{ backgroundColor: card.bg, borderColor: card.bd }}
                  className="cursor-pointer rounded-2xl border px-4 py-3.5 text-left transition-all hover:shadow-sm"
                >
                  <div className="truncate text-[11px] font-semibold text-slate-600">{card.label}</div>
                  <div className="mt-0.5 text-2xl font-extrabold text-[#1E255E]">{card.value}</div>
                  <div style={{ color: card.fg }} className="mt-1 text-[11px] font-semibold">
                    {card.cta}
                  </div>
                </button>
              ))}
            </div>
          ) : null}

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => {
                        const next = shiftDate(viewDate, view, -1);
                        setViewDate(next);
                        if (view === 'day') setSelectedDay(next);
                      }}
                      aria-label="Previous period"
                      className="cursor-pointer px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      ‹
                    </button>
                    <div className="h-4 w-px bg-slate-200" />
                    <button
                      type="button"
                      onClick={() => {
                        const next = shiftDate(viewDate, view, 1);
                        setViewDate(next);
                        if (view === 'day') setSelectedDay(next);
                      }}
                      aria-label="Next period"
                      className="cursor-pointer px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      ›
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      setViewDate(now);
                      setSelectedDay(now);
                    }}
                    className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#1E255E] hover:bg-slate-50"
                  >
                    Today
                  </button>
                  <h2 className="ml-1 text-base font-extrabold text-[#1E255E] sm:text-lg">{rangeLabel}</h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search events…"
                    aria-label="Search calendar events"
                    className="w-44 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-[#1E255E] focus:border-indigo-400 focus:bg-white focus:outline-none"
                  />

                  <div className="inline-flex items-center rounded-xl border border-slate-200/80 bg-slate-50 p-1">
                    {(['month', 'week', 'day', 'agenda'] as ViewMode[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => {
                          if (v !== 'agenda') setAgendaMode('all');
                          if (v === 'day' && selectedDay) setViewDate(selectedDay);
                          setView(v);
                        }}
                        className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold capitalize transition-all ${
                          view === v ? 'bg-[#4F46E5] text-white shadow-xs' : 'text-slate-600 hover:text-[#1E255E]'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowFilters((s) => !s)}
                    className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      showFilters || activeCalendars.length > 0
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Filters{activeCalendars.length > 0 ? ` (${activeCalendars.length})` : ''}
                  </button>
                </div>
              </div>

              {showFilters ? (
                <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveCalendars([])}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold ${
                      activeCalendars.length === 0
                        ? 'border-[#4F46E5] bg-[#4F46E5] text-white'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    All Categories
                  </button>
                  {ALL_CALENDAR_TYPES.map((t) => {
                    const cfg = CALENDAR_CONFIG[t];
                    const isSelected = activeCalendars.includes(t);
                    const tinted = activeCalendars.length === 0 || isSelected;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleCalendar(t)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                          isSelected ? 'ring-1 ring-[#4F46E5]/30' : ''
                        }`}
                        style={{
                          backgroundColor: tinted ? cfg.pastelBg : '#FFFFFF',
                          borderColor: tinted ? cfg.pastelBorder : '#E2E8F0',
                          color: tinted ? cfg.pastelText : '#64748B',
                        }}
                      >
                        <span>{cfg.icon}</span>
                        <span>{cfg.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {view === 'month' ? (
                <div>
                  <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50">
                    {DAY_NAMES.map((d) => (
                      <div key={d} className="py-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7">
                    {cells.map((day, idx) => {
                      const isToday = day ? isSameDay(day, today) : false;
                      const isSelected = day && selectedDay ? isSameDay(day, selectedDay) : false;
                      const dayEvts = day
                        ? eventsOnDay(filteredEvents, day).sort((a, b) => a.startTime.localeCompare(b.startTime))
                        : [];
                      return (
                        <div
                          key={idx}
                          onClick={() => {
                            if (!day) return;
                            setSelectedDay(day);
                            setPanelEvent(null);
                          }}
                          className={`flex min-h-[104px] flex-col gap-1 border-b border-r border-slate-100 p-1.5 transition-colors sm:min-h-[116px] ${
                            day ? 'cursor-pointer' : 'bg-slate-50/40'
                          } ${isSelected ? 'bg-indigo-50/60' : day ? 'bg-white hover:bg-slate-50/80' : ''}`}
                        >
                          {day ? (
                            <>
                              <div className="mb-0.5 flex items-center justify-between px-0.5">
                                <span
                                  className={`inline-flex items-center justify-center text-xs font-bold ${
                                    isToday
                                      ? 'h-6 w-6 rounded-full bg-indigo-600 text-white'
                                      : isSelected
                                        ? 'text-indigo-600'
                                        : 'text-slate-700'
                                  }`}
                                >
                                  {day.getDate()}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCreateDate(day);
                                    setShowCreate(true);
                                  }}
                                  title="Add event on this day"
                                  className="cursor-pointer rounded px-1 text-xs font-bold text-slate-300 hover:text-indigo-600"
                                >
                                  +
                                </button>
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                {dayEvts.slice(0, 3).map((ev) => (
                                  <EventCard
                                    key={ev.id}
                                    event={ev}
                                    compact
                                    isSelected={featuredEvent?.id === ev.id}
                                    onClick={(clicked) => {
                                      setPanelEvent(clicked);
                                      setSelectedDay(getEventDateBounds(clicked).particularDate);
                                    }}
                                  />
                                ))}
                                {dayEvts.length > 3 ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedDay(day);
                                      setViewDate(day);
                                      setView('day');
                                    }}
                                    className="w-full cursor-pointer px-1 text-left text-[10px] font-bold text-indigo-600 hover:underline"
                                  >
                                    +{dayEvts.length - 3} more
                                  </button>
                                ) : null}
                              </div>
                            </>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {view === 'week' ? (
                <CalendarTimeGrid
                  days={weekDays}
                  events={filteredEvents}
                  onSelect={(clicked) => {
                    setPanelEvent(clicked);
                    setSelectedDay(getEventDateBounds(clicked).particularDate);
                  }}
                  onOpenDay={(day) => {
                    setViewDate(day);
                    setSelectedDay(day);
                    setView('day');
                  }}
                  onAdd={(day) => {
                    setSelectedDay(day);
                    setCreateDate(day);
                    setShowCreate(true);
                  }}
                />
              ) : null}

              {view === 'day' ? (
                <CalendarTimeGrid
                  days={[viewDate]}
                  events={filteredEvents}
                  onSelect={(clicked) => {
                    setPanelEvent(clicked);
                    setSelectedDay(getEventDateBounds(clicked).particularDate);
                  }}
                  onAdd={(day) => {
                    setCreateDate(day);
                    setShowCreate(true);
                  }}
                />
              ) : null}

              {view === 'agenda' ? (
                <div className="space-y-4 p-4">
                  {agendaMode !== 'all' ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs">
                      <span className="font-semibold text-amber-900">
                        {agendaMode === 'actions'
                          ? 'Showing events with reminders, payment dues & appointments'
                          : `Showing past events in ${fmtMonthYear(viewDate)}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAgendaMode('all')}
                        className="cursor-pointer font-bold text-indigo-700 hover:underline"
                      >
                        Show all
                      </button>
                    </div>
                  ) : null}

                  {agendaDays.length === 0 ? (
                    <div className="py-10 text-center text-sm text-slate-500">
                      No events scheduled in {fmtMonthYear(viewDate)}.
                    </div>
                  ) : (
                    agendaDays.map(({ date, events: dayEvts }) => (
                      <div key={date.toISOString()} className="space-y-2">
                        <div
                          className={`px-1 text-xs font-extrabold uppercase tracking-wider ${
                            isSameDay(date, today) ? 'text-indigo-600' : 'text-slate-500'
                          }`}
                        >
                          {date.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' })}
                          {isSameDay(date, today) ? ' · Today' : ''}
                        </div>
                        <div className="space-y-2">
                          {dayEvts.map((ev) => (
                            <EventCard
                              key={ev.id}
                              event={ev}
                              isSelected={featuredEvent?.id === ev.id}
                              onClick={(clicked) => {
                                setPanelEvent(clicked);
                                setSelectedDay(getEventDateBounds(clicked).particularDate);
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 text-[11px]">
                <span className="font-bold text-slate-500">Quick Links:</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCalendars(['MY_CALENDAR', 'FAMILY_CALENDAR']);
                    setAgendaMode('all');
                    setView('agenda');
                  }}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1 font-semibold text-[#1E255E] hover:border-indigo-200"
                >
                  My Schedule
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCalendars(['COMMUNITY_CALENDAR', 'SPORTS_CALENDAR', 'TRIP_EVENT_CALENDAR']);
                    setAgendaMode('all');
                    setView('month');
                  }}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1 font-semibold text-[#1E255E] hover:border-indigo-200"
                >
                  Discover Activities
                </button>
                <button
                  type="button"
                  onClick={handleExportIcs}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1 font-semibold text-[#1E255E] hover:border-indigo-200"
                >
                  Calendar Sync (.ics)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCalendars([]);
                    setAgendaMode('history');
                    setView('agenda');
                  }}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1 font-semibold text-[#1E255E] hover:border-indigo-200"
                >
                  Event History
                </button>
              </div>
            </div>

            <aside className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs xl:sticky xl:top-20">
              {selectedDay && selectedDayEvents.length > 1 ? (
                <div className="space-y-1.5 border-b border-slate-100 bg-slate-50/90 px-4 py-2.5">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-[#1E255E]">
                    <span>
                      On {selectedDay.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })} ({selectedDayEvents.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setViewDate(selectedDay);
                        setView('day');
                      }}
                      className="cursor-pointer text-[10.5px] font-bold text-indigo-600 hover:underline"
                    >
                      Open Day
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {selectedDayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          setPanelEvent(ev);
                          setSelectedDay(getEventDateBounds(ev).particularDate);
                        }}
                        className={`max-w-full cursor-pointer truncate rounded-lg border px-2 py-1 text-[10.5px] font-semibold ${
                          featuredEvent?.id === ev.id
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {ev.title}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {featuredEvent ? (
                <>
                  <div
                    className="flex h-28 flex-col justify-between px-4 py-3 text-white"
                    style={{ background: featuredCfg.bannerGradient }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          featuredEvent.isCancelled ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-white'
                        }`}
                      >
                        {featuredEvent.isCancelled
                          ? 'Cancelled'
                          : featuredEvent.hasReminder
                            ? 'Reminder Active'
                            : 'Scheduled'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setModalEvent(featuredEvent)}
                          className="cursor-pointer rounded-lg bg-black/25 px-2 py-1 text-[11px] font-bold text-white hover:bg-black/40"
                        >
                          Expand
                        </button>
                        {panelEvent ? (
                          <button
                            type="button"
                            onClick={() => setPanelEvent(null)}
                            className="cursor-pointer rounded-lg bg-black/25 px-2 py-1 text-[11px] text-white hover:bg-black/40"
                          >
                            ✕
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-end justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold text-white/90">
                        {featuredEvent.eventSource.replace(/_/g, ' ')}
                      </span>
                      <span className="text-2xl leading-none">{featuredCfg.icon}</span>
                    </div>
                  </div>

                  <div className="space-y-3.5 p-4">
                    <div>
                      <h3 className={`text-base font-extrabold text-[#1E255E] ${featuredEvent.isCancelled ? 'line-through opacity-60' : ''}`}>
                        {featuredEvent.title}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className="rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: featuredCfg.pastelBg,
                            color: featuredCfg.pastelText,
                            borderColor: featuredCfg.pastelBorder,
                          }}
                        >
                          {featuredCfg.icon} {featuredCfg.label}
                        </span>
                        <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600">
                          {featuredEvent.allDay ? 'All day' : 'Timed Event'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-600">
                      <div className="font-semibold text-[#1E255E]">
                        {featuredEvent.allDay
                          ? `${(featuredParticularDate ?? new Date(featuredEvent.startTime)).toLocaleDateString('en-IN', {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })} · All day`
                          : fmtDatetime(featuredEvent.startTime, featuredEvent.timezone)}
                      </div>
                      {!featuredEvent.allDay ? (
                        <div className="text-[11px] text-slate-500">
                          to {fmtDatetime(featuredEvent.endTime, featuredEvent.timezone)}
                        </div>
                      ) : null}
                      {featuredRangeLabel ? (
                        <div className="text-[11px] font-semibold text-indigo-600">
                          Schedule window: {featuredRangeLabel}
                        </div>
                      ) : null}
                      {featuredEvent.location ? (
                        <div className="pt-1 text-[#1E255E]">
                          {featuredEvent.location}
                          {isAddress(featuredEvent.location) ? (
                            <a
                              href={`https://maps.google.com/?q=${encodeURIComponent(featuredEvent.location)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-1.5 text-[11px] font-semibold text-indigo-600 hover:underline"
                            >
                              Map ↗
                            </a>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {featuredEvent.description ? (
                      <div className="border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-600">
                        <p className={!expandDesc && featuredEvent.description.length > 120 ? 'line-clamp-3' : ''}>
                          {featuredEvent.description}
                        </p>
                        {featuredEvent.description.length > 120 ? (
                          <button
                            type="button"
                            onClick={() => setExpandDesc((v) => !v)}
                            className="mt-1 cursor-pointer text-[11px] font-bold text-indigo-600 hover:underline"
                          >
                            {expandDesc ? 'Show less' : 'Read more'}
                          </button>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-2.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#1E255E]">
                        <span>Event Reminder</span>
                        {reminderSaved ? <span className="text-emerald-600">✓ Saved</span> : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label="Reminder lead time"
                          value={reminderVal}
                          onChange={(e) => setReminderVal(Number(e.target.value))}
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#1E255E]"
                        >
                          {REMINDER_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleSaveReminder()}
                          disabled={savingReminder}
                          className="cursor-pointer rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#4338CA] disabled:opacity-60"
                        >
                          {savingReminder ? 'Saving…' : 'Save'}
                        </button>
                        {featuredEvent.hasReminder ? (
                          <button
                            type="button"
                            onClick={() => void handleRemoveReminder()}
                            disabled={savingReminder}
                            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                          >
                            Off
                          </button>
                        ) : null}
                      </div>
                      {reminderError ? <div className="text-[11px] text-rose-600">{reminderError}</div> : null}
                    </div>

                    {actionError ? (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                        {actionError}
                      </div>
                    ) : null}

                    <div className="space-y-2">
                      <Button className="w-full" size="sm" onClick={() => setModalEvent(featuredEvent)}>
                        Open Event Details
                      </Button>

                      {featuredDeepLink ? (
                        <button
                          type="button"
                          onClick={() => navigate(featuredDeepLink.to)}
                          className="w-full cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50/70 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                        >
                          {featuredDeepLink.label} ↗
                        </button>
                      ) : null}

                      {featuredEvent.eventSource === 'PERSONAL' ? (
                        confirmDeleteId === featuredEvent.id ? (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDelete(featuredEvent.id)}
                              className="cursor-pointer rounded-xl bg-rose-600 py-2 text-xs font-bold text-white"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="cursor-pointer rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setEditEvent(featuredEvent)}
                              className="cursor-pointer rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-[#1E255E] hover:bg-slate-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(featuredEvent.id)}
                              className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                            >
                              Delete
                            </button>
                          </div>
                        )
                      ) : null}
                    </div>

                    <div className="grid grid-cols-3 gap-1 border-t border-slate-100 pt-2 text-[11px] font-semibold text-slate-600">
                      <button
                        type="button"
                        onClick={() => handleSingleIcs(featuredEvent)}
                        className="cursor-pointer rounded-lg py-1.5 hover:bg-slate-50 hover:text-indigo-600"
                      >
                        Add to Cal
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareEvent(featuredEvent)}
                        className="cursor-pointer rounded-lg py-1.5 hover:bg-slate-50 hover:text-indigo-600"
                      >
                        {copiedId === featuredEvent.id ? 'Copied!' : 'Share'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const { particularDate } = getEventDateBounds(featuredEvent);
                          setViewDate(particularDate);
                          setSelectedDay(particularDate);
                          setView('day');
                        }}
                        className="cursor-pointer rounded-lg py-1.5 hover:bg-slate-50 hover:text-indigo-600"
                      >
                        View Day
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3 p-6 text-center">
                  <div className="text-sm font-extrabold text-[#1E255E]">No event selected</div>
                  <p className="text-xs text-slate-500">
                    Pick any event on the calendar or create a new personal or family activity.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => {
                      setCreateDate(selectedDay ?? viewDate);
                      setShowCreate(true);
                    }}
                  >
                    + Create Event
                  </Button>
                </div>
              )}

              {relatedEvents.length > 0 ? (
                <div className="space-y-2 border-t border-slate-100 bg-slate-50/80 px-4 py-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#1E255E]">Related Events</span>
                    <button
                      type="button"
                      onClick={() => setView('agenda')}
                      className="cursor-pointer text-[11px] font-bold text-indigo-600 hover:underline"
                    >
                      View all →
                    </button>
                  </div>
                  <div className="space-y-2">
                    {relatedEvents.map((ev) => {
                      const cfg = CALENDAR_CONFIG[ev.calendarType] ?? CALENDAR_CONFIG.COMMUNITY_CALENDAR;
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            setPanelEvent(ev);
                            setSelectedDay(getEventDateBounds(ev).particularDate);
                          }}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white p-2.5 text-left hover:border-indigo-200"
                        >
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-base"
                            style={{ backgroundColor: cfg.pastelBg, borderColor: cfg.pastelBorder }}
                          >
                            {cfg.icon}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-[#1E255E]">{ev.title}</div>
                            <div className="mt-0.5 truncate text-[10.5px] text-slate-500">
                              {getEventDateBounds(ev).particularDate.toLocaleDateString('en-IN', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })}
                              {!ev.allDay ? ` · ${fmtTime(ev.startTime, ev.timezone)}` : ''}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </aside>
          </div>
        </>
      )}

      {modalEvent ? (
        <EventDetailModal
          event={modalEvent}
          onClose={() => setModalEvent(null)}
          onEdit={(ev) => {
            setEditEvent(ev);
            setModalEvent(null);
          }}
          onDelete={(id) => void handleDelete(id)}
          onReminderChanged={reload}
        />
      ) : null}

      {showCreate || editEvent ? (
        <PersonalEventModal
          event={editEvent}
          defaultDate={createDate}
          onClose={() => {
            setShowCreate(false);
            setEditEvent(undefined);
          }}
          onSaved={() => {
            setShowCreate(false);
            setEditEvent(undefined);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}
