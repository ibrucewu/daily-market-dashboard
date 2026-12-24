import unittest
from datetime import datetime
from zoneinfo import ZoneInfo
from bsc_brief import edition_at

BJ = ZoneInfo("Asia/Shanghai")

def at(s):
    return datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=BJ)

class EditionBoundaryTest(unittest.TestCase):
    def check(self, when, expect_date, expect_name):
        start, slug, name = edition_at(at(when))
        self.assertEqual(start.strftime("%Y-%m-%d"), expect_date, when)
        self.assertEqual(name, expect_name, when)

    def test_boundaries(self):
        self.check("2026-12-25 00:30", "2026-12-24", "晚报")
        self.check("2026-12-25 01:29", "2026-12-24", "晚报")
        self.check("2026-12-25 01:30", "2026-12-25", "夜报")
        self.check("2026-12-25 07:29", "2026-12-25", "夜报")
        self.check("2026-12-25 07:30", "2026-12-25", "早报")
        self.check("2026-12-25 13:30", "2026-12-25", "午报")
        self.check("2026-12-25 19:29", "2026-12-25", "午报")
        self.check("2026-12-25 19:30", "2026-12-25", "晚报")
        self.check("2026-12-25 23:59", "2026-12-25", "晚报")
        self.check("2027-01-01 00:10", "2026-12-31", "晚报")

if __name__ == "__main__":
    unittest.main()
