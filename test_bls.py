import unittest
from datetime import datetime, timezone

from bls import load_calendar

NOW = datetime(2026, 1, 1, tzinfo=timezone.utc)


def event(start, title='Consumer Price Index', extra=''):
    return f'BEGIN:VEVENT\r\nDTSTART{start}\r\nSUMMARY:{title}\r\n{extra}\r\nEND:VEVENT\r\n'


class ReleaseTests(unittest.TestCase):
    def test_timezones_and_folding(self):
        events = (event(';TZID=America/New_York:20260701T083000', 'The Employment Situation')
                  + event(';TZID="US-Eastern":20260103T083000')
                  + event(':20260102T150000Z', 'Job Openings and Labor Turnover\r\n  Survey'))
        result = load_calendar(lambda _: events, NOW)
        self.assertEqual([r['start'] for r in result], [
            '2026-01-02T15:00:00+00:00', '2026-01-03T13:30:00+00:00',
            '2026-07-01T12:30:00+00:00'])
        self.assertIn('JOLTS', result[0]['title'])

    def test_exclusions(self):
        events = (event(':20260101T000000Z') + event(':20251201T150000Z')
                  + event(':20260112T083000', extra='STATUS:CANCELLED')
                  + event(':20260102T150000Z', 'Regional employment')
                  + event(';VALUE=DATE:20260112') + event(';TZID=Invalid:20260201T090000'))
        self.assertEqual(load_calendar(lambda _: events, NOW), [])

    def test_limit_deduplication_and_offline(self):
        events = ''.join(event(f':2026020{n}T083000', 'Producer Price Index')
                         for n in (1, 1, 2, 3, 4, 5, 6))
        result = load_calendar(lambda _: events, NOW)
        self.assertEqual(len(result), 5)
        self.assertIn('2026-02-05', result[-1]['start'])
        self.assertEqual(load_calendar(lambda _: 'No calendar', NOW), [])
        self.assertEqual(load_calendar(lambda _: self.fail('offline'), NOW), [])
