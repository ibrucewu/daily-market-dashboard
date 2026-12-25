import json
import unittest
from datetime import datetime, timedelta, timezone

import subscribers as sub

NOW = datetime(2026, 12, 25, 12, 0, 0, tzinfo=timezone.utc)
WALLET_A = "0x1111111111111111111111111111111111111111"
WALLET_B = "0x2222222222222222222222222222222222222222"
TX_1 = "0x" + "a" * 64
TX_2 = "0x" + "b" * 64
TX_3 = "0x" + "c" * 64


def make_payment(sender=WALLET_A, amount_wei=499 * 10**16, paid_at=None, block=100, tx_hash=TX_1):
    return {
        "from": sender,
        "to": sub.PAY_ADDRESS,
        "contract": sub.USDT_BSC,
        "amount_wei": amount_wei,
        "block_number": block,
        "tx_hash": tx_hash,
        "paid_at": paid_at or (NOW - timedelta(days=2)),
    }


class SubscribersTest(unittest.TestCase):
    def test_verify_pay_address_and_hash(self):
        self.assertTrue(sub.verify_pay_address())
        self.assertEqual(sub.hash_address(sub.PAY_ADDRESS), sub.PAY_ADDRESS_SHA256)
        self.assertEqual(sub.hash_address(WALLET_A.upper()), sub.hash_address(WALLET_A.lower()))

    def test_is_eligible_payment(self):
        before = sub.PRICE_CHANGE_AT - timedelta(minutes=1)
        after = sub.PRICE_CHANGE_AT + timedelta(minutes=1)
        self.assertTrue(sub.is_eligible_payment(499 * 10**16, after))
        self.assertTrue(sub.is_eligible_payment(199 * 10**16, after))
        self.assertTrue(sub.is_eligible_payment(100 * 10**16, before))
        self.assertFalse(sub.is_eligible_payment(100 * 10**16, after))
        self.assertFalse(sub.is_eligible_payment(50 * 10**16, before))
        self.assertFalse(sub.is_eligible_payment(0, before))

    def test_add_one_year_leap_day(self):
        leap = datetime(2024, 2, 29, 8, 30, 0, tzinfo=timezone.utc)
        self.assertEqual(sub.add_one_year(leap), datetime(2025, 2, 28, 8, 30, 0, tzinfo=timezone.utc))

    def test_privacy_no_raw_addresses_or_tx_hashes(self):
        result = sub.merge_payments(None, [make_payment()], NOW, 12345, "etherscan-v2", True)
        serialized = json.dumps(result)
        self.assertNotIn(WALLET_A.lower(), serialized.lower())
        self.assertNotIn(TX_1.lower(), serialized.lower())
        key = sub.hash_address(WALLET_A)
        self.assertEqual(len(key), 64)
        self.assertIn(key, result["subscribers"])
        self.assertEqual(result["count"], 1)

    def test_deduplication_overlapping_blocks(self):
        p1 = make_payment(paid_at=NOW - timedelta(days=10), block=100, tx_hash=TX_1)
        first = sub.merge_payments(None, [p1], NOW, 120, "bsc-rpc", False)
        second = sub.merge_payments(first, [p1], NOW, 150, "bsc-rpc", False)
        key = sub.hash_address(WALLET_A)
        self.assertEqual(first["subscribers"][key]["expiry"], second["subscribers"][key]["expiry"])
        self.assertEqual(len(second["subscribers"][key]["txs"]), 1)
        self.assertEqual(second["lastBlock"], 150)

    def test_renewal_stacking_and_post_expiry_reset(self):
        paid1 = datetime(2026, 1, 10, 0, 0, 0, tzinfo=timezone.utc)
        paid2 = datetime(2026, 12, 1, 0, 0, 0, tzinfo=timezone.utc)
        res = sub.merge_payments(
            None,
            [
                make_payment(sender=WALLET_A, paid_at=paid1, block=10, tx_hash=TX_1),
                make_payment(sender=WALLET_A, paid_at=paid2, block=20, tx_hash=TX_2),
            ],
            NOW,
            20,
            "etherscan-v2",
            True,
        )
        key_a = sub.hash_address(WALLET_A)
        self.assertEqual(res["subscribers"][key_a]["expiry"], "2028-01-10T00:00:00Z")
        self.assertEqual(res["subscribers"][key_a]["paidAt"], "2026-12-01T00:00:00Z")

        old_paid = datetime(2025, 10, 1, 0, 0, 0, tzinfo=timezone.utc)
        fresh_paid = datetime(2026, 12, 20, 0, 0, 0, tzinfo=timezone.utc)
        res2 = sub.merge_payments(
            None,
            [
                make_payment(sender=WALLET_B, paid_at=old_paid, block=5, tx_hash=TX_1),
                make_payment(sender=WALLET_B, paid_at=fresh_paid, block=30, tx_hash=TX_3),
            ],
            NOW,
            30,
            "etherscan-v2",
            True,
        )
        key_b = sub.hash_address(WALLET_B)
        self.assertEqual(res2["subscribers"][key_b]["expiry"], "2027-12-20T00:00:00Z")

    def test_retention_and_active_count(self):
        active_paid = NOW - timedelta(days=5)
        grace_paid = NOW - timedelta(days=400)  # expired ~35 days ago (< 90d grace)
        stale_paid = NOW - timedelta(days=500)  # expired ~135 days ago (> 90d grace)
        wallet_c = "0x3333333333333333333333333333333333333333"
        res = sub.merge_payments(
            None,
            [
                make_payment(sender=WALLET_A, paid_at=active_paid, block=30, tx_hash=TX_1),
                make_payment(sender=WALLET_B, paid_at=grace_paid, block=20, tx_hash=TX_2),
                make_payment(sender=wallet_c, paid_at=stale_paid, block=10, tx_hash=TX_3),
            ],
            NOW,
            30,
            "etherscan-v2",
            True,
        )
        self.assertEqual(res["count"], 1)
        self.assertIn(sub.hash_address(WALLET_A), res["subscribers"])
        self.assertIn(sub.hash_address(WALLET_B), res["subscribers"])
        self.assertNotIn(sub.hash_address(wallet_c), res["subscribers"])

    def test_sync_etherscan_backfill_and_incremental(self):
        calls = []

        def fake_etherscan(api_key, start_block):
            calls.append((api_key, start_block))
            return [make_payment(block=1000, tx_hash=TX_1)], 1050

        def fail_rpc(_start):
            raise AssertionError("RPC should not be called when Etherscan succeeds")

        first = sub.sync(None, NOW, api_key="secret", fetch_etherscan=fake_etherscan, fetch_rpc=fail_rpc)
        self.assertEqual(calls[0], ("secret", 0))
        self.assertTrue(first["fullHistorySynced"])
        self.assertEqual(first["source"], "etherscan-v2")
        self.assertEqual(first["lastBlock"], 1050)

        second = sub.sync(first, NOW, api_key="secret", fetch_etherscan=fake_etherscan, fetch_rpc=fail_rpc)
        self.assertEqual(calls[1], ("secret", 1050 - sub.REORG_OVERLAP))
        self.assertEqual(second["count"], 1)

    def test_sync_without_key_and_total_failure_preserves_previous(self):
        prev = sub.merge_payments(None, [make_payment(block=500, tx_hash=TX_1)], NOW, 500, "etherscan-v2", True)

        def fake_rpc(start_block):
            self.assertEqual(start_block, 500 - sub.REORG_OVERLAP)
            return [make_payment(sender=WALLET_B, block=520, tx_hash=TX_2)], 550

        merged = sub.sync(prev, NOW, api_key=None, fetch_rpc=fake_rpc)
        self.assertEqual(merged["source"], "bsc-rpc")
        self.assertTrue(merged["fullHistorySynced"])
        self.assertEqual(merged["count"], 2)
        self.assertEqual(merged["lastBlock"], 550)

        def broken_etherscan(_k, _s):
            raise RuntimeError("rate limit")

        def broken_rpc(_s):
            raise RuntimeError("rpc timeout")

        preserved = sub.sync(merged, NOW, api_key="k", fetch_etherscan=broken_etherscan, fetch_rpc=broken_rpc)
        self.assertEqual(preserved["source"], "previous")
        self.assertEqual(preserved["count"], 2)
        self.assertTrue(preserved["fullHistorySynced"])
        self.assertEqual(preserved["lastBlock"], 550)
        self.assertEqual(set(preserved["subscribers"]), set(merged["subscribers"]))

    def test_etherscan_no_transactions_found_is_empty_ok(self):
        def fake_fetch(_url):
            return {"status": "0", "message": "No transactions found", "result": []}

        payments, max_block = sub.fetch_etherscan_v2("k", 42, fetch_json=fake_fetch)
        self.assertEqual(payments, [])
        self.assertEqual(max_block, 42)


if __name__ == "__main__":
    unittest.main()
