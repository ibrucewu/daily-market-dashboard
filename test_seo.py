import pathlib, unittest
ROOT=pathlib.Path(__file__).parent
MS='<meta name="msvalidate.01" content="F04013F7808E509D7628C308A9317BBE" />'
ZH_T="ATLAS 全球行情看板｜每日市场简报"
ZH_D="一份简报，读懂全球市场。每日4期中英双语简报，覆盖全球股市、加密货币、外汇、国债、大宗商品及宏观动态。"
EN_T="ATLAS Market Brief – Global Market Dashboard"
EN_D="Global markets in one brief. Follow stocks, crypto, currencies, bonds, commodities and macro events"
class SeoTest(unittest.TestCase):
    def test_home_head(self):
        h=(ROOT/"site/index.html").read_text()
        self.assertIn(MS,h); self.assertIn(f"<title>{ZH_T}</title>",h)
        self.assertIn(f'name="description" content="{ZH_D}"',h)
        self.assertIn(f'property="og:title" content="{ZH_T}"',h)
        self.assertIn(f'name="twitter:title" content="{ZH_T}"',h)
    def test_brief_head(self):
        h=(ROOT/"site/daily-brief.html").read_text()
        self.assertIn(MS,h); self.assertIn(ZH_D,h)
    def test_english_head_swap(self):
        for f in ("site/preferences.js","site/daily-brief.js"):
            js=(ROOT/f).read_text(); self.assertIn(EN_T,js); self.assertIn(EN_D,js)
    def test_bsc_untouched_no_msvalidate(self):
        self.assertNotIn("msvalidate",(ROOT/"site/bsc/index.html").read_text())
if __name__=="__main__": unittest.main()
