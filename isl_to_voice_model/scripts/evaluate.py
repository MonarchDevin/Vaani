"""
Signer-Independent ISL Recognition Evaluation Suite.

Evaluates the DTW model on holdout signers (e.g. signer_test_003) and negative noise gestures.
Calculates isolated-sign accuracy, Macro F1, rejection precision/recall, false acceptance rate (FAR),
and inference latency.

Adheres strictly to isl-model-artifacts/testing.md and project-rules.md.
"""

import os
import sys
import json
import time
import argparse
import numpy as np
from typing import Dict, Any, List

# Add parent directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.features import normalizer
from backend.matcher import SignMatcher


def generate_synthetic_noise_gesture(num_frames: int = 25) -> np.ndarray:
    """
    Generates random unmapped hand/arm motion simulating non-sign gestures/scratching.
    Used for measuring UNKNOWN rejection rate and false acceptance rate.
    """
    frames = []
    for f in range(num_frames):
        # Random wandering coordinates
        noise_hand = [{"x": 0.5 + np.random.uniform(-0.15, 0.15),
                       "y": 0.5 + np.random.uniform(-0.15, 0.15),
                       "z": np.random.uniform(-0.05, 0.05)} for _ in range(21)]
        pose = [{"x": 0.5, "y": 0.3, "z": 0.0}] * 33
        frames.append({
            "t": round(f / 30.0, 3),
            "hands": [{"label": "Right", "landmarks": noise_hand}],
            "pose": pose
        })
    return normalizer.normalize_sequence(frames)


