from datetime import datetime, timezone
import unittest
import currency
import build


class MoneyTests(unittest.TestCase):
    def test_same_day_cross(self):
        now=datetime(2026,1,5,tzinfo=timezone.utc)
        raw="""<root><Cube time="2026-01-01"><Cube currency="CNY" rate="8"/><Cube currency="JPY" rate="160"/></Cube>
        <Cube time="2026-01-02"><Cube currency="JPY" rate="150"/></Cube>
        <Cube time="2026-01-05"><Cube currency="CNY" rate="9"/><Cube currency="JPY" rate="150"/></Cube></root>"""
        rates=currency.daily(raw,now)
        self.assertEqual(rates['JPY'],{'2026-01-01':.05,'2026-01-05':.06})
        data={'rows':{}}
        currency.apply(data,{},dict(rates=rates,caps={},ratio={},gdp={}),now,build.parse)
        self.assertEqual(data['crosses']['JPYCNY']['changes'][0],20)
        self.assertEqual(data['crosses']['EURCNY']['value'],9)
        self.assertFalse(data['moneyRanking'])
