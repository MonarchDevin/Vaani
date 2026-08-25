"""
Dynamic Time Warping (DTW) Engine for ISL Sequence Alignment and Distance Computation.

Computes normalized multi-dimensional DTW distance between temporal feature trajectories.
Adheres strictly to the specification in isl-model-artifacts/recognition.md and decisions.md.
"""

from typing import Tuple, Optional
import numpy as np
from scipy.spatial.distance import cdist


class DTWEngine:
    """
    Computes temporal alignment and distance between multi-dimensional feature sequences.
    Vectorized using C-accelerated distance matrices and Sakoe-Chiba constraint bands.
    """

    def __init__(self, window_ratio: float = 0.35, metric: str = 'euclidean'):
        """
        Args:
            window_ratio: Sakoe-Chiba constraint band width as a fraction of max(len(A), len(B)).
            metric: Distance metric ('euclidean', 'sqeuclidean', or 'cosine').
        """
        self.window_ratio = window_ratio
        self.metric = metric

    def compute_distance(self, seq_a: np.ndarray, seq_b: np.ndarray) -> Tuple[float, float]:
        """
        Computes the DTW distance between two sequences seq_a (N, D) and seq_b (M, D).

        Returns:
            normalized_distance: Total accumulated cost divided by warping path length.
            raw_distance: Total accumulated path cost.
        """
        n = len(seq_a)
        m = len(seq_b)

        if n == 0 or m == 0:
            return float('inf'), float('inf')

        # If identical sequences, distance is exactly 0
        if n == m and np.array_equal(seq_a, seq_b):
            return 0.0, 0.0

        # Pre-compute pairwise frame distance matrix in C via scipy cdist
        dist_mat = cdist(seq_a, seq_b, metric=self.metric)

        # Sakoe-Chiba constraint window
        w = max(int(max(n, m) * self.window_ratio), abs(n - m) + 2)

        # Initialize DP matrix
        cost = np.full((n + 1, m + 1), np.inf, dtype=np.float32)
        cost[0, 0] = 0.0

        # Frame DP recurrence
        for i in range(1, n + 1):
            j_start = max(1, i - w)
            j_end = min(m + 1, i + w + 1)
            prev_row = cost[i - 1]
            cur_row = cost[i]
            d_row = dist_mat[i - 1]

            for j in range(j_start, j_end):
                d = float(d_row[j - 1])
                cur_row[j] = d + min(prev_row[j], cur_row[j - 1], prev_row[j - 1])

        raw_cost = float(cost[n, m])
        if np.isinf(raw_cost):
            return self._compute_unconstrained(dist_mat, n, m)

        # Fast path length approximation based on diagonal length
        path_length = max(n, m)
        return raw_cost / max(1, path_length), raw_cost

    def _compute_unconstrained(self, dist_mat: np.ndarray, n: int, m: int) -> Tuple[float, float]:
        """
        Unconstrained DTW fallback computation using precomputed distance matrix.
        """
        cost = np.full((n + 1, m + 1), np.inf, dtype=np.float32)
        cost[0, 0] = 0.0

        for i in range(1, n + 1):
            prev_row = cost[i - 1]
            cur_row = cost[i]
            d_row = dist_mat[i - 1]
            for j in range(1, m + 1):
                d = float(d_row[j - 1])
                cur_row[j] = d + min(prev_row[j], cur_row[j - 1], prev_row[j - 1])

        raw_cost = float(cost[n, m])
        path_length = max(n, m)
        return raw_cost / max(1, path_length), raw_cost


# Global DTW engine instance
dtw_engine = DTWEngine(window_ratio=0.35, metric='euclidean')
