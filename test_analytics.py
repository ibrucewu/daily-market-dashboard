import unittest
from pathlib import Path

ROOT = Path(__file__).parent
HOME = (ROOT / "site/index.html").read_text(encoding="utf-8")
BRIEF = (ROOT / "site/daily-brief.html").read_text(encoding="utf-8")
BSC = (ROOT / "site/bsc/index.html").read_text(encoding="utf-8")
SCRIPT = (ROOT / "site/analytics.js").read_text(encoding="utf-8")
PAYWALL = (ROOT / "site/paywall.js").read_text(encoding="utf-8")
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
    "purchase",
    "wallet_connected",
    "brief_scroll_depth",
]


class AnalyticsInstallTest(unittest.TestCase):
    def test_home_and_brief_load_analytics(self):
        for page in (HOME, BRIEF):
            self.assertIn('src="analytics.js?v=4"', page)
            self.assertIn('src="paywall.js?v=14"', page)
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
        # fresh-payment payload from paywall (actual amount), DOM fallback only
        # when an older paywall without paymentEvent() is somehow loaded
        self.assertIn("paymentEvent", SCRIPT)
        self.assertIn("value:pay.amountUsdt", SCRIPT)
        self.assertIn("#pwAmtV,#payAmtV", SCRIPT)
        self.assertIn("coupon?1.99:4.99", SCRIPT)
        # USDT is not an ISO currency code: USD for GA value reports (USDT is
        # USD-pegged) plus truthful custom param currency_code
        self.assertIn("currency:'USD'", SCRIPT)
        self.assertIn("currency_code:'USDT'", SCRIPT)
        self.assertIn("coupon_used:pay.couponUsed?1:0", SCRIPT)
        # still no wallet address / tx hash collection in analytics
        self.assertNotIn("txHash", SCRIPT)
        self.assertNotIn("walletAddr", SCRIPT)
        self.assertNotIn("bsc-wallet", SCRIPT)

    def test_purchase_event_for_ga_revenue(self):
        # GA4 revenue/currency dimensions come only from the recommended
        # purchase event; custom pay_success alone showed currency=(not set)
        self.assertIn("track('pay_success',p)", SCRIPT)
        self.assertIn("track('purchase',purchase)", SCRIPT)
        self.assertIn("transaction_id:(p.payer_hash||'atlas')+'-'+at", SCRIPT)
        self.assertIn("item_id:'atlas-annual'", SCRIPT)
        self.assertIn("price:p.value,quantity:1", SCRIPT)
        # whitelist / recovery / already-subscribed: no payload, no revenue
        self.assertIn("if(hasPaywall&&!pay)return null", SCRIPT)

    def test_payer_hash_truncated_sha256(self):
        # paywall hashes the payer address internally; only 16 hex chars leave
        self.assertIn(
            "payerHash:walletAddr?sha256Sync(walletAddr.toLowerCase()).slice(0,16):null",
            PAYWALL,
        )
        self.assertIn("paymentEvent:()=>{const p=lastPayment;lastPayment=null;return p}", PAYWALL)
        self.assertIn("payer_hash:pay.payerHash||'unknown'", SCRIPT)
        # hash is set only on a fresh verified payment, not recovery/whitelist
        self.assertEqual(PAYWALL.count("lastPayment={"), 1)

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
        self.assertIn("iteration:'V0.5.41'", BRAND)


if __name__ == "__main__":
    unittest.main()
