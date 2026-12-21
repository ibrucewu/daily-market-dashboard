import json
import unittest
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from crypto import INSTRUMENTS, load_crypto
import v3

BJ = ZoneInfo('Asia/Shanghai')
NOW = datetime(2026, 3, 2, 18, tzinfo=BJ)


def ts_ms(y, m, d):
    return int(datetime(y, m, d, tzinfo=timezone.utc).timestamp() * 1000)


def ts_sec(y, m, d):
    return str(int(datetime(y, m, d, tzinfo=timezone.utc).timestamp()))


def mock_download(url):
    if 'binance.vision' in url:
        return json.dumps([
            [ts_ms(2025, 12, 31), '100', '102', '99', '100', '1000'],
            [ts_ms(2026, 3, 1), '110', '115', '108', '110', '1000'],
            [ts_ms(2026, 3, 2), '110', '122', '109', '121', '1000'],
        ])
    if 'gateio.ws' in url:
        return json.dumps([
            [ts_sec(2025, 12, 31), '1000', '100', '102', '99', '98'],
            [ts_sec(2026, 3, 1), '1000', '200', '205', '195', '198'],
            [ts_sec(2026, 3, 2), '1000', '220', '225', '210', '200'],
        ])
    if 'coingecko.com' in url:
        return json.dumps({
            'data': {
                'total_market_cap': {'usd': 2500000000000.0},
                'total_volume': {'usd': 98000000000.0},
                'market_cap_percentage': {'btc': 54.32, 'eth': 12.18},
                'market_cap_change_percentage_24h_usd': -1.45,
                'updated_at': int(NOW.timestamp()) - 120,
            }
        })
    raise ValueError('Unexpected URL: ' + url)


class CryptoTests(unittest.TestCase):
    def test_binance_and_coingecko_global(self):
        result = load_crypto(mock_download, NOW, {})
        rows = result['rows']
        self.assertEqual(set(rows), {item[0] for item in INSTRUMENTS})
        self.assertEqual(rows['BTC']['value'], 121.0)
        self.assertEqual((rows['BTC']['high'],rows['BTC']['low']),(122,109))
        self.assertEqual(rows['BTC']['changes'][0], 10.0)
        self.assertEqual(rows['BTC']['changes'][-1], 21.0)
        self.assertEqual(rows['BTC']['sourceName'], 'Binance Public')
        g = result['global']
        self.assertEqual(g['status'], 'ok')
        self.assertEqual(g['btcDominance'], 54.32)
        self.assertEqual(g['ethDominance'], 12.18)
        self.assertEqual(g['marketCapChange24h'], -1.45)

    def test_gate_failover_and_global_fallback(self):
        previous = load_crypto(mock_download, NOW, {})

        def binance_and_cg_down(url):
            if 'gateio.ws' in url:
                return mock_download(url)
            raise OSError('down')

        result = load_crypto(binance_and_cg_down, NOW + timedelta(minutes=20), previous)
        self.assertEqual(result['rows']['ETH']['status'], 'ok')
        self.assertEqual(result['rows']['ETH']['value'], 220.0)
        self.assertEqual(result['rows']['ETH']['sourceName'], 'Gate.io')
        self.assertEqual(result['global']['status'], 'fallback')
        self.assertEqual(result['global']['btcDominance'], 54.32)

    def test_v3_crypto_quote(self):
        result = load_crypto(mock_download, NOW, {})
        q = v3.crypto_quote('DOGE', result['rows']['DOGE'])
        self.assertEqual(q['assetType'], 'crypto')
        self.assertEqual(q['currency'], 'USDT')
        self.assertEqual(q['returns']['1D'], 10.0)

