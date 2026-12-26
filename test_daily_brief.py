import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from daily_brief import BJ, FIELDS, DIMENSIONS, clean_copy, make_facts, run, validate_analysis

NOW=datetime(2026,12,22,7,43,tzinfo=BJ)
ENV={"DAILY_BRIEF_ENABLED":"true","DAILY_BRIEF_API_KEY":"test-only"}
ANALYSIS={**dict.fromkeys(FIELDS,"测试内容"),"regime":dict.fromkeys(DIMENSIONS,"待核实"),"en":{**dict.fromkeys(FIELDS,"Test copy"),"regime":dict.fromkeys(DIMENSIONS,"Mixed")}}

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

    def test_four_slots_no_repeated_calls(self):
        calls=[]
        with tempfile.TemporaryDirectory() as tmp:
            prev={}
            for hour in (1,7,13,19):
                for minute in (29,30,43,59):
                    now=NOW.replace(hour=hour,minute=minute)
                    data={}
                    run(data,prev,now,ENV,lambda *_:(calls.append(now) or ANALYSIS),Path(tmp))
                    prev=data
                self.assertEqual(len(calls),(hour-1)//6+1)
            self.assertEqual(len(calls),4)
            self.assertEqual(prev["dailyBriefAttempt"],"2026-12-22T19:30")

    def test_nonpaid_push_and_stale_oil(self):
        with tempfile.TemporaryDirectory() as tmp:
            first={}
            run(first,{},NOW,{**ENV,"DAILY_BRIEF_ALLOW_PAID":"false"},
                lambda *_:ANALYSIS,Path(tmp))
            self.assertEqual(first["dailyBriefAttempt"],"2026-12-22T07:30")
            self.assertEqual(make_facts({"alerts":{"oil":"triggered"}},NOW,{})["alerts"][0]["state"],"unverified")

    def test_failure_rules_fallback_and_retry(self):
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
            self.assertEqual(len(calls),2)
            latest=json.loads((root/"latest.json").read_text())
            self.assertEqual(latest["date"],"2026-12-23")
            self.assertEqual(latest["analysisMode"],"rules")
            self.assertTrue(latest["analysisEn"])

    def test_disabled_and_early(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            def fail(*_): self.fail("unexpected network request")
            run({}, {}, NOW, {}, fail, root)
            early={}
            run(early, {}, NOW.replace(hour=0), ENV, fail, root)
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

    def test_reviewed_seed(self):
        reviewed=json.loads(Path("config/daily-brief-approved.json").read_text())
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            def fail(*_):self.fail("early release should not call AI")
            data={}
            run(data,{},NOW.replace(hour=0),ENV,fail,root,approved_report=reviewed)
            actual=json.loads((root/"latest.json").read_text())
            self.assertEqual(actual,reviewed)
            self.assertEqual(actual["analysisMode"],"reviewed")
            self.assertEqual(actual["crypto"][0]["low"],44549)
            self.assertEqual(len(actual["analysis"]["regime"]),9)

    def test_same_day_yields_only(self):
        data={"rows":{f"DGS{n}":{"history":[["2026-12-18",v],["2026-12-21",v+0.1]] if n!=30 else [["2026-12-18",v]]} for n,v in [(2,4.81),(5,4.82),(10,4.98),(30,5.37)]}}
        facts=make_facts(data,NOW,{})
        self.assertEqual(facts["yieldCurves"]["us"]["date"],"2026-12-18")
        self.assertIsNone(facts["yieldCurves"]["cn"])
        self.assertEqual(facts["fedWatch"],[])
        # V0.3.1: China yields use latest obtainable per term, mixed dates OK.
        data={"quotes":{f"CGB{n}":{"price":v,"asOf":d,"dataStatus":"ok"}
                        for n,v,d in [(2,1.4,"2026-12-22"),(10,1.7,"2026-12-21")]}}
        cn=make_facts(data,NOW,{})["yieldCurves"]["cn"]
        self.assertEqual([r["id"] for r in cn["rows"]],["CGB2","CGB10"])
        self.assertEqual(cn["date"],"2026-12-22")

    def test_clean_copy_strips_placeholders(self):
        self.assertEqual(clean_copy("半导体领跌；行情数据存在延迟，需以最近有效观测为准。"),"半导体领跌。")
        self.assertEqual(clean_copy("缺少足够证据，待核实。"),"缺少足够证据。")
        self.assertNotIn("延迟",clean_copy("报价为延迟数据，当前走势待核实"))
        dirty={**{k:v for k,v in ANALYSIS.items() if k!="en"},"theme":"主题延迟，待核实。"}
        self.assertNotIn("延迟",validate_analysis(dirty)["theme"])

    def test_clean_copy_strips_advisory_sentences(self):
        # V0.3.5: pure data description; advisory/conclusive sentences dropped whole.
        self.assertEqual(clean_copy("标普500下跌0.42%。建议逢低买入。"),"标普500下跌0.42%。")
        self.assertEqual(clean_copy("当前看多半导体；费城半导体上涨1.20%。"),"费城半导体上涨1.20%。")
        for w in ("加仓","减仓","抄底","逃顶","看空","推荐"):
            self.assertNotIn(w,clean_copy(f"黄金上涨0.10%。{w}需谨慎。"))
        dirty={**{k:v for k,v in ANALYSIS.items() if k!="en"},"conclusion":"三大信号确认0项。建议加仓抄底。"}
        self.assertEqual(validate_analysis(dirty)["conclusion"],"三大信号确认0项。")

    def test_validate_and_preview(self):
        cleaned=validate_analysis({k:v for k,v in ANALYSIS.items() if k!="en"});self.assertTrue(all("待核实" not in v and "延迟" not in v for v in cleaned["regime"].values()))
        with self.assertRaises(ValueError):validate_analysis({})
        fixture=json.loads(Path("site/daily-brief-preview.json").read_text())
        self.assertTrue(fixture["preview"])
        self.assertEqual(len(fixture["alerts"]),3)
        validate_analysis(fixture["analysis"])

if __name__=="__main__":unittest.main()


class BilingualBriefTest(unittest.TestCase):
    def test_validate_bilingual_and_rules_en(self):
        from daily_brief import FIELDS, DIMENSIONS, validate_bilingual, rule_analysis_en, make_facts
        zh = {k: "数据描述。" for k in FIELDS}
        zh["regime"] = {k: "震荡" for k in DIMENSIONS}
        en = {k: "Data description. You should buy now." for k in FIELDS}
        en["regime"] = {k: "Mixed" for k in DIMENSIONS}
        z, e = validate_bilingual({**zh, "en": en})
        self.assertTrue(all(z[k] for k in FIELDS))
        self.assertNotIn("buy", e["theme"].lower())
        with self.assertRaises(ValueError):
            validate_bilingual(zh)
        facts = make_facts({"quotes": {}}, datetime(2026, 12, 26, 10, tzinfo=BJ), {})
        rules_en = rule_analysis_en(facts)
        self.assertTrue(all(rules_en[k] for k in FIELDS))
        self.assertEqual(set(rules_en["regime"]), set(DIMENSIONS))
