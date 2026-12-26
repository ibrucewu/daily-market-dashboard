"""V0.5.34 brief-conversion batch: entry card, guide, nav badge, slogan, paywall values."""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).parent
INDEX = (ROOT / "site/index.html").read_text(encoding="utf-8")
ATLAS_JS = (ROOT / "site/atlas.js").read_text(encoding="utf-8")
PAYWALL_JS = (ROOT / "site/paywall.js").read_text(encoding="utf-8")
BRAND = (ROOT / "site/brand.js").read_text(encoding="utf-8")


class BriefEntryTest(unittest.TestCase):
    def test_version_bumped(self):
        self.assertIn("V0.5.42", BRAND)

    def test_first_screen_entry_card(self):
        self.assertIn('id="briefEntry"', INDEX)
        self.assertIn('href="#daily-brief"', INDEX)
        self.assertIn("阅读简报 →", INDEX)
        # headline reuses the existing briefing data, cleaned the same way
        self.assertIn("briefEntryHeadline", ATLAS_JS)
        self.assertIn("cleanBrief(b.headline)", ATLAS_JS)
        # hidden until briefing data is valid (no empty shell)
        self.assertIn("entry.hidden=!bValid", ATLAS_JS)

    def test_briefing_guide(self):
        self.assertIn("briefing-more", INDEX)
        self.assertIn("阅读完整简报 →", INDEX)

    def test_nav_edition_badge(self):
        self.assertIn('id="navEdition"', INDEX)
        for name in ("早报", "午报", "晚报", "夜报"):
            self.assertIn(name, ATLAS_JS)
        self.assertIn("Asia/Shanghai", ATLAS_JS)

    def test_masthead_slogan(self):
        self.assertIn("mast-slogan", INDEX)
        self.assertIn("一份简报，读懂全球市场", INDEX)

    def test_paywall_value_list(self):
        self.assertIn("pw-values", PAYWALL_JS)
        self.assertIn("每日四期简报全文", PAYWALL_JS)
        self.assertIn("BSC 链上行情（即将上线）", PAYWALL_JS)
        # V0.5.35: sheet subtitle + success page use coming-soon wording too
        self.assertIn("解锁全球简报全文，BSC 链上行情即将上线", PAYWALL_JS)
        self.assertIn("全球简报全文已解锁，BSC 链上行情即将上线", PAYWALL_JS)
        self.assertNotIn("解锁全球简报全文与 BSC 链上行情", PAYWALL_JS)
        self.assertNotIn("BSC 链上行情已解锁", PAYWALL_JS)
        # price wording unchanged
        self.assertIn("T('首发价','Launch price')+' 4.99", PAYWALL_JS)
        self.assertIn("ATLAS3", PAYWALL_JS)

    def test_qa_p0_v0538(self):
        brief=(ROOT/"site/daily-brief.js").read_text(encoding="utf-8")
        gear=(ROOT/"site/settings.svg").read_text(encoding="utf-8")
        feedback=(ROOT/"site/feedback.js").read_text(encoding="utf-8")
        for text in ("Morning Brief","Midday Brief","Evening Brief","Night Brief",
                     "Market summary","English version unavailable",
                     "Beijing time (UTC+8)","last close","'USDT'"):
            self.assertIn(text,brief)
        self.assertIn("19.4 15",gear)  # toothed cog, not a sun
        self.assertIn("formsubmit.co/ajax/bwdesign@muse.ai",feedback)
        self.assertIn("api/v1/daily-brief/latest.json",ATLAS_JS)  # actual edition

    def test_no_banned_copy_in_new_surfaces(self):
        for text in (INDEX, PAYWALL_JS):
            self.assertNotIn("待核实", text)


if __name__ == "__main__":
    unittest.main()

class BriefEditionConsistencyTest(unittest.TestCase):
    def test_entry_edition_from_archive_not_summary(self):
        self.assertIn("dailyBriefArchive", ATLAS_JS)
        self.assertIn("briefEdition(new Date(briefAt))", ATLAS_JS)
        self.assertNotIn("briefEdition(new Date(b.generatedAt))", ATLAS_JS)
