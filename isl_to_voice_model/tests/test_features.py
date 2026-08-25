"""
Unit tests for Landmark Normalizer & Feature Extraction.
"""

import unittest
import numpy as np
from backend.features import LandmarkNormalizer


class TestFeatures(unittest.TestCase):

    def setUp(self):
        self.normalizer = LandmarkNormalizer()

    def test_single_hand_translation_invariance(self):
        """Translating hand in 3D space should yield identical normalized coordinates."""
        # Create a synthetic 21-joint hand
        base_hand = np.random.uniform(0.1, 0.9, (21, 3)).astype(np.float32)
        norm_1, scale_1, norm_vec_1 = self.normalizer.normalize_single_hand(base_hand)

        # Shift hand by (+5.0, -3.0, +2.0)
        shifted_hand = base_hand + np.array([5.0, -3.0, 2.0], dtype=np.float32)
        norm_2, scale_2, norm_vec_2 = self.normalizer.normalize_single_hand(shifted_hand)

        np.testing.assert_allclose(norm_1, norm_2, atol=1e-5, err_msg="Hand normalization must be translation invariant.")
        self.assertAlmostEqual(scale_1, scale_2, places=4, msg="Scale must remain invariant under translation.")
        np.testing.assert_allclose(norm_vec_1, norm_vec_2, atol=1e-5, err_msg="Palm normal must remain invariant under translation.")

    def test_single_hand_scale_invariance(self):
        """Scaling hand geometry up or down should yield identical normalized coordinates."""
        wrist = np.array([0.5, 0.5, 0.0], dtype=np.float32)
        relative_offsets = np.random.uniform(-0.1, 0.1, (21, 3)).astype(np.float32)
        relative_offsets[0] = [0, 0, 0]  # Wrist offset 0
        relative_offsets[9] = [0.0, 0.1, 0.0]  # Middle MCP offset

        hand_small = wrist + relative_offsets
        hand_large = wrist + relative_offsets * 2.5

        norm_small, scale_s, _ = self.normalizer.normalize_single_hand(hand_small)
        norm_large, scale_l, _ = self.normalizer.normalize_single_hand(hand_large)

        np.testing.assert_allclose(norm_small, norm_large, atol=1e-5, err_msg="Hand normalization must be scale invariant.")
        self.assertAlmostEqual(scale_l / scale_s, 2.5, places=4)

    def test_feature_vector_dimension(self):
        """Frame feature extraction should produce a consistent 147-dimensional vector."""
        frame_data = {
            "hands": [
                {"label": "Right", "landmarks": [{"x": 0.5, "y": 0.5, "z": 0.0}] * 21}
            ],
            "pose": [{"x": 0.5, "y": 0.5, "z": 0.0}] * 33
        }
        feat = self.normalizer.extract_frame_features(frame_data)
        self.assertEqual(len(feat), 147, "Feature vector dimension must be exactly 147.")


if __name__ == "__main__":
    unittest.main()
