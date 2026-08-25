"""
ISL Pattern Matcher and Sign Classifier.

Loads reference sign patterns from local dataset, computes multi-reference DTW distances,
ranks candidates, and applies calibrated rejection thresholds (producing UNKNOWN when appropriate).

Adheres strictly to isl-model-artifacts/recognition.md and project-rules.md.
"""

import os
import json
from typing import List, Dict, Any, Optional, Tuple
import numpy as np

from .features import normalizer
from .dtw_engine import dtw_engine


class SignMatcher:
    """
    Pattern Matcher utilizing Dynamic Time Warping across multi-signer reference templates.
    """

    # Calibrated thresholds based on normalized feature geometry for real-world camera signing
    HIGH_CONFIDENCE_THRESHOLD = 4.2
    REJECTION_THRESHOLD = 7.5
    AMBIGUITY_MARGIN = 0.5

    def __init__(self, data_dir: Optional[str] = None):
        if data_dir is None:
            data_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
        self.data_dir = data_dir
        self.registry: Dict[str, Dict[str, Any]] = {}
        self.reference_patterns: Dict[str, List[Dict[str, Any]]] = {}
        self.load_dataset()

    def load_dataset(self, exclude_signer: Optional[str] = None):
        """
        Loads all signs and reference example sequences from the data directory.
        Dynamically scans data/signs/ and synchronizes registry.json.

        Args:
            exclude_signer: Optional signer ID to exclude (used for holdout testing).
        """
        self.registry.clear()
        self.reference_patterns.clear()

        signs_dir = os.path.join(self.data_dir, "signs")

        discovered_signs: Dict[str, Dict[str, Any]] = {}

        # 1. First scan data/signs/ directory for all sign folders
        if os.path.exists(signs_dir):
            for sign_folder_name in os.listdir(signs_dir):
                sign_folder_path = os.path.join(signs_dir, sign_folder_name)
                if not os.path.isdir(sign_folder_path):
                    continue

                meta_path = os.path.join(sign_folder_path, "metadata.json")
                examples_dir = os.path.join(sign_folder_path, "examples")

                meta_info = {}
                if os.path.exists(meta_path):
                    try:
                        with open(meta_path, "r", encoding="utf-8") as mf:
                            meta_info = json.load(mf)
                    except Exception as e:
                        print(f"Error reading {meta_path}: {e}")

                sign_id = meta_info.get("sign_id", sign_folder_name.upper())
                display_name = meta_info.get("display_name", sign_id.replace("_", " ").title())
                spoken_phrase = meta_info.get("spoken_phrase", display_name)

                # Collect all example json files in examples/
                example_files = []
                if os.path.exists(examples_dir):
                    for ef in sorted(os.listdir(examples_dir)):
                        if ef.endswith(".json"):
                            example_files.append(f"signs/{sign_folder_name}/examples/{ef}")

                discovered_signs[sign_id] = {
                    "sign_id": sign_id,
                    "display_name": display_name,
                    "spoken_phrase": spoken_phrase,
                    "examples": example_files,
                    "notes": meta_info.get("notes", "ISL dataset sign")
                }

        # 3. Load all patterns into memory
        for sign_id, sign_info in discovered_signs.items():
            self.registry[sign_id] = sign_info
            self.reference_patterns[sign_id] = []

            for ex_rel_path in sign_info.get("examples", []):
                full_path = os.path.join(self.data_dir, ex_rel_path)
                if not os.path.exists(full_path):
                    continue

                try:
                    with open(full_path, "r", encoding="utf-8") as ef:
                        ex_data = json.load(ef)

                    signer_id = ex_data.get("signer_id", "unknown")
                    if exclude_signer and signer_id == exclude_signer:
                        continue

                    # Pre-normalize reference feature sequence into (T, D) array
                    feat_frames = ex_data.get("features", [])
                    norm_seq = normalizer.normalize_sequence(feat_frames)

                    if len(norm_seq) > 0:
                        self.reference_patterns[sign_id].append({
                            "signer_id": signer_id,
                            "fps": ex_data.get("fps", 30),
                            "norm_sequence": norm_seq,
                            "raw_frames_count": len(feat_frames)
                        })
                except Exception as e:
                    print(f"Error loading {full_path}: {e}")

        # 4. Synchronize registry.json
        self.save_registry()

        total_patterns = sum(len(v) for v in self.reference_patterns.values())
        print(f"Loaded {len(self.reference_patterns)} signs with {total_patterns} reference examples.")

    def save_registry(self):
        """Persists current registry state to data/registry.json."""
        registry_path = os.path.join(self.data_dir, "registry.json")
        try:
            reg_content = {
                "schema_version": 1,
                "total_signs": len(self.registry),
                "signs": list(self.registry.values())
            }
            with open(registry_path, "w", encoding="utf-8") as f:
                json.dump(reg_content, f, indent=2)
        except Exception as e:
            print(f"Could not persist registry.json: {e}")

    def add_example(self, sign_id: str, signer_id: str, raw_features: List[Dict[str, Any]], meta_info: Optional[Dict[str, Any]] = None, rel_path: Optional[str] = None):
        """
        Incrementally registers a single new gesture recording in-memory (<5ms)
        without reloading or re-normalizing the rest of the dataset.
        """
        sign_id = sign_id.upper().strip()

        # 1. Normalize ONLY the new sequence
        norm_seq = normalizer.normalize_sequence(raw_features)
        if len(norm_seq) == 0:
            return

        if sign_id not in self.reference_patterns:
            self.reference_patterns[sign_id] = []

        self.reference_patterns[sign_id].append({
            "signer_id": signer_id,
            "fps": 30,
            "norm_sequence": norm_seq,
            "raw_frames_count": len(raw_features)
        })

        # 2. Update registry entry
        if sign_id not in self.registry:
            display_name = meta_info.get("display_name") if meta_info else sign_id.replace("_", " ").title()
            spoken_phrase = meta_info.get("spoken_phrase") if meta_info else display_name
            self.registry[sign_id] = {
                "sign_id": sign_id,
                "display_name": display_name,
                "language": meta_info.get("language", "ISL") if meta_info else "ISL",
                "version": 1,
                "notes": meta_info.get("notes", "Custom recorded sign") if meta_info else "Custom recorded sign",
                "spoken_phrase": spoken_phrase,
                "metadata_path": f"signs/{sign_id.lower()}/metadata.json",
                "examples": []
            }
        elif meta_info:
            self.registry[sign_id].update({
                "display_name": meta_info.get("display_name", self.registry[sign_id]["display_name"]),
                "spoken_phrase": meta_info.get("spoken_phrase", self.registry[sign_id]["spoken_phrase"]),
                "notes": meta_info.get("notes", self.registry[sign_id]["notes"])
            })

        if rel_path and rel_path not in self.registry[sign_id]["examples"]:
            self.registry[sign_id]["examples"].append(rel_path)

        # 3. Synchronize registry JSON
        self.save_registry()

    def update_sign_metadata(self, sign_id: str, meta: Dict[str, Any]):
        """Updates sign metadata in memory and registry.json without re-normalizing patterns."""
        sign_id = sign_id.upper().strip()
        if sign_id in self.registry:
            if "display_name" in meta and meta["display_name"]:
                self.registry[sign_id]["display_name"] = meta["display_name"]
            if "spoken_phrase" in meta and meta["spoken_phrase"]:
                self.registry[sign_id]["spoken_phrase"] = meta["spoken_phrase"]
            if "notes" in meta:
                self.registry[sign_id]["notes"] = meta["notes"]
            self.save_registry()

    def remove_sign(self, sign_id: str):
        """Removes a sign from memory and synchronizes registry.json."""
        sign_id = sign_id.upper().strip()
        self.registry.pop(sign_id, None)
        self.reference_patterns.pop(sign_id, None)
        self.save_registry()

    def match_sequence(self, candidate_seq: np.ndarray) -> Dict[str, Any]:
        """
        Compares a candidate normalized sequence against all reference templates.

        Returns a dictionary containing:
            - status: 'HIGH_CONFIDENCE', 'MEDIUM_CONFIDENCE', 'UNKNOWN', 'AMBIGUOUS', or 'POOR_INPUT'
            - accepted_sign: sign_id or None
            - confidence_score: float (0.0 to 1.0)
            - top_candidates: list of top ranked candidates with distances
        """
        if candidate_seq is None or len(candidate_seq) < 5:
            return {
                "status": "POOR_INPUT",
                "accepted_sign": None,
                "confidence_score": 0.0,
                "message": "Candidate sequence too short or missing landmarks.",
                "top_candidates": []
            }

        cand_arr = np.array(candidate_seq, dtype=np.float32)
        cand_len = len(cand_arr)

        # Handedness-swapped candidate (swaps left slot [0:68] and right slot [68:136])
        cand_swapped = cand_arr.copy()
        cand_swapped[:, 0:68] = cand_arr[:, 68:136]
        cand_swapped[:, 68:136] = cand_arr[:, 0:68]

        scores_by_sign: List[Dict[str, Any]] = []

        for sign_id, examples in self.reference_patterns.items():
            if not examples:
                continue

            distances = []

            for ex in examples:
                ref_seq = ex["norm_sequence"]
                ref_len = len(ref_seq)

                # Skip extreme temporal scale mismatches (> 3.0x or < 0.33x)
                if ref_len > 0 and (cand_len / ref_len > 3.0 or cand_len / ref_len < 0.33):
                    continue

                d1, _ = dtw_engine.compute_distance(cand_arr, ref_seq)
                d2, _ = dtw_engine.compute_distance(cand_swapped, ref_seq)
                norm_dist = min(d1, d2)
                if not np.isinf(norm_dist):
                    distances.append(norm_dist)

            if distances:
                # Nearest neighbor distance (minimum DTW cost)
                min_dist = float(np.min(distances))
                if min_dist < 0.5:
                    robust_score = min_dist
                else:
                    avg_top2 = float(np.mean(sorted(distances)[:2])) if len(distances) >= 2 else min_dist
                    robust_score = 0.8 * min_dist + 0.2 * avg_top2

                # Normalized similarity percentage: 1.0 at dist 0, 0.0 at REJECTION_THRESHOLD
                similarity = max(0.0, min(1.0, 1.0 - (robust_score / self.REJECTION_THRESHOLD)))

                meta = self.registry.get(sign_id, {})
                scores_by_sign.append({
                    "sign_id": sign_id,
                    "display_name": meta.get("display_name", sign_id),
                    "spoken_phrase": meta.get("spoken_phrase", sign_id),
                    "distance": round(robust_score, 4),
                    "min_distance": round(min_dist, 4),
                    "similarity": round(similarity, 4)
                })

        if not scores_by_sign:
            return {
                "status": "UNKNOWN",
                "accepted_sign": None,
                "confidence_score": 0.0,
                "message": "No reference patterns loaded.",
                "top_candidates": []
            }

        # Sort by distance ascending (lowest DTW distance first)
        scores_by_sign.sort(key=lambda x: x["distance"])
        top_candidates = scores_by_sign[:5]

        best = top_candidates[0]
        best_dist = best["distance"]

        # Confidence calibration
        confidence = float(max(0.0, min(1.0, 1.0 - (best_dist / self.REJECTION_THRESHOLD))))

        # Rejection & ambiguity checks
        if best_dist > self.REJECTION_THRESHOLD:
            status = "UNKNOWN"
            accepted_sign = None
        elif len(top_candidates) > 1 and (top_candidates[1]["distance"] - best_dist) < self.AMBIGUITY_MARGIN and best_dist > self.HIGH_CONFIDENCE_THRESHOLD:
            status = "AMBIGUOUS"
            accepted_sign = None
        elif best_dist <= self.HIGH_CONFIDENCE_THRESHOLD:
            status = "HIGH_CONFIDENCE"
            accepted_sign = best["sign_id"]
        else:
            status = "MEDIUM_CONFIDENCE"
            accepted_sign = best["sign_id"]

        return {
            "status": status,
            "accepted_sign": accepted_sign,
            "display_name": best["display_name"] if accepted_sign else None,
            "spoken_phrase": best["spoken_phrase"] if accepted_sign else None,
            "confidence_score": round(confidence, 4),
            "best_distance": round(best_dist, 4),
            "top_candidates": top_candidates
        }


# Global SignMatcher instance
matcher = SignMatcher()