def run_signer_independent_benchmark(data_dir: str = None, holdout_signer: str = "signer_test_003") -> Dict[str, Any]:
    """
    Executes a strict signer-independent benchmark evaluation.
    """
    if data_dir is None:
        data_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")

    # 1. Initialize Matcher trained ONLY on non-holdout signers
    eval_matcher = SignMatcher(data_dir=data_dir)
    eval_matcher.load_dataset(exclude_signer=holdout_signer)

    # 2. Collect holdout test samples
    registry_path = os.path.join(data_dir, "registry.json")
    with open(registry_path, "r", encoding="utf-8") as f:
        registry_data = json.load(f)

    test_samples: List[Dict[str, Any]] = []

    for sign_info in registry_data.get("signs", []):
        sign_id = sign_info["sign_id"]
        for ex_path in sign_info.get("examples", []):
            full_path = os.path.join(data_dir, ex_path)
            if not os.path.exists(full_path):
                continue

            with open(full_path, "r", encoding="utf-8") as ef:
                ex_data = json.load(ef)

            if ex_data.get("signer_id") == holdout_signer:
                norm_seq = normalizer.normalize_sequence(ex_data.get("features", []))
                test_samples.append({
                    "true_sign_id": sign_id,
                    "signer_id": holdout_signer,
                    "sequence": norm_seq,
                    "is_noise": False
                })

    # 3. Add negative noise samples for UNKNOWN rejection testing
    num_noise_samples = max(6, len(test_samples) // 3)
    for i in range(num_noise_samples):
        noise_seq = generate_synthetic_noise_gesture()
        test_samples.append({
            "true_sign_id": "UNKNOWN",
            "signer_id": "noise_generator",
            "sequence": noise_seq,
            "is_noise": True
        })

    # 4. Evaluate each test sample
    results = []
    latencies = []
    correct_signs = 0
    total_valid_signs = 0
    true_unknowns = 0
    rejected_unknowns = 0
    false_acceptances = 0

    class_stats: Dict[str, Dict[str, int]] = {}

    for sample in test_samples:
        true_label = sample["true_sign_id"]
        seq = sample["sequence"]

        t0 = time.perf_counter()
        match_out = eval_matcher.match_sequence(seq)
        dt_ms = (time.perf_counter() - t0) * 1000.0
        latencies.append(dt_ms)

        pred_sign = match_out.get("accepted_sign")
        status = match_out.get("status")

        if sample["is_noise"]:
            true_unknowns += 1
            if status in ["UNKNOWN", "POOR_INPUT", "AMBIGUOUS"] or pred_sign is None:
                rejected_unknowns += 1
            else:
                false_acceptances += 1
        else:
            total_valid_signs += 1
            if true_label not in class_stats:
                class_stats[true_label] = {"tp": 0, "fp": 0, "fn": 0}

            if pred_sign == true_label:
                correct_signs += 1
                class_stats[true_label]["tp"] += 1
            else:
                class_stats[true_label]["fn"] += 1
                if pred_sign and pred_sign in class_stats:
                    class_stats[pred_sign]["fp"] += 1

        results.append({
            "true_label": true_label,
            "pred_label": pred_sign if pred_sign else "UNKNOWN",
            "status": status,
            "confidence": match_out.get("confidence_score", 0.0),
            "distance": match_out.get("best_distance", 999.0),
            "latency_ms": round(dt_ms, 2)
        })

    # 5. Compute aggregate metrics
    sign_accuracy = (correct_signs / total_valid_signs) * 100.0 if total_valid_signs > 0 else 0.0
    unknown_rejection_rate = (rejected_unknowns / true_unknowns) * 100.0 if true_unknowns > 0 else 0.0
    false_acceptance_rate = (false_acceptances / true_unknowns) * 100.0 if true_unknowns > 0 else 0.0
    avg_latency = float(np.mean(latencies)) if latencies else 0.0

    # Macro F1
    f1_scores = []
    for cid, st in class_stats.items():
        tp, fp, fn = st["tp"], st["fp"], st["fn"]
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec) / (prec + rec) if (prec + rec) > 0 else 0.0
        f1_scores.append(f1)

    macro_f1 = float(np.mean(f1_scores)) if f1_scores else 0.0

    report = {
        "benchmark_timestamp": time.strftime("%Y-%m-%d %H:%M:%SZ", time.gmtime()),
        "holdout_signer": holdout_signer,
        "total_test_samples": len(test_samples),
        "valid_sign_samples": total_valid_signs,
        "noise_samples": true_unknowns,
        "isolated_sign_accuracy_pct": round(sign_accuracy, 2),
        "macro_f1_score": round(macro_f1, 4),
        "unknown_rejection_rate_pct": round(unknown_rejection_rate, 2),
        "false_acceptance_rate_pct": round(false_acceptance_rate, 2),
        "mean_latency_ms": round(avg_latency, 2),
        "class_breakdown": class_stats,
        "detailed_results": results
    }

    return report


