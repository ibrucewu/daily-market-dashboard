import unittest
from datetime import date, datetime
from zoneinfo import ZoneInfo

from market_calendar import calendar_facts, market_status, summary
from daily_brief import make_facts, rule_analysis


class CalendarTest(unittest.TestCase):
    def test_christmas_2026(self):
        self.assertEqual(summary("2026-12-25"),
                         "美股 / 欧股 / 港股休市 · A股 / 日股正常交易 · BTC 全天交易")
        self.assertEqual(market_status("CN", "2026-12-25")["status"], "open")
        self.assertEqual(market_status("JP", "2026-12-25")["status"], "open")

    def test_early_close_and_eu_closed_christmas_eve(self):
        self.assertEqual(market_status("US", "2026-12-24")["status"], "early")
        self.assertEqual(market_status("HK", "2026-12-24")["earlyClose"]["time"], "12:00 HKT")
        self.assertEqual(market_status("EU", "2026-12-24")["status"], "closed")
        self.assertIn("提前收盘（13:00 ET）", summary("2026-12-24"))

    def test_weekend_and_all_closed_shortening(self):
        self.assertEqual(summary("2026-12-26"), "周末休市 · BTC 全天交易")
        facts = calendar_facts("2026-12-26")
        self.assertTrue(facts["allClosed"])
        self.assertEqual(facts["nextTradingDay"], "2026-12-28")
        self.assertTrue(calendar_facts("2027-01-01")["allClosed"])

    def test_china_holidays_and_makeup_weekend(self):
        self.assertEqual(market_status("CN", "2026-02-17")["holiday"], "春节")
        self.assertEqual(market_status("CN", "2026-10-01")["holiday"], "国庆节")
        # 调休上班的周六 A股仍不交易
        self.assertEqual(market_status("CN", "2026-02-14")["status"], "weekend")

    def test_outside_coverage_never_infers_holiday(self):
        self.assertEqual(market_status("US", "2027-12-25")["status"], "weekend")
        self.assertEqual(market_status("US", "2027-06-01")["status"], "unknown")
        self.assertIsNone(summary("2027-06-01"))
        self.assertIsNone(summary("2026-12-23"))  # ordinary day: silent

    def test_brief_facts_label_closed_rows_only_with_value(self):
        now = datetime(2026, 12, 25, 7, 30, tzinfo=ZoneInfo("Asia/Shanghai"))
        data = {"quotes": {
            "SP500": {"price": 7378.44, "changePercent": 0.82, "asOf": "2026-12-24", "dataStatus": "closed"},
            "NASDAQ": {"price": None, "changePercent": None, "asOf": None, "dataStatus": "missing"},
            "HSTECH": {"price": 3621.78, "changePercent": 0.1, "asOf": "2026-12-24T12:09:14+08:00", "dataStatus": "closed"},
            "DAX": {"price": 26305.62, "changePercent": 0.1, "asOf": "2026-12-23T18:00:00+01:00", "dataStatus": "closed"},
            "STOXX50": {"price": 6257.19, "changePercent": 0.1, "asOf": "2026-12-24T18:00:00+01:00", "dataStatus": "closed"},
            "SHANGHAI": {"price": 3900.0, "changePercent": 0.14, "asOf": "2026-12-25", "dataStatus": "intraday"},
        }}
        facts = make_facts(data, now, {})
        spx = next(r for r in facts["stocks"] if r["id"] == "SP500")
        self.assertEqual(spx["marketStatus"], "closed")
        self.assertEqual(spx["closeDate"], "2026-12-24")
        nasdaq = next(r for r in facts["stocks"] if r["id"] == "NASDAQ")
        self.assertNotIn("marketStatus", nasdaq)  # missing stays missing
        hstech = next(r for r in facts["stocks"] if r["id"] == "HSTECH")
        self.assertEqual(hstech["closeDate"], "2026-12-24")  # timestamp normalized, no NaN
        dax = next(r for r in facts["supplementalStocks"] if r["id"] == "DAX")
        stoxx = next(r for r in facts["supplementalStocks"] if r["id"] == "STOXX50")
        self.assertEqual((dax["marketStatus"], dax["closeDate"]), ("closed", "2026-12-23"))
        self.assertEqual((stoxx["marketStatus"], stoxx["closeDate"]), ("closed", "2026-12-23"))
        self.assertEqual(facts["marketCalendar"]["summary"], summary("2026-12-25"))
        self.assertIn("美股 / 欧股 / 港股休市", rule_analysis(facts)["overview"])

    def test_weekend_rows_closed_with_previous_trading_day(self):
        now = datetime(2026, 12, 26, 10, 56, tzinfo=ZoneInfo("Asia/Shanghai"))  # Saturday
        data = {"quotes": {"SP500": {"price": 7430.93, "changePercent": 0.71,
                                     "asOf": "2026-12-24", "dataStatus": "closed"}}}
        facts = make_facts(data, now, {})
        spx = next(r for r in facts["stocks"] if r["id"] == "SP500")
        self.assertEqual(spx["marketStatus"], "closed")
        self.assertEqual(spx["closeDate"], "2026-12-24")


if __name__ == "__main__":
    unittest.main()
