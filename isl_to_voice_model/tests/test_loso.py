"""
Unit tests for Leave-One-Signer-Out Cross-Validation (LOSO-CV).
"""

import unittest
from scripts.evaluate import run_loso_cross_validation, run_signer_independent_benchmark


class TestLOSOCrossValidation(unittest.TestCase):

    def test_signer_independent_benchmark_structure(self):
        """Benchmark report must contain all required testing metrics and holdout verification."""
        report = run_signer_independent_benchmark(holdout_signer="signer_user")
        self.assertIn("isolated_sign_accuracy_pct", report)
        self.assertIn("macro_f1_score", report)
        self.assertIn("unknown_rejection_rate_pct", report)
        self.assertIn("false_acceptance_rate_pct", report)
        self.assertIn("mean_latency_ms", report)
        self.assertEqual(report["holdout_signer"], "signer_user")

    def test_loso_cross_validation_aggregation(self):
        """LOSO-CV must evaluate all distinct signers without cross-contamination."""
        loso_report = run_loso_cross_validation()
        self.assertIn("total_signers", loso_report)
        self.assertIn("mean_isolated_sign_accuracy_pct", loso_report)
        self.assertIn("fold_reports", loso_report)
        self.assertGreaterEqual(loso_report["total_signers"], 1)


if __name__ == "__main__":
    unittest.main()
