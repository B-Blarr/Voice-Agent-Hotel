import { describe, expect, it } from 'vitest';
import {
  formatCallbackStatus,
  formatCategory,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatGuests,
  formatStatus,
  formatWakeUpCallStatus,
  formatWakeUpCaller,
  formatWakeUpTime,
} from './format';

describe('formatDate', () => {
  it('turns an ISO date into the German format', () => {
    expect(formatDate('2027-11-20')).toBe('20.11.2027');
  });
});

describe('formatDateTime', () => {
  it('shows date and time in German time without seconds', () => {
    expect(formatDateTime('2026-11-28T14:30:12.345Z')).toBe('28.11.2026, 15:30');
  });

  it('adds a leading zero to single digits', () => {
    expect(formatDateTime('2026-03-05T07:05:00+01:00')).toBe('05.03.2026, 07:05');
  });
});

describe('formatCategory', () => {
  it('turns a known category into its name', () => {
    expect(formatCategory('doppelzimmer')).toBe('Doppelzimmer');
  });

  it('keeps an unknown category as it is', () => {
    expect(formatCategory('baumhaus')).toBe('baumhaus');
  });
});

describe('formatGuests', () => {
  it('uses the singular for one adult', () => {
    expect(formatGuests(1, 0, 0)).toBe('1 Erwachsener');
  });

  it('leaves out children and babies when there are none', () => {
    expect(formatGuests(2, 0, 0)).toBe('2 Erwachsene');
  });

  it('lists adults, children and babies in this order', () => {
    expect(formatGuests(2, 2, 1)).toBe('2 Erwachsene, 2 Kinder, 1 Baby');
  });

  it('uses the singular for one child', () => {
    expect(formatGuests(2, 1, 0)).toBe('2 Erwachsene, 1 Kind');
  });
});

describe('formatStatus', () => {
  it('turns a booking status into its label', () => {
    expect(formatStatus('bestaetigt')).toBe('Bestätigt');
  });
});

describe('formatCallbackStatus', () => {
  it('turns a callback status into its label', () => {
    expect(formatCallbackStatus('nicht_erreicht')).toBe('Nicht erreicht');
  });
});

describe('formatWakeUpTime', () => {
  it('shows weekday, date and time in German winter time', () => {
    expect(formatWakeUpTime('2026-12-23T05:30:00Z')).toBe('Mi., 23.12.2026, 06:30 Uhr');
  });

  it('shows German summer time', () => {
    expect(formatWakeUpTime('2027-07-01T04:30:00Z')).toBe('Do., 01.07.2027, 06:30 Uhr');
  });
});

describe('formatWakeUpCaller', () => {
  it.each([
    [true, 0, 'Nina ruft an'],
    [true, 1, 'Nina ruft an, Versuch 1 von 2'],
    [false, 0, 'Das Team weckt'],
    [false, 2, 'Nina hat den Gast nicht erreicht, bitte vom Team wecken'],
  ])('with nina_calls %s and %i attempts', (nina_calls, attempts, text) => {
    expect(formatWakeUpCaller({ nina_calls, attempts })).toBe(text);
  });
});

describe('formatWakeUpCallStatus', () => {
  it('turns a wake-up call status into its label', () => {
    expect(formatWakeUpCallStatus('storniert')).toBe('Storniert');
  });
});

describe('formatDateRange', () => {
  it('writes the year once within a year', () => {
    expect(formatDateRange('2026-12-24', '2026-12-26')).toBe('24.12. bis 26.12.2026');
  });

  it('writes both years across a new year', () => {
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe('30.12.2026 bis 02.01.2027');
  });
});
