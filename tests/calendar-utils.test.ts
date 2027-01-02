import assert from 'node:assert/strict';
import test from 'node:test';
import type { CalendarEventDto } from '@manacommunityapp/types';
import {
  buildFeedIcsUrl,
  buildSingleIcs,
  eventsOnDay,
  fmtLocalDate,
  formatEventDateRangeLabel,
  getEventDateBounds,
  getPersonalEventNumericId,
  isActionableEvent,
  isEventInMonth,
  isEventOnDay,
  resolveResidentEventDeepLink,
} from '../src/features/calendar/calendarUtils.ts';

function makeEvent(overrides: Partial<CalendarEventDto> = {}): CalendarEventDto {
  return {
    id: 'SPORTS_EVENT:1',
    title: 'Tournament: Cricket Premier League',
    startTime: '2026-12-10T00:00:00Z',
    endTime: '2026-12-26T00:00:00Z',
    allDay: true,
    timezone: 'UTC',
    calendarType: 'SPORTS_CALENDAR',
    eventSource: 'SPORTS_EVENT',
    sourceId: '42',
    color: '#D97706',
    isCancelled: false,
    hasReminder: false,
    deepLinkType: 'SPORTS_TOURNAMENT',
    deepLinkId: '9',
    ...overrides,
  };
}

test('shows multi-day tournament only on its start date without spanning every day', () => {
  const tournament = makeEvent({
    startTime: '2026-12-10T00:00:00Z',
    endTime: '2026-12-26T00:00:00Z',
    allDay: true,
    timezone: 'UTC',
  });

  const bounds = getEventDateBounds(tournament);
  assert.equal(fmtLocalDate(bounds.startDay), '2026-12-10');
  assert.equal(fmtLocalDate(bounds.endDay), '2026-12-25');
  assert.equal(bounds.isMultiDay, true);

  assert.equal(isEventOnDay(tournament, new Date(2026, 11, 10)), true);
  assert.equal(isEventOnDay(tournament, new Date(2026, 11, 11)), false);
  assert.equal(isEventOnDay(tournament, new Date(2026, 11, 25)), false);
  assert.equal(eventsOnDay([tournament], new Date(2026, 11, 10)).length, 1);
  assert.equal(isEventInMonth(tournament, 2026, 11), true);

  const rangeLabel = formatEventDateRangeLabel(tournament);
  assert.ok(rangeLabel && rangeLabel.includes('10') && rangeLabel.includes('25'));
});

test('prevents single-day allDay UTC midnight events from spilling onto the next day', () => {
  const singleDay = makeEvent({
    id: 'TRIP:7',
    title: 'Trip: Weekend Trek',
    startTime: '2026-12-19T00:00:00Z',
    endTime: '2026-12-20T00:00:00Z',
    allDay: true,
    timezone: 'UTC',
    calendarType: 'TRIP_EVENT_CALENDAR',
    eventSource: 'TRIP',
  });

  const bounds = getEventDateBounds(singleDay);
  assert.equal(fmtLocalDate(bounds.startDay), '2026-12-19');
  assert.equal(fmtLocalDate(bounds.endDay), '2026-12-19');
  assert.equal(bounds.isMultiDay, false);
  assert.equal(formatEventDateRangeLabel(singleDay), null);
  assert.equal(isEventOnDay(singleDay, new Date(2026, 11, 19)), true);
  assert.equal(isEventOnDay(singleDay, new Date(2026, 11, 20)), false);
});

test('extracts numeric personal event IDs from composite or recurring IDs', () => {
  assert.equal(
    getPersonalEventNumericId(makeEvent({ id: 'PERSONAL:123', sourceId: '123', eventSource: 'PERSONAL' })),
    '123',
  );
  assert.equal(
    getPersonalEventNumericId(makeEvent({ id: 'PERSONAL:456:1734567890', sourceId: '', eventSource: 'PERSONAL' })),
    '456',
  );
});

test('resolves deep links to valid mana-resident-app routes', () => {
  assert.equal(resolveResidentEventDeepLink(makeEvent({ deepLinkType: 'SPORTS_TOURNAMENT' }))?.to, '/sports/schedule');
  assert.equal(resolveResidentEventDeepLink(makeEvent({ deepLinkType: 'EVENT', calendarType: 'COMMUNITY_CALENDAR' }))?.to, '/events');
  assert.equal(resolveResidentEventDeepLink(makeEvent({ deepLinkType: 'TRIP', calendarType: 'TRIP_EVENT_CALENDAR' }))?.to, '/travel');
  assert.equal(resolveResidentEventDeepLink(makeEvent({ deepLinkType: 'HEALTH_APPOINTMENT', calendarType: 'APPOINTMENT_CALENDAR' }))?.to, '/health');
  assert.equal(resolveResidentEventDeepLink(makeEvent({ deepLinkType: 'PAYMENT_ORDER', calendarType: 'PAYMENT_DUES' }))?.to, '/society-dues');
  assert.equal(resolveResidentEventDeepLink(makeEvent({ deepLinkType: 'RESOURCE_BOOKING', calendarType: 'MY_CALENDAR' }))?.to, '/bookings');
  assert.equal(resolveResidentEventDeepLink(makeEvent({ deepLinkType: 'HOME_SERVICE', calendarType: 'STAFF_SCHEDULE' }))?.to, '/services/track');
  assert.equal(resolveResidentEventDeepLink(makeEvent({ deepLinkType: 'PERSONAL_EVENT', calendarType: 'MY_CALENDAR' })), null);
});

test('builds ICS exports and actionable flags accurately', () => {
  const ics = buildSingleIcs(
    makeEvent({
      title: 'Match, Finals; Day 1',
      allDay: true,
      startTime: '2026-12-19T00:00:00Z',
      endTime: '2026-12-20T00:00:00Z',
    }),
  );
  assert.match(ics, /DTSTART;VALUE=DATE:20261219/);
  assert.match(ics, /DTEND;VALUE=DATE:20261220/);
  assert.match(ics, /SUMMARY:Match\\, Finals\\; Day 1/);

  assert.equal(
    buildFeedIcsUrl('/api/', '2027-01-01', '2027-01-31', ['MY_CALENDAR', 'SPORTS_CALENDAR']),
    '/api/calendar/ics?from=2027-01-01&to=2027-01-31&calendars=MY_CALENDAR%2CSPORTS_CALENDAR',
  );

  assert.equal(isActionableEvent(makeEvent({ hasReminder: true })), true);
  assert.equal(isActionableEvent(makeEvent({ calendarType: 'PAYMENT_DUES' })), true);
  assert.equal(isActionableEvent(makeEvent({ calendarType: 'APPOINTMENT_CALENDAR' })), true);
  assert.equal(isActionableEvent(makeEvent({ calendarType: 'SPORTS_CALENDAR', hasReminder: false })), false);
});
