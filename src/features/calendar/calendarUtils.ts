import type { CalendarEventDto, CalendarType } from '@manacommunityapp/types';

export interface CalendarTypeStyle {
  label: string;
  color: string;
  icon: string;
  pastelBg: string;
  pastelBorder: string;
  pastelText: string;
  bannerGradient: string;
}

export const CALENDAR_CONFIG: Record<CalendarType, CalendarTypeStyle> = {
  MY_CALENDAR: {
    label: 'My Calendar',
    color: '#4F46E5',
    icon: '📅',
    pastelBg: '#EEF2FF',
    pastelBorder: '#C7D2FE',
    pastelText: '#3730A3',
    bannerGradient: 'linear-gradient(135deg, #312E81 0%, #4F46E5 100%)',
  },
  FAMILY_CALENDAR: {
    label: 'Family',
    color: '#7C3AED',
    icon: '👨‍👩‍👧',
    pastelBg: '#F3EAFF',
    pastelBorder: '#DDD6FE',
    pastelText: '#6D28D9',
    bannerGradient: 'linear-gradient(135deg, #5B21B6 0%, #7C3AED 100%)',
  },
  COMMUNITY_CALENDAR: {
    label: 'Community',
    color: '#059669',
    icon: '🏘️',
    pastelBg: '#E6F9F0',
    pastelBorder: '#A7F3D0',
    pastelText: '#047857',
    bannerGradient: 'linear-gradient(135deg, #065F46 0%, #10B981 100%)',
  },
  SPORTS_CALENDAR: {
    label: 'Sports',
    color: '#16A34A',
    icon: '⚽',
    pastelBg: '#EAFBE7',
    pastelBorder: '#BBF7D0',
    pastelText: '#15803D',
    bannerGradient: 'linear-gradient(135deg, #14532D 0%, #16A34A 100%)',
  },
  PAYMENT_DUES: {
    label: 'Payments',
    color: '#EA580C',
    icon: '💳',
    pastelBg: '#FFF1E2',
    pastelBorder: '#FED7AA',
    pastelText: '#C2410C',
    bannerGradient: 'linear-gradient(135deg, #9A3412 0%, #EA580C 100%)',
  },
  APPOINTMENT_CALENDAR: {
    label: 'Appointments',
    color: '#0284C7',
    icon: '🩺',
    pastelBg: '#E8F4FF',
    pastelBorder: '#BAE6FD',
    pastelText: '#0369A1',
    bannerGradient: 'linear-gradient(135deg, #075985 0%, #0284C7 100%)',
  },
  STAFF_SCHEDULE: {
    label: 'Services',
    color: '#475569',
    icon: '🔧',
    pastelBg: '#F1F5F9',
    pastelBorder: '#CBD5E1',
    pastelText: '#334155',
    bannerGradient: 'linear-gradient(135deg, #1E293B 0%, #475569 100%)',
  },
  TRIP_EVENT_CALENDAR: {
    label: 'Trips & Events',
    color: '#DB2777',
    icon: '✈️',
    pastelBg: '#FCEAF4',
    pastelBorder: '#FBCFE8',
    pastelText: '#BE185D',
    bannerGradient: 'linear-gradient(135deg, #9D174D 0%, #DB2777 100%)',
  },
};

export const ALL_CALENDAR_TYPES = Object.keys(CALENDAR_CONFIG) as CalendarType[];

const UTC_MIDNIGHT_RE = /T00:00:00(?:\.000)?Z$/;

export function fmtLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Resolves inclusive local start date, inclusive local end date, and particular calendar date.
 * Backend adapters emit allDay UTC events with exclusive midnight endTime (end.plusDays(1)).
 */
export function getEventDateBounds(event: CalendarEventDto): {
  startDay: Date;
  endDay: Date;
  particularDate: Date;
  isMultiDay: boolean;
} {
  const startRaw = new Date(event.startTime);
  const endRaw = new Date(event.endTime || event.startTime);

  if (Number.isNaN(startRaw.getTime())) {
    const fallback = startOfLocalDay(new Date());
    return { startDay: fallback, endDay: fallback, particularDate: fallback, isMultiDay: false };
  }

  const useUtcCalendarDate =
    event.allDay && (event.timezone === 'UTC' || UTC_MIDNIGHT_RE.test(event.startTime));

  if (useUtcCalendarDate) {
    const startDay = new Date(
      startRaw.getUTCFullYear(),
      startRaw.getUTCMonth(),
      startRaw.getUTCDate(),
    );
    const validEnd = Number.isNaN(endRaw.getTime()) ? startRaw : endRaw;
    const isExclusiveMidnight =
      validEnd.getTime() > startRaw.getTime() &&
      validEnd.getUTCHours() === 0 &&
      validEnd.getUTCMinutes() === 0 &&
      validEnd.getUTCSeconds() === 0 &&
      validEnd.getUTCMilliseconds() === 0;
    const adjustedEnd = isExclusiveMidnight ? new Date(validEnd.getTime() - 1) : validEnd;
    const endDay = new Date(
      adjustedEnd.getUTCFullYear(),
      adjustedEnd.getUTCMonth(),
      adjustedEnd.getUTCDate(),
    );
    const normalizedEnd = endDay < startDay ? startDay : endDay;
    return {
      startDay,
      endDay: normalizedEnd,
      particularDate: startDay,
      isMultiDay: normalizedEnd.getTime() > startDay.getTime(),
    };
  }

  const startDay = startOfLocalDay(startRaw);
  const validEnd = Number.isNaN(endRaw.getTime()) ? startRaw : endRaw;
  const isExclusiveLocalMidnight =
    event.allDay &&
    validEnd.getTime() > startRaw.getTime() &&
    validEnd.getHours() === 0 &&
    validEnd.getMinutes() === 0 &&
    validEnd.getSeconds() === 0 &&
    validEnd.getMilliseconds() === 0;
  const adjustedEnd = isExclusiveLocalMidnight ? new Date(validEnd.getTime() - 1) : validEnd;
  const endDay = startOfLocalDay(adjustedEnd);
  const normalizedEnd = endDay < startDay ? startDay : endDay;

  return {
    startDay,
    endDay: normalizedEnd,
    particularDate: startDay,
    isMultiDay: normalizedEnd.getTime() > startDay.getTime(),
  };
}

