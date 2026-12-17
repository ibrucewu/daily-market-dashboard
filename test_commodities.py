import json
import unittest
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from commodities import INSTRUMENTS, load_commodities
import v3

NY = ZoneInfo('America/New_York')
BJ = ZoneInfo('Asia/Shanghai')
NOW = datetime(2026, 3, 3, 10, tzinfo=BJ)


def mock_download(url):
    if 'eastmoney.com' in url:
        return json.dumps({
            'data': {
                'klines': [
                    '2025-12-31,2600.00,2620.00',
                    '2026-02-27,2800.00,2900.00',
                    '2026-03-02,2905.00,3045.00',
                ]
            }
        })
    if 'yahoo.com' in url:
        stamps = [
            int(datetime(2025, 12, 31, 16, tzinfo=NY).timestamp()),
            int(datetime(2026, 2, 27, 16, tzinfo=NY).timestamp()),
            int(datetime(2026, 3, 2, 16, tzinfo=NY).timestamp()),
        ]
        return json.dumps({
            'chart': {
                'result': [{
                    'timestamp': stamps,
                    'indicators': {'quote': [{'close': [30.0, 32.0, 33.6]}]},
                }]
            }
        })
    raise ValueError('Unexpected URL: ' + url)


class CommoditiesTests(unittest.TestCase):
    def test_spot_and_futures_loaded(self):
        rows = load_commodities(mock_download, NOW, {})
        self.assertEqual(set(rows), {item[0] for item in INSTRUMENTS})
        self.assertEqual(len(rows), 6)
        self.assertEqual(rows['XAUUSD']['value'], 3045.0)
        self.assertEqual(rows['XAUUSD']['changes'][0], 5.0)
        self.assertEqual(rows['GOLD_FUT']['value'], 33.6)
        self.assertEqual(rows['GOLD_FUT']['changes'][0], 5.0)
        self.assertEqual(rows['WTI_FUT']['status'], 'ok')

    def test_partial_failure_fallback(self):
        previous = load_commodities(mock_download, NOW, {})

        def only_eastmoney(url):
            if 'eastmoney.com' in url:
                return mock_download(url)
            raise OSError('yahoo down')

        rows = load_commodities(only_eastmoney, NOW + timedelta(minutes=30), previous)
        self.assertEqual(rows['XAUUSD']['status'], 'ok')
        self.assertEqual(rows['GOLD_FUT']['status'], 'fallback')
        self.assertEqual(rows['GOLD_FUT']['value'], 33.6)

    def test_v3_commodity_quote(self):
        rows = load_commodities(mock_download, NOW, {})
        q = v3.commodity_quote('XAUUSD', rows['XAUUSD'])
        self.assertEqual(q['assetType'], 'commodities')
        self.assertEqual(q['unit'], '美元/盎司')
        self.assertEqual(q['symbol'], 'XAU/USD')
        self.assertEqual(q['returns']['1D'], 5.0)
