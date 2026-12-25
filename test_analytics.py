import unittest
from pathlib import Path

ROOT = Path(__file__).parent
HOME = (ROOT / "site/index.html").read_text(encoding="utf-8")
BRIEF = (ROOT / "site/daily-brief.html").read_text(encoding="utf-8")
BSC = (ROOT / "site/bsc/index.html").read_text(encoding="utf-8")
SCRIPT = (ROOT / "site/analytics.js").read_text(encoding="utf-8")
BRAND = (ROOT / "site/brand.js").read_text(encoding="utf-8")

EVENTS = [
    "section_view",
    "brief_edition_view",
    "bsc_tab_switch",
    "favorite_toggle",
    "token_click",
    "wallet_connect_click",
    "subscription_open",
    "share_click",
    "coupon_apply_click",
    "search",
    "coupon_applied",
    "pay_success",
    "wallet_connected",
    "brief_scroll_depth",
]


class AnalyticsInstallTest(unittest.TestCase):
    def test_home_and_brief_load_analytics(self):
        for page in (HOME, BRIEF):
            self.assertIn('src="analytics.js?v=2"', page)
            self.assertIn("gtm.js?id=GTM-5QM4V4M3", page)
            self.assertIn("gtag/js?id=G-47YGED109T", page)
            # pageview stays with the GTM container; gtag config must not double it
            self.assertIn("gtag('config', 'G-47YGED109T', {send_page_view: false})", page)

    def test_bsc_page_has_no_analytics(self):
        # BW 2026-12-25: BSC page excluded from tracking for now
        self.assertNotIn("analytics.js", BSC)
        self.assertNotIn("GTM-5QM4V4M3", BSC)
        self.assertNotIn("G-47YGED109T", BSC)

    def test_script_defines_all_events(self):
        for event in EVENTS:
            self.assertIn(event, SCRIPT)

    def test_script_privacy_boundaries(self):
        # search sends length + type only, never the raw query
        self.assertIn("query_length", SCRIPT)
        self.assertIn("query_type", SCRIPT)
        self.assertNotIn("query:v", SCRIPT)
        self.assertNotIn("query: v", SCRIPT)
        # hex-address-like values are redacted before sending
        self.assertIn("[redacted]", SCRIPT)

    def test_pay_success_carries_amount(self):
        # amount read from the paywall amount element, coupon state as fallback
        self.assertIn("#pwAmtV,#payAmtV", SCRIPT)
        self.assertIn("value:value", SCRIPT)
        self.assertIn("coupon_used:coupon", SCRIPT)
        self.assertIn("coupon?1.99:4.99", SCRIPT)
        # USDT is not an ISO currency code: USD for GA value reports (USDT is
        # USD-pegged) plus truthful custom param currency_code
        self.assertIn("currency:'USD'", SCRIPT)
        self.assertIn("currency_code:'USDT'", SCRIPT)
        self.assertIn("once('pay','pay_success',payParams())", SCRIPT)
        # still no wallet address / tx hash collection
        self.assertNotIn("txHash", SCRIPT)
        self.assertNotIn("walletAddr", SCRIPT)

    def test_brief_scroll_depth_milestones(self):
        self.assertIn("brief_scroll_depth", SCRIPT)
        self.assertIn("depth_percent:m", SCRIPT)
        self.assertIn("milestones=[25,50,75,100]", SCRIPT)
        # brief page only: depth block sits inside the page==='brief' branch
        brief_branch = SCRIPT.index("if(page==='brief')")
        depth_block = SCRIPT.index("brief_scroll_depth")
        self.assertGreater(depth_block, brief_branch)
        # edition carried with unknown fallback, rAF throttled
        self.assertIn("edition:editionName()||'unknown'", SCRIPT)
        self.assertIn("requestAnimationFrame(depthCheck)", SCRIPT)

    def test_version_bumped(self):
        self.assertIn("iteration:'V0.5.33'", BRAND)


if __name__ == "__main__":
    unittest.main()
