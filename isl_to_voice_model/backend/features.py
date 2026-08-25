"""
Feature Extraction and Normalization Module for ISL Landmarks.

Converts raw camera/MediaPipe 3D landmark coordinates into scale-, position-,
and camera-invariant normalized geometric feature vectors.

Adheres strictly to the specification in isl-model-artifacts/recognition.md
and isl-model-artifacts/data-schema.md.
"""

from typing import Dict, List, Any, Optional, Tuple
import numpy as np


class LandmarkNormalizer:
    """
    Normalizes hand, pose, and face landmarks into invariant feature vectors.
    """

    HAND_LANDMARK_COUNT = 21
    POSE_LANDMARK_COUNT = 33

    # Hand landmark indices for reference
    WRIST = 0
    THUMB_CMC = 1
    THUMB_MCP = 2
    THUMB_IP = 3
    THUMB_TIP = 4
    INDEX_MCP = 5
    INDEX_PIP = 6
    INDEX_DIP = 7
    INDEX_TIP = 8
    MIDDLE_MCP = 9
    MIDDLE_PIP = 10
    MIDDLE_DIP = 11
    MIDDLE_TIP = 12
    RING_MCP = 13
    RING_PIP = 14
    RING_DIP = 15
    RING_TIP = 16
    PINKY_MCP = 17
    PINKY_PIP = 18
    PINKY_DIP = 19
    PINKY_TIP = 20

    # Pose landmark indices
    NOSE = 0
    LEFT_SHOULDER = 11
    RIGHT_SHOULDER = 12
    LEFT_ELBOW = 13
    RIGHT_ELBOW = 14
    LEFT_WRIST = 15
    RIGHT_WRIST = 16

    def __init__(self):
        pass

    @staticmethod
    def _extract_hand_points(hand_landmarks: Optional[List[Dict[str, float]]]) -> Optional[np.ndarray]:
        """
        Converts a list of 21 landmark dicts ({'x':..., 'y':..., 'z':...}) to an (N, 3) numpy array.
        """
        if not hand_landmarks or len(hand_landmarks) < 21:
            return None
        pts = np.zeros((21, 3), dtype=np.float32)
        for i in range(21):
            lm = hand_landmarks[i]
            pts[i, 0] = lm.get('x', 0.0)
            pts[i, 1] = lm.get('y', 0.0)
            pts[i, 2] = lm.get('z', 0.0)
        return pts

    @staticmethod
    def _extract_pose_points(pose_landmarks: Optional[List[Dict[str, float]]]) -> Optional[np.ndarray]:
        """
        Converts pose landmarks to numpy array.
        """
        if not pose_landmarks or len(pose_landmarks) < 17:
            return None
        n = min(len(pose_landmarks), 33)
        pts = np.zeros((n, 3), dtype=np.float32)
        for i in range(n):
            lm = pose_landmarks[i]
            pts[i, 0] = lm.get('x', 0.0)
            pts[i, 1] = lm.get('y', 0.0)
            pts[i, 2] = lm.get('z', 0.0)
        return pts

    def normalize_single_hand(self, hand_pts: np.ndarray) -> Tuple[np.ndarray, float, np.ndarray]:
        """
        Normalizes a single hand:
        1. Translates wrist to (0, 0, 0).
        2. Computes scale reference (distance between wrist [0] and middle MCP [9]).
        3. Scales all joint coordinates so hand size is normalized to 1.0.
        4. Computes 3D palm normal vector (cross product of wrist->index MCP and wrist->pinky MCP).

        Returns:
            normalized_pts: (21, 3) array
            scale: float scale factor
            palm_normal: (3,) unit vector
        """
        wrist = hand_pts[self.WRIST]
        centered = hand_pts - wrist

        # Hand scale reference: wrist to middle finger MCP
        scale = float(np.linalg.norm(centered[self.MIDDLE_MCP]))
        if scale < 1e-4:
            scale = 1.0

        normalized_pts = centered / scale

        # Palm normal vector: cross product of vector to index_mcp and vector to pinky_mcp
        v_index = centered[self.INDEX_MCP]
        v_pinky = centered[self.PINKY_MCP]
        normal = np.cross(v_index, v_pinky)
        norm_len = np.linalg.norm(normal)
        if norm_len > 1e-5:
            palm_normal = normal / norm_len
        else:
            palm_normal = np.array([0.0, 0.0, 1.0], dtype=np.float32)

        return normalized_pts, scale, palm_normal

    def extract_frame_features(self, frame_data: Dict[str, Any]) -> np.ndarray:
        """
        Extracts a fixed-dimension invariant feature vector for a single time frame.

        Feature Vector composition (total dimension = 147):
        - Left hand joints (21 * 3 = 63 values, normalized & wrist-centered)
        - Left hand palm normal (3 values)
        - Left hand presence & scale (2 values)
        - Right hand joints (21 * 3 = 63 values, normalized & wrist-centered)
        - Right hand palm normal (3 values)
        - Right hand presence & scale (2 values)
        - Inter-hand relative vector & distance (4 values: dx, dy, dz, dist)
        - Hand-to-body relative anchors (Left/Right wrist relative to shoulder center / nose: 7 values)
        Total = 68 + 68 + 4 + 7 = 147.
        """
        hands = frame_data.get('hands', [])
        pose = frame_data.get('pose', [])

        left_pts = None
        right_pts = None

        # Parse hands data (assign strictly by label if present)
        if isinstance(hands, list):
            for idx, h in enumerate(hands):
                if isinstance(h, dict):
                    label = h.get('label', '').lower()
                    lms = h.get('landmarks', [])
                elif isinstance(h, list):
                    label = 'right' if idx == 0 else 'left'
                    lms = h
                else:
                    label = ''
                    lms = []
                pts = self._extract_hand_points(lms)
                if pts is not None:
                    if 'left' in label:
                        left_pts = pts
                    elif 'right' in label:
                        right_pts = pts
                    elif left_pts is None:
                        left_pts = pts
                    elif right_pts is None:
                        right_pts = pts
        elif isinstance(hands, dict):
            left_pts = self._extract_hand_points(hands.get('left'))
            right_pts = self._extract_hand_points(hands.get('right'))

        pose_pts = self._extract_pose_points(pose)

        features = []

        # Left hand processing (68 floats)
        if left_pts is not None:
            norm_l, scale_l, norm_vec_l = self.normalize_single_hand(left_pts)
            features.extend(norm_l.flatten().tolist())  # 63
            features.extend(norm_vec_l.tolist())        # 3
            features.extend([1.0, float(scale_l)])      # 2 (present=1.0, scale)
        else:
            features.extend([0.0] * 63)
            features.extend([0.0, 0.0, 1.0])
            features.extend([0.0, 0.0])

        # Right hand processing (68 floats)
        if right_pts is not None:
            norm_r, scale_r, norm_vec_r = self.normalize_single_hand(right_pts)
            features.extend(norm_r.flatten().tolist())  # 63
            features.extend(norm_vec_r.tolist())        # 3
            features.extend([1.0, float(scale_r)])      # 2 (present=1.0, scale)
        else:
            features.extend([0.0] * 63)
            features.extend([0.0, 0.0, 1.0])
            features.extend([0.0, 0.0])

        # Inter-hand relationship (4 floats)
        if left_pts is not None and right_pts is not None:
            inter_vec = right_pts[self.WRIST] - left_pts[self.WRIST]
            inter_dist = float(np.linalg.norm(inter_vec))
            ref_scale = max(0.01, float(scale_l if left_pts is not None else 1.0))
            norm_inter = (inter_vec / ref_scale).tolist()
            features.extend(norm_inter)                 # 3
            features.append(inter_dist / ref_scale)     # 1
        else:
            features.extend([0.0, 0.0, 0.0, 0.0])       # 4

        # Pose & Body anchor relationships (7 floats)
        if pose_pts is not None and len(pose_pts) > 12:
            left_shoulder = pose_pts[self.LEFT_SHOULDER]
            right_shoulder = pose_pts[self.RIGHT_SHOULDER]
            shoulder_mid = (left_shoulder + right_shoulder) * 0.5
            shoulder_width = max(0.05, float(np.linalg.norm(right_shoulder - left_shoulder)))

            if left_pts is not None:
                rel_l_wrist = (left_pts[self.WRIST] - shoulder_mid) / shoulder_width
                features.extend(rel_l_wrist.tolist())   # 3
            else:
                features.extend([0.0, 0.0, 0.0])

            if right_pts is not None:
                rel_r_wrist = (right_pts[self.WRIST] - shoulder_mid) / shoulder_width
                features.extend(rel_r_wrist.tolist())   # 3
            else:
                features.extend([0.0, 0.0, 0.0])

            features.append(shoulder_width)             # 1
        else:
            features.extend([0.0] * 7)

        return np.array(features, dtype=np.float32)

    def normalize_sequence(self, feature_list: List[Dict[str, Any]], trim_idle: bool = True) -> np.ndarray:
        """
        Normalizes a list of time-series frame dicts into an (T, D) numpy array.
        Optionally trims leading and trailing frames where no hands are detected.
        """
        if not feature_list:
            return np.zeros((0, 147), dtype=np.float32)

        frames = feature_list
        if trim_idle and len(feature_list) > 6:
            has_hands = [bool(f.get('hands') and len(f['hands']) > 0) for f in feature_list]
            if any(has_hands):
                first_idx = has_hands.index(True)
                last_idx = len(has_hands) - 1 - has_hands[::-1].index(True)
                start = max(0, first_idx - 1)
                end = min(len(feature_list), last_idx + 2)
                frames = feature_list[start:end]

        seq = [self.extract_frame_features(f) for f in frames]
        return np.array(seq, dtype=np.float32)


# Global default normalizer instance
normalizer = LandmarkNormalizer()
