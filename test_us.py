import json
import unittest
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from us import INSTRUMENTS, load_us
import v3

NY = ZoneInfo('America/New_York')
BJ = ZoneInfo('Asia/Shanghai')
NOW = datetime(2026, 3, 3, 10, tzinfo=BJ)  # 2026-03-02 21:00 EST


def mock_yahoo(url):
    stamps = [
        int(datetime(2025, 12, 31, 16, tzinfo=NY).timestamp()),
        int(datetime(2026, 2, 27, 16, tzinfo=NY).timestamp()),
        int(datetime(2026, 3, 2, 16, tzinfo=NY).timestamp()),
    ]
    return json.dumps({
        'chart': {
            'result': [{
                'timestamp': stamps,
                'indicators': {'quote': [{'close': [5000.0, 5200.0, 5460.0]}]},
            }]
        }
    })


class UsTests(unittest.TestCase):
    def test_all_instruments_loaded(self):
        rows = load_us(mock_yahoo, NOW, {})
        self.assertEqual(set(rows), {item[0] for item in INSTRUMENTS})
        self.assertEqual(len(rows), 10)
        self.assertEqual(rows['SP500']['value'], 5460.0)
        self.assertEqual(rows['SP500']['date'], '2026-03-02')
        self.assertEqual(rows['SP500']['changes'][0], 5.0)
        self.assertEqual(rows['SP500']['changes'][-1], 9.2)
        self.assertEqual(rows['SP500']['status'], 'ok')

    def test_query2_failover_and_fallback(self):
        previous = load_us(mock_yahoo, NOW, {})
        previous['VIX']['source'] = 'http://bad'

        def flaky(url):
            if '%5EGSPC' in url and 'query1' in url:
                raise OSError('temporary error')
            if '%5EGSPC' in url and 'query2' in url:
                return mock_yahoo(url)
            raise ValueError('down')

        rows = load_us(flaky, NOW + timedelta(minutes=30), previous)
        self.assertEqual(rows['SP500']['status'], 'ok')
        self.assertIn('query2.finance.yahoo.com', rows['SP500']['source'])
        self.assertEqual(rows['NASDAQ']['status'], 'fallback')
        self.assertIsNone(rows['VIX'])

    def test_v3_us_quote(self):
        rows = load_us(mock_yahoo, NOW, {})
        q = v3.us_quote('SPY', rows['SPY'])
        self.assertEqual(q['assetType'], 'us')
        self.assertEqual(q['symbol'], 'SPY')
        self.assertEqual(q['unit'], 'USD')
        self.assertEqual(q['returns']['1D'], 5.0)