def run_loso_cross_validation(data_dir: str = None) -> Dict[str, Any]:
    """
    Executes a Leave-One-Signer-Out Cross-Validation (LOSO-CV) across all signers in the dataset.
    """
    if data_dir is None:
        data_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")

    registry_path = os.path.join(data_dir, "registry.json")
    with open(registry_path, "r", encoding="utf-8") as f:
        registry_data = json.load(f)

    # Discover all signers
    all_signers = set()
    for sign_info in registry_data.get("signs", []):
        for ex_path in sign_info.get("examples", []):
            full_path = os.path.join(data_dir, ex_path)
            if os.path.exists(full_path):
                with open(full_path, "r", encoding="utf-8") as ef:
                    ex_data = json.load(ef)
                    s_id = ex_data.get("signer_id")
                    if s_id:
                        all_signers.add(s_id)

    signers_list = sorted(list(all_signers))
    if not signers_list:
        raise ValueError("No valid signer examples found in dataset.")

    fold_reports = []
    accuracies = []
    f1s = []
    rejections = []
    fars = []
    latencies = []

    aggregated_class_stats: Dict[str, Dict[str, int]] = {}

    for signer in signers_list:
        rep = run_signer_independent_benchmark(data_dir=data_dir, holdout_signer=signer)
        fold_reports.append(rep)
        accuracies.append(rep["isolated_sign_accuracy_pct"])
        f1s.append(rep["macro_f1_score"])
        rejections.append(rep["unknown_rejection_rate_pct"])
        fars.append(rep["false_acceptance_rate_pct"])
        latencies.append(rep["mean_latency_ms"])

        for cid, stats in rep.get("class_breakdown", {}).items():
            if cid not in aggregated_class_stats:
                aggregated_class_stats[cid] = {"tp": 0, "fp": 0, "fn": 0}
            aggregated_class_stats[cid]["tp"] += stats["tp"]
            aggregated_class_stats[cid]["fp"] += stats["fp"]
            aggregated_class_stats[cid]["fn"] += stats["fn"]

    loso_report = {
        "benchmark_timestamp": time.strftime("%Y-%m-%d %H:%M:%SZ", time.gmtime()),
        "evaluation_type": "Leave-One-Signer-Out Cross-Validation (LOSO-CV)",
        "total_signers": len(signers_list),
        "signers_evaluated": signers_list,
        "mean_isolated_sign_accuracy_pct": round(float(np.mean(accuracies)), 2),
        "mean_macro_f1_score": round(float(np.mean(f1s)), 4),
        "mean_unknown_rejection_rate_pct": round(float(np.mean(rejections)), 2),
        "mean_false_acceptance_rate_pct": round(float(np.mean(fars)), 2),
        "mean_match_latency_ms": round(float(np.mean(latencies)), 2),
        "aggregated_class_breakdown": aggregated_class_stats,
        "fold_reports": fold_reports
    }

    return loso_report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Signer-Independent ISL Model Evaluator")
    parser.add_argument("--holdout", default="signer_test_003", help="Signer ID to hold out for testing")
    parser.add_argument("--loso", action="store_true", help="Run full Leave-One-Signer-Out Cross-Validation")
    parser.add_argument("--validate-only", action="store_true", help="Only validate dataset schema")
    args = parser.parse_args()

    if args.loso:
        print("Running Leave-One-Signer-Out Cross-Validation (LOSO-CV)...")
        loso_rep = run_loso_cross_validation()
        print("\n=======================================================")
        print("     ISL LEAVE-ONE-SIGNER-OUT CROSS-VALIDATION (LOSO)   ")
        print("=======================================================")
        print(f"Total Signers Evaluated     : {loso_rep['total_signers']} ({', '.join(loso_rep['signers_evaluated'])})")
        print(f"Mean Isolated Sign Accuracy : {loso_rep['mean_isolated_sign_accuracy_pct']}%")
        print(f"Mean Macro F1 Score         : {loso_rep['mean_macro_f1_score']}")
        print(f"Mean UNKNOWN Rejection Rate : {loso_rep['mean_unknown_rejection_rate_pct']}%")
        print(f"Mean False Acceptance (FAR) : {loso_rep['mean_false_acceptance_rate_pct']}%")
        print(f"Mean Match Latency          : {loso_rep['mean_match_latency_ms']} ms")
        print("=======================================================\n")
    else:
        print(f"Running Signer-Independent Benchmark (Holdout Signer: {args.holdout})...")
        rep = run_signer_independent_benchmark(holdout_signer=args.holdout)

        print("\n=======================================================")
        print("        ISL MODEL EVALUATION BENCHMARK REPORT          ")
        print("=======================================================")
        print(f"Holdout Test Signer         : {rep['holdout_signer']}")
        print(f"Total Test Samples          : {rep['total_test_samples']} ({rep['valid_sign_samples']} signs, {rep['noise_samples']} noise)")
        print(f"Isolated Sign Accuracy      : {rep['isolated_sign_accuracy_pct']}%")
        print(f"Macro F1 Score              : {rep['macro_f1_score']}")
        print(f"UNKNOWN Rejection Rate      : {rep['unknown_rejection_rate_pct']}%")
        print(f"False Acceptance Rate (FAR) : {rep['false_acceptance_rate_pct']}%")
        print(f"Mean Match Latency          : {rep['mean_latency_ms']} ms")
        print("=======================================================\n")
