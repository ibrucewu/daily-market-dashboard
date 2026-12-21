import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from daily_brief import BJ, FIELDS, DIMENSIONS, make_facts, run, validate_analysis

NOW=datetime(2026,12,22,7,43,tzinfo=BJ)
ENV={"DAILY_BRIEF_ENABLED":"true","DAILY_BRIEF_API_KEY":"test-only"}
ANALYSIS={**dict.fromkeys(FIELDS,"测试内容"),"regime":dict.fromkeys(DIMENSIONS,"待核实")}

class DailyBriefTest(unittest.TestCase):
    def test_missing_data_and_no_invented_signals(self):
        r=make_facts({},NOW,{})
        self.assertIsNone(r["core"][0]["value"])
        self.assertEqual(r["alerts"][1]["state"],"unverified")
        self.assertEqual(r["predictionTrend"],[])
        self.assertEqual(len(r["core"]),4)

    def test_once_and_archive(self):
        calls=[]
        def fake(facts,key):
            calls.append(1)
            return ANALYSIS
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            first={}
            run(first,{},NOW,ENV,fake,root)
            self.assertEqual(len(calls),1)
            second={}
            run(second,first,NOW,ENV,fake,root)
            self.assertEqual(len(calls),1)
            self.assertEqual(json.loads((root/"latest.json").read_text())["date"],"2026-12-22")
            self.assertTrue((root/"2026-12-22.json").exists())

    def test_failure_keeps_last_and_no_retry(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            prev={}
            run(prev,{},NOW,ENV,lambda *_: ANALYSIS,root)
            bad={}
            tomorrow=NOW.replace(day=23)
            calls=[]
            def fail(*_):
                calls.append(1)
                raise ValueError()
            run(bad,prev,tomorrow,ENV,fail,root)
            later={}
            run(later,bad,tomorrow,ENV,fail,root)
            self.assertEqual(len(calls),1)
            self.assertEqual(json.loads((root/"latest.json").read_text())["date"],"2026-12-22")

    def test_disabled_and_early(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            def fail(*_): self.fail("unexpected network request")
            run({}, {}, NOW, {}, fail, root)
            early={}
            run(early, {}, NOW.replace(hour=6), ENV, fail, root)
            self.assertEqual(json.loads((root/"latest.json").read_text())["analysisMode"],"rules")
            self.assertIsNone(early.get("dailyBriefAttempt"))

    def test_no_key_rules_upgrade(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            prev={}
            run(prev,{},NOW,{"DAILY_BRIEF_ENABLED":"true"},root=root)
            self.assertEqual(json.loads((root/"latest.json").read_text())["analysisMode"],"rules")
            upgraded={}
            run(upgraded,prev,NOW,ENV,lambda *_: ANALYSIS,root)
            self.assertEqual(json.loads((root/"latest.json").read_text())["model"],"gpt-6-luna")

    def test_validate_and_preview(self):
        self.assertEqual(validate_analysis(ANALYSIS),ANALYSIS)
        with self.assertRaises(ValueError):validate_analysis({})
        fixture=json.loads(Path("site/daily-brief-preview.json").read_text())
        self.assertTrue(fixture["preview"])
        self.assertEqual(len(fixture["alerts"]),3)
        validate_analysis(fixture["analysis"])

if __name__=="__main__":unittest.main()