export function isEventOnDay(event: CalendarEventDto, day: Date): boolean {
  const { particularDate } = getEventDateBounds(event);
  return isSameDay(particularDate, day);
}

export function eventsOnDay(events: CalendarEventDto[], day: Date): CalendarEventDto[] {
  return events.filter((e) => isEventOnDay(e, day));
}

export function isEventInMonth(event: CalendarEventDto, year: number, month: number): boolean {
  const { particularDate } = getEventDateBounds(event);
  return particularDate.getFullYear() === year && particularDate.getMonth() === month;
}

export function formatEventDateRangeLabel(event: CalendarEventDto): string | null {
  const { startDay, endDay, isMultiDay } = getEventDateBounds(event);
  if (!isMultiDay) return null;
  const sameYear = startDay.getFullYear() === endDay.getFullYear();
  const startLabel = startDay.toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
  });
  const endLabel = endDay.toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  return `${startLabel} – ${endLabel}`;
}

export function isActionableEvent(event: CalendarEventDto): boolean {
  return (
    event.hasReminder ||
    event.calendarType === 'PAYMENT_DUES' ||
    event.calendarType === 'APPOINTMENT_CALENDAR'
  );
}

export function isAddress(loc?: string | null): boolean {
  if (!loc) return false;
  return (
    loc.includes(',') ||
    loc.toLowerCase().includes('block') ||
    /^\d|^[A-Z][a-z]+,/.test(loc) ||
    loc.length > 20
  );
}

export function buildSingleIcs(event: CalendarEventDto): string {
  const esc = (s: string) => s.replace(/[,;\\]/g, '\\$&').replace(/\n/g, '\\n');
  const dtFmt = (iso: string) =>
    new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  const { startDay, endDay } = getEventDateBounds(event);
  const nextAfterEnd = new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate() + 1);
  const ymd = (d: Date) => fmtLocalDate(d).replace(/-/g, '');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ManaCommunity//Calendar//EN',
    'BEGIN:VEVENT',
    `UID:${event.id.replace(/:/g, '-')}@manacommunity.app`,
    `DTSTAMP:${dtFmt(new Date().toISOString())}`,
    event.allDay ? `DTSTART;VALUE=DATE:${ymd(startDay)}` : `DTSTART:${dtFmt(event.startTime)}`,
    event.allDay ? `DTEND;VALUE=DATE:${ymd(nextAfterEnd)}` : `DTEND:${dtFmt(event.endTime)}`,
    `SUMMARY:${esc(event.title)}`,
    event.description ? `DESCRIPTION:${esc(event.description)}` : '',
    event.location ? `LOCATION:${esc(event.location)}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}

export function buildFeedIcsUrl(
  baseUrl: string,
  from: string,
  to: string,
  calendars?: CalendarType[],
): string {
  const params = new URLSearchParams({ from, to });
  if (calendars?.length) params.set('calendars', calendars.join(','));
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  return `${normalizedBase}/calendar/ics?${params}`;
}

export function getPersonalEventNumericId(event: CalendarEventDto): string {
  if (event.sourceId && /^\d+$/.test(event.sourceId)) return event.sourceId;
  const parts = (event.id || '').split(':');
  if (parts.length >= 2 && /^\d+$/.test(parts[1])) return parts[1];
  return event.sourceId || event.id;
}

export interface EventDeepLink {
  to: string;
  label: string;
}

/** Resolves backend calendar deepLinkType/calendarType to valid routes in mana-resident-app. */
export function resolveResidentEventDeepLink(event: CalendarEventDto): EventDeepLink | null {
  const type = (event.deepLinkType || '').toUpperCase();
  const source = (event.eventSource || '').toUpperCase();
  if (type === 'SPORTS_TOURNAMENT' || event.calendarType === 'SPORTS_CALENDAR') {
    return { to: '/sports/schedule', label: 'Open Sports Schedule' };
  }
  if (type === 'EVENT' || event.calendarType === 'COMMUNITY_CALENDAR') {
    return { to: '/events', label: 'Open Events' };
  }
  if (type === 'TRIP' || event.calendarType === 'TRIP_EVENT_CALENDAR') {
    return { to: '/travel', label: 'Open Travel & Trips' };
  }
  if (type === 'HEALTH_APPOINTMENT' || event.calendarType === 'APPOINTMENT_CALENDAR') {
    return { to: '/health', label: 'Open Appointments' };
  }
  if (type === 'PAYMENT_ORDER' || event.calendarType === 'PAYMENT_DUES') {
    return { to: '/society-dues', label: 'Open Society Dues' };
  }
  if (type === 'RESOURCE_BOOKING') {
    return { to: '/bookings', label: 'Open Bookings' };
  }
  if (type === 'HOME_SERVICE' || event.calendarType === 'STAFF_SCHEDULE') {
    return { to: '/services/track', label: 'Open Service Tracking' };
  }
  if (source === 'POOJA_EVENT') {
    return { to: '/pooja', label: 'Open Pooja & Events' };
  }
  if (source === 'FOOD_ORDER') {
    return { to: '/fresh', label: 'Open Mana Fresh' };
  }
  return null;
}
