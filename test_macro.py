import json
import unittest
from datetime import datetime, timedelta
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo

from macro import ALL_IDS, CN_ORDER, US_ORDER, load_macro

BJ = ZoneInfo('Asia/Shanghai')
NOW = datetime(2026, 12, 17, 12, tzinfo=BJ)


def fred_yoy_csv(sid, base_2025_10, base_2025_11, val_2026_10, val_2026_11):
    return '\n'.join([
        f'observation_date,{sid}',
        f'2025-10-01,{base_2025_10}',
        f'2025-11-01,{base_2025_11}',
        f'2026-10-01,{val_2026_10}',
        f'2026-11-01,{val_2026_11}',
    ])


def mock_download(url):
    parts = urlsplit(url)
    qs = parse_qs(parts.query)
    if 'fred.stlouisfed.org' in parts.netloc:
        sid = qs['id'][0]
        if sid in ('CPIAUCSL', 'CPILFESL', 'PCEPI', 'PCEPILFE'):
            return fred_yoy_csv(sid, 100.0, 100.0, 102.5, 103.0)
        if sid == 'A191RL1Q225SBEA':
            return 'observation_date,A191RL1Q225SBEA\n2026-04-01,2.2\n2026-07-01,4.3\n'
        if sid == 'PAYEMS':
            return 'observation_date,PAYEMS\n2026-09-01,159000\n2026-10-01,159200\n2026-11-01,159350\n'
        if sid == 'UNRATE':
            return 'observation_date,UNRATE\n2026-10-01,4.1\n2026-11-01,4.0\n'
    if 'datacenter-web.eastmoney.com' in parts.netloc:
        rep = qs['reportName'][0]
        if rep == 'RPT_ECONOMY_CPI':
            return json.dumps({'result': {'data': [
                {'REPORT_DATE': '2026-11-01 00:00:00', 'NATIONAL_SAME': 0.6, 'NATIONAL_SEQUENTIAL': -0.2},
                {'REPORT_DATE': '2026-10-01 00:00:00', 'NATIONAL_SAME': 0.4, 'NATIONAL_SEQUENTIAL': 0.1},
            ]}})
        if rep == 'RPT_ECONOMY_PPI':
            return json.dumps({'result': {'data': [
                {'REPORT_DATE': '2026-11-01 00:00:00', 'BASE_SAME': 5.3, 'BASE_ACCUMULATE': 102.9},
                {'REPORT_DATE': '2026-10-01 00:00:00', 'BASE_SAME': 4.8, 'BASE_ACCUMULATE': 102.6},
            ]}})
        if rep == 'RPT_ECONOMY_GDP':
            return json.dumps({'result': {'data': [
                {'REPORT_DATE': '2026-09-01 00:00:00', 'TIME': '2026年第1-3季度', 'SUM_SAME': 4.6, 'DOMESTICL_PRODUCT_BASE': 1071071.2},
                {'REPORT_DATE': '2026-06-01 00:00:00', 'TIME': '2026年第1-2季度', 'SUM_SAME': 4.8, 'DOMESTICL_PRODUCT_BASE': 680000.0},
            ]}})
        if rep == 'RPT_ECONOMY_PMI':
            return json.dumps({'result': {'data': [
                {'REPORT_DATE': '2026-11-01 00:00:00', 'MAKE_INDEX': 49.4, 'NMAKE_INDEX': 49.7},
                {'REPORT_DATE': '2026-10-01 00:00:00', 'MAKE_INDEX': 49.0, 'NMAKE_INDEX': 49.5},
            ]}})
        if rep == 'RPT_ECONOMY_CURRENCY_SUPPLY':
            return json.dumps({'result': {'data': [
                {'REPORT_DATE': '2026-11-01 00:00:00', 'CURRENCY_SAME': 4.2, 'CURRENCY': 1176742.12, 'BASIC_CURRENCY_SAME': 7.1, 'BASIC_CURRENCY': 3610439.85},
                {'REPORT_DATE': '2026-10-01 00:00:00', 'CURRENCY_SAME': 3.8, 'CURRENCY': 1170000.0, 'BASIC_CURRENCY_SAME': 6.9, 'BASIC_CURRENCY': 3590000.0},
            ]}})
        if rep == 'RPT_ECONOMY_RMB_LOAN':
            return json.dumps({'result': {'data': [
                {'REPORT_DATE': '2026-11-01 00:00:00', 'RMB_LOAN': 713, 'RMB_LOAN_SAME': -82.59, 'RMB_LOAN_ACCUMULATE': 109862},
                {'REPORT_DATE': '2026-10-01 00:00:00', 'RMB_LOAN': 500, 'RMB_LOAN_SAME': -10.0, 'RMB_LOAN_ACCUMULATE': 109149},
            ]}})
    raise ValueError('Unexpected url: ' + url)


class MacroTests(unittest.TestCase):
    def test_all_cn_and_us_indicators(self):
        rows = load_macro(mock_download, NOW, {})
        self.assertEqual(set(rows), set(ALL_IDS))
        self.assertEqual(len(CN_ORDER), 8)
        self.assertEqual(len(US_ORDER), 7)
        self.assertEqual(rows['US_CPI']['value'], 3.0)
        self.assertEqual(rows['US_CPI']['change'], 0.5)
        self.assertEqual(rows['US_CPI']['period'], '2026-11')
        self.assertEqual(rows['US_GDP']['value'], 4.3)
        self.assertEqual(rows['US_GDP']['period'], '2026 Q3')
        self.assertEqual(rows['US_NFP']['value'], 150.0)
        self.assertEqual(rows['US_NFP']['change'], -50.0)
        self.assertEqual(rows['US_UNRATE']['value'], 4.0)
        self.assertEqual(rows['US_UNRATE']['change'], -0.1)
        self.assertEqual(rows['CN_CPI']['value'], 0.6)
        self.assertEqual(rows['CN_CPI']['change'], 0.2)
        self.assertEqual(rows['CN_M2']['value'], 7.1)
        self.assertEqual(rows['CN_PMI']['value'], 49.4)
        self.assertEqual(rows['CN_PMI']['change'], 0.4)
        self.assertEqual(rows['CN_RMB_LOAN']['value'], 713.0)

    def test_partial_failure_fallback(self):
        previous = load_macro(mock_download, NOW, {})

        def only_cn(url):
            if 'eastmoney.com' in url:
                return mock_download(url)
            raise OSError('fred down')

        rows = load_macro(only_cn, NOW + timedelta(minutes=30), previous)
        self.assertEqual(rows['CN_CPI']['status'], 'ok')
        self.assertEqual(rows['US_CPI']['status'], 'fallback')
        self.assertEqual(rows['US_CPI']['value'], 3.0)
