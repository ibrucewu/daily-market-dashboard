import unittest
from build import BJ, IDS, datetime, snapshot

NOW = datetime(2026, 3, 2, 18, tzinfo=BJ)


def fixture(url):
    return f"observation_date,{url.split('=')[-1]}\n2025-12-31,4\n2026-02-27,5\n2026-03-02,5.1\n"


def partial(url):
    return fixture(url) if url.endswith(IDS[0]) else 'error'


class Tests(unittest.TestCase):
    def test_normal(self):
        rows = snapshot({}, fixture, NOW)['rows']
        self.assertEqual(rows[IDS[0]]['changes'], [2,2,27.5,27.5,27.5,None,None,None,27.5])
        self.assertEqual(rows[IDS[1]]['changes'][0], 10)

    def test_missing(self):
        self.assertIsNone(snapshot({}, partial, NOW)['rows'][IDS[1]])

    def test_fallback(self):
        previous = snapshot({}, fixture, NOW)['rows']
        previous[IDS[2]]['source'] = 'invalid'
        rows = snapshot(previous, partial, NOW)['rows']
        self.assertEqual(rows[IDS[1]], dict(previous[IDS[1]], status='fallback'))
        self.assertIsNone(rows[IDS[2]])

    def test_all_invalid(self):
        previous = snapshot({}, fixture, NOW)['rows']
        with self.assertRaises(RuntimeError):
            snapshot(previous, lambda url: fixture(url).replace('5.1','nan'), NOW)

    def test_expanded_series(self):
        rows = snapshot({}, fixture, NOW)['rows']
        self.assertEqual(len(rows),19)
        for key in ('DGS2','DGS30','DFEDTARU','DFEDTARL'):
            self.assertEqual(rows[key]['changes'][0],10)
        for key in ('DEXUSEU','DEXUSUK','DEXSZUS','DCOILBRENTEU'):
            self.assertEqual(rows[key]['changes'][0],2)
        yen = snapshot({},lambda url:fixture(url).replace('5.1','151'),NOW)['rows']
        self.assertEqual(yen['DEXJPUS']['value'],151)

class HistoryTests(unittest.TestCase):
    def test_recover_legacy_snapshot(self):
        from build import cached_history
        row = {'date':'2026-12-17','value':4.81}
        recovered = cached_history('DGS2',row)
        self.assertEqual(recovered[-1], ['2026-12-17',4.81])
        self.assertGreater(len(recovered),250)
        self.assertEqual(recovered,cached_history('DGS2',dict(row,history=recovered)))

    def test_reject_invalid_history(self):
        from build import cached_history
        row = dict(date='2026-12-17',value=4.81,history=[
            ['2026-12-15',4.7], ['2026-12-19',4.8], ['bad',2], ['2026-12-16',999]])
        self.assertEqual(cached_history('DGS2',row),[['2026-12-15',4.7],['2026-12-17',4.81]])


class OgImageTest(unittest.TestCase):
    def test_embedded_og_image_is_jpeg(self):
        from og_image import og_image_bytes
        data = og_image_bytes()
        self.assertTrue(data.startswith(b'\xff\xd8'))
        self.assertTrue(data.endswith(b'\xff\xd9'))
        self.assertGreater(len(data), 50000)
