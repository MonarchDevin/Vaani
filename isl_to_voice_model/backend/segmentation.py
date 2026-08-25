"""
Temporal Buffer and Motion Segmentation Module.

Maintains a sliding window buffer of incoming normalized frames, computes kinetic motion
energy, detects gesture onset and culmination boundaries, and provides duplicate suppression.
"""

from typing import List, Dict, Any, Optional, Tuple
import time
import numpy as np


class TemporalSegmenter:
    """
    Manages continuous frame buffering, motion boundary detection, and candidate window slicing.
    """

    def __init__(self,
                 buffer_size: int = 75,
                 min_window_frames: int = 12,
                 max_window_frames: int = 45,
                 energy_threshold: float = 0.08,
                 cooldown_seconds: float = 1.5,
                 global_cooldown_seconds: float = 0.6):
        """
        Args:
            buffer_size: Maximum rolling history of frames (at ~30 fps, 75 frames = 2.5s).
            min_window_frames: Minimum candidate sign duration.
            max_window_frames: Maximum candidate sign duration.
            energy_threshold: Minimum motion energy to classify as active signing vs rest.
            cooldown_seconds: Post-acceptance cooldown to suppress duplicate recognition of the same sign.
            global_cooldown_seconds: Global debounce between any recognized signs.
        """
        self.buffer_size = buffer_size
        self.min_window_frames = min_window_frames
        self.max_window_frames = max_window_frames
        self.energy_threshold = energy_threshold
        self.cooldown_seconds = cooldown_seconds
        self.global_cooldown_seconds = global_cooldown_seconds

        self.frame_buffer: List[np.ndarray] = []
        self.timestamp_buffer: List[float] = []
        self.energy_history: List[float] = []

        self.last_accepted_sign: Optional[str] = None
        self.last_accepted_time: float = 0.0
        self.has_rested_since_last_sign: bool = True
        self.is_signing: bool = False
        self.signing_start_index: int = 0
        self.baseline_noise: float = 0.02

    @property
    def effective_threshold(self) -> float:
        """Dynamically calibrated energy threshold accommodating camera noise."""
        return max(self.energy_threshold, self.baseline_noise * 2.5)

    def add_frame(self, feature_vector: np.ndarray, timestamp: Optional[float] = None) -> float:
        """
        Adds a new normalized feature vector to the rolling buffer and calculates current motion energy.

        Returns:
            current_energy: Motion delta magnitude between consecutive frames.
        """
        now = timestamp if timestamp is not None else time.time()

        # Compute kinetic energy as L2 norm of difference with previous frame
        energy = 0.0
        if self.frame_buffer:
            prev_feat = self.frame_buffer[-1]
            diff = feature_vector - prev_feat
            # Calculate energy primarily on joint positions (indices 0..63 and 68..131)
            hand_diff = np.concatenate([diff[0:63], diff[68:131]])
            energy = float(np.linalg.norm(hand_diff))

        self.frame_buffer.append(feature_vector)
        self.timestamp_buffer.append(now)
        self.energy_history.append(energy)

        # Trim buffer to max size
        if len(self.frame_buffer) > self.buffer_size:
            self.frame_buffer.pop(0)
            self.timestamp_buffer.pop(0)
            self.energy_history.pop(0)

        # Update resting baseline noise (estimated from lower energy quantiles)
        if len(self.energy_history) >= 20:
            sorted_e = sorted(self.energy_history)
            self.baseline_noise = float(sorted_e[int(len(sorted_e) * 0.15)])

        # State transition based on energy
        smoothed_energy = self.get_smoothed_energy(window=3)
        eff_thresh = self.effective_threshold

        if smoothed_energy < eff_thresh * 0.5:
            # Hands entered resting / pause state between gesture strokes
            self.has_rested_since_last_sign = True

        if not self.is_signing and smoothed_energy > eff_thresh:
            self.is_signing = True
            self.signing_start_index = len(self.frame_buffer) - 1
        elif self.is_signing and smoothed_energy < eff_thresh * 0.4:
            # Motion dipped low (gesture culmination boundary)
            self.is_signing = False

        return energy

    def get_smoothed_energy(self, window: int = 3) -> float:
        """
        Returns moving average of recent motion energy.
        """
        if not self.energy_history:
            return 0.0
        recent = self.energy_history[-window:]
        return float(np.mean(recent))

    def get_candidate_window(self) -> Optional[np.ndarray]:
        """
        Extracts the primary candidate temporal window of frames.

        Returns:
            (T, D) array of candidate frames, or None if buffer is insufficient.
        """
        n = len(self.frame_buffer)
        if n < self.min_window_frames:
            return None

        # Take the most recent gesture slice (between min and max frames)
        window_len = min(n, self.max_window_frames)
        candidate = np.array(self.frame_buffer[-window_len:], dtype=np.float32)
        return candidate

    def get_multi_scale_candidates(self) -> List[np.ndarray]:
        """
        Extracts multi-scale candidate windows to capture both rapid and deliberate signing tempos.

        Returns:
            List of (T, D) candidate arrays of various lengths.
        """
        n = len(self.frame_buffer)
        if n < self.min_window_frames:
            return []

        scales = [14, 20, 28, 36, self.max_window_frames]
        valid_windows = []
        for s in scales:
            if self.min_window_frames <= s <= n:
                valid_windows.append(np.array(self.frame_buffer[-s:], dtype=np.float32))

        if not valid_windows:
            valid_windows.append(np.array(self.frame_buffer[-min(n, self.max_window_frames):], dtype=np.float32))

        return valid_windows

    def is_in_cooldown(self, sign_id: str) -> bool:
        """
        Checks if recognition is in duplicate or transition cooldown.
        Prevents repeating the same word without a natural rest/motion transition.
        """
        now = time.time()
        elapsed = now - self.last_accepted_time

        # Global debounce between any accepted signs
        if elapsed < self.global_cooldown_seconds:
            return True

        # Stricter check for the exact same sign
        if self.last_accepted_sign == sign_id:
            # If user has not moved or relaxed their hand into a new stroke, enforce extended lockout
            if not self.has_rested_since_last_sign and elapsed < 3.0:
                return True
            if elapsed < self.cooldown_seconds:
                return True

        return False

    def mark_accepted(self, sign_id: str):
        """
        Marks a sign as accepted, sets cooldown timestamps, and clears the sliding buffer
        so the gesture cannot re-trigger until a new gesture is performed.
        """
        self.last_accepted_sign = sign_id
        self.last_accepted_time = time.time()
        self.has_rested_since_last_sign = False

        # Clear entire frame buffer so previous gesture frames do not persist
        self.frame_buffer.clear()
        self.timestamp_buffer.clear()
        self.energy_history.clear()
        self.is_signing = False

    def clear(self):
        """
        Clears the entire temporal buffer and resets state.
        """
        self.frame_buffer.clear()
        self.timestamp_buffer.clear()
        self.energy_history.clear()
        self.last_accepted_sign = None
        self.last_accepted_time = 0.0
        self.has_rested_since_last_sign = True
        self.is_signing = False
