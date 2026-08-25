"""
Unit tests for Dynamic Time Warping (DTW) Engine.
"""

import unittest
import numpy as np
from backend.dtw_engine import DTWEngine


class TestDTWEngine(unittest.TestCase):

    def setUp(self):
        self.dtw = DTWEngine(window_ratio=0.35, metric='euclidean')

    def test_identity_distance(self):
        """DTW distance between identical sequences must be 0.0."""
        seq = np.random.uniform(-1.0, 1.0, (20, 147)).astype(np.float32)
        norm_dist, raw_dist = self.dtw.compute_distance(seq, seq)
        self.assertEqual(norm_dist, 0.0)
        self.assertEqual(raw_dist, 0.0)

    def test_time_dilation_invariance(self):
        """DTW should robustly align time-dilated/speed-varied versions of the same trajectory."""
        base_t = np.linspace(0, 2 * np.pi, 20)
        seq_a = np.zeros((20, 10), dtype=np.float32)
        for i in range(10):
            seq_a[:, i] = np.sin(base_t + i * 0.2)

        # Slowed down version (40 frames)
        slow_t = np.linspace(0, 2 * np.pi, 40)
        seq_b = np.zeros((40, 10), dtype=np.float32)
        for i in range(10):
            seq_b[:, i] = np.sin(slow_t + i * 0.2)

        norm_dist, _ = self.dtw.compute_distance(seq_a, seq_b)
        self.assertLess(norm_dist, 0.25, "DTW must achieve low distance under temporal dilation.")

    def test_different_sequences_positive_distance(self):
        """Different sequences should yield positive distance."""
        seq_a = np.zeros((20, 147), dtype=np.float32)
        seq_b = np.ones((20, 147), dtype=np.float32)
        norm_dist, _ = self.dtw.compute_distance(seq_a, seq_b)
        self.assertGreater(norm_dist, 0.5)


if __name__ == "__main__":
    unittest.main()
