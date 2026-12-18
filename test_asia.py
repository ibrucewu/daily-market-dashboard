import json
import unittest
from datetime import datetime, timedelta
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo

from asia import INSTRUMENTS, load_asia
import v3

BJ = ZoneInfo('Asia/Shanghai')
NOW = datetime(2026, 3, 2, 18, tzinfo=BJ)


def mock_download(url):
    parts = urlsplit(url)
    qs = parse_qs(parts.query)
    if 'ifzq.gtimg.cn' in parts.netloc:
        code = qs['param'][0].split(',')[0]
        return json.dumps({
            'code': 0,
            'data': {
                code: {
                    'day': [
                        ['2025-12-31', '98', '100', '101', '97', '1000'],
                        ['2026-02-27', '104', '105', '106', '103', '1000'],
                        ['2026-03-02', '106', '110.25', '111', '105', '1000'],
                    ]
                }
            }
        })
    if 'csindex.com.cn' in parts.netloc:
        return json.dumps({
            'data': [
                {'tradeDate': '20251231', 'close': 200.0},
                {'tradeDate': '20260227', 'close': 250.0},
                {'tradeDate': '20260302', 'close': 275.0},
            ]
        })
    if 'yahoo.com' in parts.netloc:
        # 2025-12-31, 2026-02-27, 2026-03-02 in Asia/Tokyo (09:00 JST)
        jst = ZoneInfo('Asia/Tokyo')
        stamps = [
            int(datetime(2025, 12, 31, 9, tzinfo=jst).timestamp()),
            int(datetime(2026, 2, 27, 9, tzinfo=jst).timestamp()),
            int(datetime(2026, 3, 2, 9, tzinfo=jst).timestamp()),
        ]
        return json.dumps({
            'chart': {
                'result': [{
                    'timestamp': stamps,
                    'indicators': {'quote': [{'close': [100.0, 200.0, 210.0]}]},
                }]
            }
        })
    raise ValueError('Unexpected url: ' + url)


class AsiaTests(unittest.TestCase):
    def test_all_three_providers(self):
        rows = load_asia(mock_download, NOW, {})
        self.assertEqual(set(rows), {item[0] for item in INSTRUMENTS})
        self.assertEqual(len(rows), 12)
        self.assertEqual(rows['SHANGHAI']['value'], 110.25)
        self.assertEqual(rows['SHANGHAI']['date'], '2026-03-02')
        self.assertEqual(rows['SHANGHAI']['changes'][0], 5.0)
        self.assertEqual(rows['SHANGHAI']['changes'][-1], 10.25)
        self.assertEqual(rows['CN_SEMI']['value'], 275.0)
        self.assertEqual(rows['CN_SEMI']['changes'][0], 10.0)
        self.assertEqual(rows['NIKKEI']['value'], 210.0)
        self.assertEqual(rows['NIKKEI']['date'], '2026-03-02')
        self.assertEqual(rows['NIKKEI']['changes'][0], 5.0)
        self.assertEqual(rows['NIKKEI']['changes'][-1], 110.0)

    def test_partial_failure_and_fallback(self):
        previous = load_asia(mock_download, NOW, {})
        previous['HSI']['source'] = 'http://invalid'

        def only_yahoo(url):
            if 'yahoo.com' in url:
                return mock_download(url)
            raise ValueError('down')

        rows = load_asia(only_yahoo, NOW + timedelta(minutes=30), previous)
        self.assertEqual(rows['NIKKEI']['status'], 'ok')
        self.assertEqual(rows['SHANGHAI']['status'], 'fallback')
        self.assertEqual(rows['SHANGHAI']['value'], 110.25)
        self.assertIsNone(rows['HSI'])

    def test_stale_and_regression_rejected(self):
        previous = load_asia(mock_download, NOW, {})

        def regressed(url):
            raw = mock_download(url)
            if 'csindex.com.cn' in url:
                return json.dumps({'data': [{'tradeDate': '20260227', 'close': 250.0}]})
            if 'ifzq.gtimg.cn' in url:
                code = parse_qs(urlsplit(url).query)['param'][0].split(',')[0]
                return json.dumps({'data': {code: {'day': [['2026-01-01', '10', '10', '10', '10', '1']]}}})
            return raw

        rows = load_asia(regressed, NOW, previous)
        # CSIndex date regressed from 2026-03-02 to 2026-02-27 -> falls back
        self.assertEqual(rows['CN_SEMI']['status'], 'fallback')
        self.assertEqual(rows['CN_SEMI']['date'], '2026-03-02')
        # Tencent data older than 21 days -> falls back
        self.assertEqual(rows['SHANGHAI']['status'], 'fallback')

    def test_v3_asia_quote(self):
        rows = load_asia(mock_download, NOW, {})
        q = v3.asia_quote('TOPIX', rows['TOPIX'])
        self.assertEqual(q['assetType'], 'asia')
        self.assertEqual(q['unit'], 'JPY')
        self.assertEqual(q['symbol'], '1306.T')
        self.assertEqual(q['returns']['1D'], 5.0)

    def test_intraday_merge_and_eastmoney_cn_semi(self):
        def intraday_download(url):
            if 'ifzq.gtimg.cn' in url:
                code = parse_qs(urlsplit(url).query)['param'][0].split(',')[0]
                qt = [''] * 32
                qt[3] = '115.5'
                qt[30] = '20260302112500'
                return json.dumps({
                    'code': 0,
                    'data': {
                        code: {
                            'day': [
                                ['2025-12-31', '98', '100', '101', '97', '1000'],
                                ['2026-02-27', '104', '105', '106', '103', '1000'],
                            ],
                            'qt': {code: qt},
                        }
                    }
                })
            if 'eastmoney.com' in url:
                return json.dumps({
                    'data': {
                        'klines': [
                            '2025-12-31,195,200',
                            '2026-02-27,245,250',
                            '2026-03-02,255,280',
                        ]
                    }
                })
            if 'yahoo.com' in url:
                jst = ZoneInfo('Asia/Tokyo')
                stamps = [
                    int(datetime(2025, 12, 31, 9, tzinfo=jst).timestamp()),
                    int(datetime(2026, 2, 27, 9, tzinfo=jst).timestamp()),
                    int(datetime(2026, 3, 2, 9, tzinfo=jst).timestamp()),
                ]
                return json.dumps({
                    'chart': {
                        'result': [{
                            'meta': {
                                'regularMarketPrice': 220.0,
                                'regularMarketTime': int(datetime(2026, 3, 2, 11, 20, tzinfo=jst).timestamp()),
                            },
                            'timestamp': stamps,
                            'indicators': {'quote': [{'close': [100.0, 200.0, None]}]},
                        }]
                    }
                })
            raise ValueError('Unexpected url: ' + url)

        rows = load_asia(intraday_download, NOW, {})
        self.assertEqual(rows['SHANGHAI']['date'], '2026-03-02')
        self.assertEqual(rows['SHANGHAI']['value'], 115.5)
        self.assertEqual(rows['SHANGHAI']['quoteTime'], '2026-03-02 11:25')
        self.assertEqual(rows['SHANGHAI']['changes'][0], 10.0)
        self.assertEqual(rows['CN_SEMI']['date'], '2026-03-02')
        self.assertEqual(rows['CN_SEMI']['value'], 280.0)
        self.assertEqual(rows['NIKKEI']['date'], '2026-03-02')
        self.assertEqual(rows['NIKKEI']['value'], 220.0)
        self.assertEqual(rows['NIKKEI']['quoteTime'], '2026-03-02 11:20')
        self.assertEqual(rows['NIKKEI']['changes'][0], 10.0)
