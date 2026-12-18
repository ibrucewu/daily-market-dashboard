import json
import unittest
from datetime import datetime, timedelta, timezone

from polymarket import load_predictions

NOW = datetime(2026, 1, 1, tzinfo=timezone.utc)


def market(**changes):
    return dict({
        'question': 'Will the Fed cut rates at the next meeting?',
        'outcomes': '["Yes", "No"]', 'outcomePrices': '["0.7", "0.3"]',
        'oneDayPriceChange': -.03, 'volume24hr': 100, 'active': True,
        'closed': False, 'endDate': (NOW + timedelta(days=1)).isoformat()
    }, **changes)


def event(*markets, slug='fed-rates'):
    return dict(slug=slug, markets=markets)


def offline(_):
    raise TimeoutError


class PredictionTests(unittest.TestCase):
    def test_yes_and_change(self):
        rows = load_predictions(lambda _: json.dumps([event(market())]), NOW, [])
        self.assertEqual((rows[0]['probability'], rows[0]['change']), (.7, -.03))
        self.assertEqual(rows[0]['status'], 'ok')

    def test_search_and_reversed_outcomes(self):
        payload = dict(events=[event(market(outcomes=['No', 'Yes']))])
        rows = load_predictions(lambda _: json.dumps(payload), NOW, [])
        self.assertEqual((rows[0]['probability'], rows[0]['change']), (.3, None))

    def test_invalid_closed_expired_and_inactive(self):
        bad = event(market(closed=True), market(active=False), market(acceptingOrders=False),
                    market(endDate=NOW.isoformat()), market(outcomePrices=['NaN', '0']),
                    market(outcomePrices=[.6, .7]), market(outcomes=['Up', 'Down']),
                    market(question='Will it rain tomorrow?'), market(oneDayPriceChange=9))
        self.assertEqual(load_predictions(lambda _: json.dumps([bad]), NOW, []), [])

    def test_one_per_event_and_distinct_topics_first(self):
        events = [event(market(), market(volume24hr=500, outcomePrices=[.8, .2])),
                  event(market(), slug='fed2'),
                  event(market(question='Will US inflation rise?', volume24hr=50), slug='cpi')]
        rows = load_predictions(lambda _: json.dumps(events), NOW, [])
        self.assertEqual([r['slug'] for r in rows], ['fed-rates', 'cpi', 'fed2'])
        self.assertEqual(rows[0]['probability'], .8)

    def test_expanded_macro_coverage(self):
        fed = [event(market(volume24hr=10+i), slug=f'fed-{i}') for i in range(6)]
        macro = [event(market(question='Will US inflation rise?'), slug=f'cpi-{i}') for i in range(20)]
        rows = load_predictions(lambda url: json.dumps(macro if 'inflation' in url else fed), NOW, [])
        self.assertEqual(len(set(row['slug'] for row in rows)), 16)
        self.assertEqual(sum(row['slug'].startswith('fed-') for row in rows), 6)

    def test_fallback_bounded_and_no_resurrection_after_close(self):
        rows = load_predictions(lambda _: json.dumps([event(market())]), NOW, [])
        old = rows + [dict(rows[0], slug='../x'), dict(rows[0], end=NOW.isoformat())]
        self.assertEqual(load_predictions(offline, NOW, old), [dict(rows[0], status='fallback')])
        self.assertEqual(load_predictions(offline, NOW + timedelta(hours=7), old), [])
        self.assertEqual(load_predictions(lambda _: '[]', NOW, old), [])
