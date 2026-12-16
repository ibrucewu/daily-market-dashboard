import json
import unittest
from datetime import datetime, timedelta
from urllib.parse import parse_qs, urlsplit
from gate import load_crypto


# Sunday UTC, Monday in Beijing.
NOW = datetime.fromisoformat('2026-03-02T07:30:00+08:00')


def quotes(url):
    pair = parse_qs(urlsplit(url).query)['currency_pair'][0]
    if 'tickers?' in url:
        return json.dumps([dict(currency_pair=pair, last='120', change_percentage='-1.25')])
    return json.dumps([[str(int(datetime.fromisoformat(stamp).timestamp())), '0', '118', '121', '90', price]
                       for stamp, price in [('2026-03-01T00:00:00Z', '100'),
                                            ('2026-02-23T00:00:00Z', '96')]])


class TestGate(unittest.TestCase):
    def test_three_periods(self):
        data = load_crypto(quotes, NOW, {})
        self.assertEqual(set(data), {'BTC', 'ETH', 'SOL'})
        self.assertEqual(data['BTC'], dict(value=120, day=20, week=25, rolling=-1.25,
                                           status='ok', fetched=NOW.isoformat()))

    def test_partial(self):
        def download(url):
            if 'candlesticks' in url:
                raise TimeoutError
            return quotes(url).replace('BTC_USDT', 'ETH_USDT').replace('-1.25', 'NaN')
        data = load_crypto(download, NOW, {})
        self.assertNotIn('BTC', data)
        self.assertEqual(data['SOL']['value'], 120)
        for key in ('day', 'week', 'rolling'):
            self.assertIsNone(data['SOL'][key])

    def test_fallback(self):
        data = load_crypto(quotes, NOW, {})
        data['BTC']['value'] = -1
        data['SOL']['fetched'] = (NOW + timedelta(hours=3)).isoformat()
        result = load_crypto(lambda url: '[]', NOW + timedelta(hours=1), data)
        self.assertEqual(set(result), {'ETH'})
        self.assertEqual(result['ETH']['status'], 'fallback')
        self.assertIsNone(result['ETH']['day'])
        self.assertIsNone(result['ETH']['week'])
        self.assertFalse(load_crypto(lambda url: '[]', NOW + timedelta(hours=3), result))
