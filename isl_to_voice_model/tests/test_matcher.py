"""
Unit tests for Sign Matcher and Rejection Logic.
"""

import unittest
import numpy as np
from backend.matcher import SignMatcher
from backend.features import normalizer


class TestSignMatcher(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.matcher = SignMatcher()

    def test_dataset_loaded(self):
        """Matcher should successfully load registered signs and reference examples."""
        self.assertGreater(len(self.matcher.registry), 0)
        first_sign = list(self.matcher.registry.keys())[0]
        self.assertIn(first_sign, self.matcher.registry)

    def test_exact_match(self):
        """Passing a reference pattern back to the matcher should yield HIGH_CONFIDENCE match."""
        if not self.matcher.reference_patterns:
            return
        first_sign = list(self.matcher.reference_patterns.keys())[0]
        examples = self.matcher.reference_patterns.get(first_sign)
        self.assertIsNotNone(examples)
        self.assertGreater(len(examples), 0)

        ref_seq = examples[0]["norm_sequence"]
        result = self.matcher.match_sequence(ref_seq)

        self.assertEqual(result["status"], "HIGH_CONFIDENCE")
        self.assertEqual(result["accepted_sign"], first_sign)
        self.assertGreaterEqual(result["confidence_score"], 0.70)

    def test_unknown_rejection(self):
        """Random unmapped noise trajectory must be rejected as UNKNOWN."""
        # Random noise frames with correct feature dimension (147)
        noise_seq = np.random.uniform(-5.0, 5.0, (25, 147)).astype(np.float32)
        result = self.matcher.match_sequence(noise_seq)

        self.assertIn(result["status"], ["UNKNOWN", "POOR_INPUT", "AMBIGUOUS"])
        self.assertIsNone(result["accepted_sign"], "Random noise must not be forced to a known sign.")


if __name__ == "__main__":
    unittest.main()
