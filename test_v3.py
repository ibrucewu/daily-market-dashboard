import unittest
from datetime import date, timedelta
from v3 import oil_signal, RULES


class OilTests(unittest.TestCase):
    def setUp(self):
        self.rows = {key: dict(status='ok', history=[
            [(date(2025,1,1)+timedelta(days=i)).isoformat(), 100 if i<95 else 80]
            for i in range(100)]) for key in RULES['oil']['series']}

    def test_inclusive_threshold(self):
        status, days = oil_signal(self.rows)
        self.assertEqual(status,'triggered')
        self.assertEqual(len(days),5)

    def test_four_days(self):
        self.rows['DCOILWTICO']['history'][-5][1]=81
        self.assertEqual(oil_signal(self.rows)[0],'monitoring')

    def test_unaligned(self):
        self.rows['DCOILWTICO']['history'].pop()
        self.assertEqual(oil_signal(self.rows)[0],'unverified')

    def test_stale(self):
        self.rows['DCOILWTICO']['status']='fallback'
        self.assertEqual(oil_signal(self.rows)[0],'unverified')
