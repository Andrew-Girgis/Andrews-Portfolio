# /// script
# requires-python = ">=3.12,<3.15"
# dependencies = ["numpy==2.5.5", "opencv-python-headless==5.0.0.93"]
# ///
"""Offline spend guard tests. Run `uv run scripts/test-figure-video.py`. No API key required."""

import io
import json
import runpy
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import cv2
import numpy as np


class SpendGuard(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.prefix = root / "odysseus-ink/take-1"
        self.prefix.parent.mkdir()
        self.plate = np.zeros((96, 64, 3), np.uint8)
        cv2.imwrite(str(self.prefix.parent / "start.png"), self.plate)
        (self.prefix.parent / "motion.txt").write_text("Test")
        self.ledger = root / "ledger.json"
        self.posts = 0
        self.quote = {
            "currency": "USD",
            "confidence": "exact",
            "status": "complete",
            "cost_subtotal": "0.336",
        }
        self.failure = None
        module = runpy.run_path(str(Path(__file__).with_name("generate-figure-video.py")))
        self.engine = module["submit"].__globals__
        self.engine.update(WORK=root, STATE=root / "state", upload=lambda name, *_: name, api=self.api)
        self.enterContext(patch.object(module["http"], "open", side_effect=AssertionError("No network")))
        self.stop = module["Stop"]

    def api(self, url, _key, payload):
        if url == self.engine["ESTIMATE"]:
            return self.quote
        self.assertEqual(url, self.engine["QUEUE"] + self.engine["ENDPOINT"])
        self.assertIs(payload["generate_audio"], False)
        self.assertEqual(payload["duration"], "3")
        self.assertTrue(self.prefix.with_suffix(".reserved").exists())
        self.assertIn("odysseus-ink/take-1", json.loads(self.ledger.read_bytes())["takes"])
        self.posts += 1
        if self.failure:
            raise self.failure
        return {"request_id": "test", "status_url": "status", "response_url": "result"}

    def submit(self):
        self.engine["submit"]("", self.prefix, "ink", 1, self.plate, "hash", False)

    def test_parallel_calls_reserve_before_posting(self):
        with ThreadPoolExecutor(3) as pool:
            calls = [pool.submit(self.submit) for _ in range(3)]
        self.assertEqual(sum(isinstance(call.exception(), self.stop) for call in calls), 2)
        self.assertEqual(self.posts, 1)
        self.assertTrue(self.prefix.with_suffix(".json").exists())

    def test_uncertain_post_and_missing_ledger_fail_closed(self):
        self.failure = TimeoutError()
        self.assertRaises(TimeoutError, self.submit)
        self.assertRaises(self.stop, self.submit)
        self.ledger.unlink()
        self.assertRaises(self.stop, self.submit)
        self.assertEqual(self.posts, 1)

    def test_cap_and_inexact_quotes(self):
        for price, confidence in (("0.337", "exact"), ("0.336", "estimate"), ("0", "exact")):
            self.quote.update(cost_subtotal=price, confidence=confidence)
            self.assertRaises(self.stop, self.submit)
        with self.engine["locked"]() as ledger:
            ledger["takes"] = {str(i): {"usd": "0.336"} for i in range(23)}
            ledger["reserved_usd"] = "7.728"
            self.engine["save"](ledger)
        self.quote.update(cost_subtotal="0.336")
        self.assertRaises(self.stop, self.submit)
        self.assertTrue(json.loads(self.ledger.read_bytes())["halt"])
        self.assertEqual(self.posts, 0)

    def test_billing_errors_halt_other_jobs(self):
        for code in (402, 403, 400):
            error = HTTPError("", code, "", {}, io.BytesIO(b"insufficient_balance"))
            self.engine["http"].open.side_effect = error
            with self.assertRaises(self.engine["BillingStop"]), self.engine["locked"]():
                self.engine["request"]("test")
            self.assertRaises(self.stop, self.submit)
        self.assertEqual(self.posts, 0)

    def test_overscan(self):
        for height in (64, 96):
            padded = self.engine["pad"](np.zeros((height, 64, 3), np.uint8))
            top = 96 * height // 64
            self.assertEqual(padded.shape[:2], (1216 * height // 64, 1216))
            self.assertEqual(padded[top:-top, 96:-96].max(), 0)
            self.assertTrue(
                all(
                    region.min() == 255
                    for region in (padded[:top], padded[-top:], padded[:, :96], padded[:, -96:])
                )
            )


if __name__ == "__main__":
    unittest.main()
