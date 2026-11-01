"""
FaceFind Evaluation Runner CLI (Day 36 / Week 6 / C-ML-01 & C-ML-02)
Evaluates face matching performance, computes precision/recall curves,
and analyzes accuracy by photographic condition.

Usage:
    python scripts/run_evaluation.py [--generate] [--dataset PATH] [--auto-thresh 0.50] [--review-thresh 0.35]
"""
import sys
import os
import argparse

# Add apps/worker to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "apps", "worker")))

from app.evaluation.schema import BenchmarkDataset, PairType, Difficulty
from app.evaluation.generator import BenchmarkDatasetGenerator
from app.evaluation.loader import GroundTruthLoader
from app.evaluation.metrics import BenchmarkMetricsCalculator


def main():
    parser = argparse.ArgumentParser(description="FaceFind Face Recognition Evaluation & Calibration CLI")
    parser.add_argument("--generate", action="store_true", help="Generate fresh synthetic benchmark dataset")
    parser.add_argument("--dataset", type=str, default=None, help="Path to JSON dataset to load")
    parser.add_argument("--subjects", type=int, default=30, help="Number of subjects for synthetic dataset")
    parser.add_argument("--photos-per-subject", type=int, default=6, help="Photos per subject")
    parser.add_argument("--auto-thresh", type=float, default=0.50, help="Auto-accept threshold")
    parser.add_argument("--review-thresh", type=float, default=0.35, help="Review band lower threshold")
    parser.add_argument("--export-dir", type=str, default="data/benchmark", help="Directory to export benchmark assets")

    args = parser.parse_args()

    print("=" * 70)
    print("FaceFind Precision/Recall Benchmark & Threshold Calibration Engine")
    print("=" * 70)

    dataset: BenchmarkDataset

    if args.dataset and os.path.exists(args.dataset):
        print(f"Loading existing benchmark dataset from: {args.dataset}")
        dataset = GroundTruthLoader.load_from_json(args.dataset)
    else:
        print(f"Generating calibrated benchmark dataset ({args.subjects} subjects, ~{args.photos_per_subject} photos/subject)...")
        gen = BenchmarkDatasetGenerator(seed=42)
        dataset = gen.generate_benchmark_dataset(
            num_subjects=args.subjects,
            photos_per_subject=args.photos_per_subject,
            negative_pairs_multiplier=1.8,
            include_lookalikes=True
        )

        if args.export_dir:
            json_path = os.path.join(args.export_dir, "ground_truth_benchmark.json")
            csv_path = os.path.join(args.export_dir, "ground_truth.csv")
            GroundTruthLoader.save_to_json(dataset, json_path)
            GroundTruthLoader.save_pairs_to_csv(dataset.pairs, csv_path)
            print(f"Exported benchmark dataset to:\n  - JSON: {json_path}\n  - CSV:  {csv_path}")

    stats = dataset.get_stats()
    print("\nDataset Summary:")
    print(f"  - Total Subjects:       {stats['total_subjects']}")
    print(f"  - Total Photos:         {stats['total_photos']}")
    print(f"  - Total Evaluated Faces:{stats['total_faces']}")
    print(f"  - Total Comparison Pairs:{stats['total_pairs']}")
    print(f"  - Positive Pairs:       {stats['positive_pairs']}")
    print(f"  - Negative Pairs:       {stats['negative_pairs']}")
    print(f"  - Pose Distribution:    {stats['pose_distribution']}")
    print(f"  - Lighting Distribution:{stats['lighting_distribution']}")

    # 1. ADR-005 Two-Threshold System Analysis
    print("\n" + "-" * 70)
    print(f"ADR-005 Two-Threshold System Evaluation (Auto >= {args.auto_thresh}, Review [{args.review_thresh}, {args.auto_thresh}))")
    print("-" * 70)
    two_thresh = BenchmarkMetricsCalculator.evaluate_two_threshold_system(
        pairs=dataset.pairs,
        auto_threshold=args.auto_thresh,
        review_threshold=args.review_thresh
    )

    print(f"  Auto-Accept Gallery Stream:")
    print(f"    - True Positives:     {two_thresh.auto_tp}")
    print(f"    - False Positives:    {two_thresh.auto_fp} (CRITICAL: false guest matches)")
    print(f"    - Auto-Accept Precision: {two_thresh.auto_precision * 100:.2f}%")
    print(f"    - Auto-Accept Recall:    {two_thresh.auto_recall * 100:.2f}%")
    print(f"  Photographer Review Queue:")
    print(f"    - Total Queue Volume: {two_thresh.review_total} ({two_thresh.review_rate * 100:.2f}% of comparisons)")
    print(f"    - True Positives:     {two_thresh.review_tp}")
    print(f"    - False Positives:    {two_thresh.review_fp}")
    print(f"  Below Review Threshold (Discarded):")
    print(f"    - True Negatives:     {two_thresh.discarded_tn}")
    print(f"    - False Negatives:    {two_thresh.discarded_fn}")

    # 2. C-ML-02 Precision Target Threshold Sweep
    print("\n" + "-" * 70)
    print("Precision / Recall Curve (Threshold Sweep 0.25 to 0.75):")
    print("-" * 70)
    print(f"{'Threshold':<11} | {'Precision':<10} | {'Recall':<10} | {'F1':<8} | {'FAR (FPR)':<10} | {'FRR (FNR)':<10}")
    print("-" * 70)

    sweep_pts = BenchmarkMetricsCalculator.sweep_thresholds(
        pairs=dataset.pairs,
        start=0.25,
        stop=0.75,
        step=0.05
    )
    for pt in sweep_pts:
        print(f"{pt.threshold:<11.2f} | {pt.precision * 100:<9.2f}% | {pt.recall * 100:<9.2f}% | {pt.f1:<8.4f} | {pt.far:<10.5f} | {pt.frr:<10.5f}")

    # Target Precision Search per C-ML-02
    target_prec = 0.98
    target_pt = BenchmarkMetricsCalculator.find_threshold_for_target_precision(
        pairs=dataset.pairs,
        target_precision=target_prec
    )
    if target_pt:
        print(f"\nC-ML-02 Optimal Threshold for >= {target_prec * 100:.1f}% Precision:")
        print(f"  -> Recommended Auto-Accept Threshold: {target_pt.threshold:.3f}")
        print(f"  -> Achieved Precision: {target_pt.precision * 100:.2f}%")
        print(f"  -> Achieved Recall:    {target_pt.recall * 100:.2f}%\n")

    # 3. Stratified Breakdown by Condition
    print("-" * 70)
    print("Condition-Stratified Breakdown (at threshold = 0.50):")
    print("-" * 70)
    breakdown = BenchmarkMetricsCalculator.breakdown_by_condition(dataset.pairs, threshold=0.50)
    for cond, data in sorted(breakdown.items()):
        print(f"  [{cond:<28}] Pairs: {data['pair_count']:<4} | Prec: {data['precision'] * 100:>6.2f}% | Rec: {data['recall'] * 100:>6.2f}% | F1: {data['f1']:.4f}")

    print("=" * 70)
    print("Evaluation completed successfully.")
    print("=" * 70)


if __name__ == "__main__":
    main()
