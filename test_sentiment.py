import json
import unittest
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sentiment import compute_ashare_sentiment, load_sentiment

BJ = ZoneInfo('Asia/Shanghai')
NOW = datetime(2026, 12, 18, 14, 30, tzinfo=BJ)


def mock_cnn_graph(_url):
    return json.dumps({
        'fear_and_greed': {
            'score': 31.97,
            'rating': 'fear',
            'timestamp': '2026-12-18T01:00:00+00:00',
            'previous_close': 32.03,
            'previous_1_week': 27.8,
            'previous_1_month': 29.89,
            'previous_1_year': 42.37,
        },
        'market_momentum_sp500': {'score': 10.0, 'rating': 'extreme fear'},
        'stock_price_strength': {'score': 36.4, 'rating': 'fear'},
        'stock_price_breadth': {'score': 38.6, 'rating': 'fear'},
        'put_call_options': {'score': 16.8, 'rating': 'extreme fear'},
        'market_volatility_vix': {'score': 50.0, 'rating': 'neutral'},
        'safe_haven_demand': {'score': 56.4, 'rating': 'greed'},
        'junk_bond_demand': {'score': 15.4, 'rating': 'extreme fear'},
    })


def synthetic_asia_rows(trend='up'):
    start = date(2025, 11, 1)
    csi_hist = []
    sh_hist = []
    cyb_hist = []
    days = []
    d = start
    while d <= date(2026, 12, 18):
        if d.weekday() < 5:
            days.append(d)
        d += timedelta(days=1)
    for i, day in enumerate(days):
        if trend == 'up':
            # Sideways base then strong bullish breakout with growth outperforming
            phase = max(0, i - 180)
            c = 3200 + (i % 6) * 8.0 + phase * 6.5 + (phase ** 1.15)
            s = 3000 + (i % 5) * 6.0 + phase * 5.0 + (phase ** 1.1)
            g = 1800 + (i % 7) * 7.0 + phase * 8.5 + (phase ** 1.25)
        else:
            phase = max(0, i - 180)
            c = 4500 - (i % 6) * 8.0 - phase * 6.5 - (phase ** 1.15)
            s = 3800 - (i % 5) * 6.0 - phase * 5.0 - (phase ** 1.1)
            g = 2800 - (i % 7) * 7.0 - phase * 8.5 - (phase ** 1.25)
        csi_hist.append([day.isoformat(), round(c, 2)])
        sh_hist.append([day.isoformat(), round(s, 2)])
        cyb_hist.append([day.isoformat(), round(g, 2)])
    return dict(
        CSI300=dict(history=csi_hist, status='ok', quoteTime='2026-12-18 14:25'),
        SHANGHAI=dict(history=sh_hist, status='ok'),
        CHINEXT=dict(history=cyb_hist, status='ok'),
    )


class SentimentTests(unittest.TestCase):
    def test_us_cnn_and_cn_bullish_composite(self):
        res = load_sentiment(synthetic_asia_rows('up'), NOW, cnn_fetch=mock_cnn_graph)
        us = res['us']
        cn = res['cn']
        self.assertEqual(us['score'], 32.0)
        self.assertEqual(us['ratingLabel'], '恐惧')
        self.assertEqual(us['previous1Week'], 27.8)
        self.assertEqual(len(us['components']), 7)
        self.assertEqual(us['status'], 'ok')

        self.assertIsNotNone(cn)
        self.assertGreater(cn['score'], 60.0)
        self.assertEqual(len(cn['components']), 5)
        self.assertEqual(cn['quoteTime'], '2026-12-18 14:25')
        self.assertIsNotNone(cn['previousClose'])
        self.assertIsNotNone(cn['previous1Month'])
        self.assertEqual(cn['status'], 'ok')

    def test_cn_bearish_scores_fear(self):
        cn = compute_ashare_sentiment(synthetic_asia_rows('down'), NOW)
        self.assertIsNotNone(cn)
        self.assertLess(cn['score'], 40.0)
        self.assertIn(cn['rating'], ('extreme_fear', 'fear'))

    def test_cnn_failure_falls_back_to_previous(self):
        prev = load_sentiment(synthetic_asia_rows('up'), NOW, cnn_fetch=mock_cnn_graph)

        def fail(_url):
            raise OSError('blocked')

        res = load_sentiment({}, NOW + timedelta(hours=2), previous=prev, cnn_fetch=fail)
        self.assertEqual(res['us']['status'], 'fallback')
        self.assertEqual(res['us']['score'], 32.0)
        self.assertEqual(res['cn']['status'], 'fallback')
        self.assertEqual(res['cn']['score'], prev['cn']['score'])


class CryptoIndexTests(unittest.TestCase):
    def test_exact_days_and_validation(self):
        from sentiment import load_crypto_sentiment
        def feed(days, value='35'):
            return lambda _: json.dumps({'data': [
                dict(timestamp=int((NOW-timedelta(days=d)).timestamp()),
                     value=value, value_classification='Fear') for d in days]})
        result = load_crypto_sentiment(feed([0, 2, 7, 30, 365]), NOW)
        self.assertIsNone(result['previousClose'])
        self.assertEqual(result['previous1Week'], 35)
        self.assertEqual(result['previous1Month'], 35)
        self.assertEqual(result['previous1Year'], 35)
        for invalid in (feed([3]), feed([-1]), feed([0], '101'), feed([])):
            self.assertIsNone(load_crypto_sentiment(invalid, NOW))
