"""
FaceFind Evaluation Runner CLI (Day 36 / Week 6 / C-ML-01 & C-ML-02)
Evaluates face matching performance, computes precision/recall curves,
and analyzes accuracy by photographic condition.

Usage:
    python scripts/run_evaluation.py [--generate] [--dataset PATH] [--auto-thresh 0.50] [--review-thresh 0.35]
"""
import sys
import os
import json
import argparse

# Add apps/worker to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "apps", "worker")))

from app.evaluation.schema import BenchmarkDataset, PairType, Difficulty
from app.evaluation.generator import BenchmarkDatasetGenerator
from app.evaluation.loader import GroundTruthLoader
from app.evaluation.metrics import BenchmarkMetricsCalculator
from app.evaluation.calibration import CalibrationEngine, CalibrationProfile
from app.evaluation.ablation import AblationEngine, AblationStudyResult
from app.evaluation.robustness import RobustnessEngine, RobustnessAnalysisResult


def main():
    parser = argparse.ArgumentParser(description="FaceFind Face Recognition Evaluation & Calibration CLI")
    parser.add_argument("--generate", action="store_true", help="Generate fresh synthetic benchmark dataset")
    parser.add_argument("--calibrate", action="store_true", help="Run full calibration and generate docs/evaluation.md")
    parser.add_argument("--ablation", action="store_true", help="Run strategy ablation study and append to docs/evaluation.md")
    parser.add_argument("--robustness", action="store_true", help="Run condition robustness and demographic disparity analysis (Day 39)")
    parser.add_argument("--dataset", type=str, default=None, help="Path to JSON dataset to load")
    parser.add_argument("--subjects", type=int, default=30, help="Number of subjects for synthetic dataset")
    parser.add_argument("--photos-per-subject", type=int, default=12, help="Photos per subject")
    parser.add_argument("--auto-thresh", type=float, default=0.50, help="Auto-accept threshold")
    parser.add_argument("--review-thresh", type=float, default=0.35, help="Review band lower threshold")
    parser.add_argument("--target-precision", type=float, default=0.98, help="Target precision for C-ML-02 calibration")
    parser.add_argument("--export-dir", type=str, default="data/benchmark", help="Directory to export benchmark assets")
    parser.add_argument("--report-path", type=str, default="docs/evaluation.md", help="Path for calibration Markdown report")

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

    # 4. Calibration & Report Generation (C-ML-01, C-ML-02)
    if args.calibrate or True:
        print("\n" + "=" * 70)
        print("Executing Empirical Threshold Calibration (Day 37 / C-ML-01 & C-ML-02)...")
        print("=" * 70)
        profile = CalibrationEngine.calibrate(
            pairs=dataset.pairs,
            target_precision=args.target_precision,
            min_overall_recall=0.95,
            max_review_workload=0.25
        )

        calib_file = os.path.join(args.export_dir, "calibration_profile.json")
        CalibrationEngine.save_calibration_profile(profile, calib_file)
        report_file = CalibrationEngine.generate_markdown_report(profile, args.report_path)

        print(f"Calibration Complete:")
        print(f"  - Calibrated Auto-Accept Threshold: {profile.calibrated_auto_threshold:.2f} (achieved {profile.achieved_auto_precision * 100:.2f}% precision)")
        print(f"  - Calibrated Review Band Threshold: {profile.calibrated_review_threshold:.2f} (achieved {profile.achieved_overall_recall * 100:.2f}% overall recall)")
        print(f"  - Review Queue Workload:            {profile.review_queue_workload_pct:.2f}%")
        print(f"  - Precision-Recall AUC (PR-AUC):    {profile.pr_auc:.4f}")
        print(f"  - ROC-AUC:                          {profile.roc_auc:.4f}")
        print(f"  - Artifacts Created:")
        print(f"      * Profile: {calib_file}")
        print(f"      * Report:  {args.report_path}")

    # 5. Ablation Study Execution (Day 38)
    if args.ablation or True:
        print("\n" + "=" * 70)
        print("Executing Multi-Selfie Enrollment Strategy & Quality Gate Ablation (Day 38)...")
        print("=" * 70)
        ablation_res = AblationEngine.run_full_ablation(
            dataset=dataset,
            auto_thresh=profile.calibrated_auto_threshold if 'profile' in locals() else args.auto_thresh,
            review_thresh=profile.calibrated_review_threshold if 'profile' in locals() else args.review_thresh
        )
        ablation_file = os.path.join(args.export_dir, "ablation_study.json")
        with open(ablation_file, "w", encoding="utf-8") as f:
            json.dump(ablation_res.to_dict(), f, indent=2)

        AblationEngine.append_ablation_to_evaluation_report(ablation_res, args.report_path)

        print("Ablation 1: Matching Strategy Comparison:")
        for s in ablation_res.strategies:
            print(f"  [{s.strategy_name:<34}] Prec: {s.auto_precision * 100:>5.1f}% | Recall: {s.auto_recall * 100:>5.1f}% | Profile Recall: {s.extreme_pose_recall * 100:>5.1f}%")

        print("\nAblation 2: Selfie Count Sensitivity (C-PERF-02 Bounds):")
        for p in ablation_res.selfie_curve:
            print(f"  [K = {p.selfie_count}] Direct Recall: {p.auto_recall * 100:>5.1f}% | Overall: {p.overall_recall * 100:>5.1f}% | Marginal Gain: +{p.marginal_recall_gain * 100:.1f}%")

        print("\nAblation 3: C-ML-04 Quality Gate Impact:")
        for q in ablation_res.quality_gate_ablation:
            tag = "Gated (C-ML-04)" if q.gating_enabled else "Ungated (Raw)"
            print(f"  [{tag:<16}] Prec: {q.precision * 100:>6.2f}% | Recall: {q.recall * 100:>5.1f}% | False Positives: {q.false_positives}")

        print(f"\n  * Ablation Artifact: {ablation_file}")
        print(f"  * Appended to:       {args.report_path}")

    # 6. Deep Robustness & Demographic Disparity Analysis (Day 39)
    if args.robustness or True:
        print("\n" + "=" * 70)
        print("Executing Deep Robustness & Demographic Disparity Analysis (Day 39)...")
        print("=" * 70)
        active_auto = profile.calibrated_auto_threshold if 'profile' in locals() else args.auto_thresh
        active_review = profile.calibrated_review_threshold if 'profile' in locals() else args.review_thresh
        robust_res = RobustnessEngine.run_robustness_analysis(
            pairs=dataset.pairs,
            auto_threshold=active_auto,
            review_threshold=active_review
        )
        robust_file = os.path.join(args.export_dir, "robustness_analysis.json")
        RobustnessEngine.save_robustness_analysis(robust_res, robust_file)
        RobustnessEngine.append_robustness_to_evaluation_report(robust_res, args.report_path)

        print(f"Robustness Analysis Complete:")
        print(f"  - Aggregate Robustness Score: {robust_res.overall_robustness_score:.1f} / 100")
        print(f"  - Environmental Lighting Breakdown ({len(robust_res.lighting_metrics)} conditions):")
        for m in robust_res.lighting_metrics:
            print(f"      [{m.condition_tag:<22}] Prec: {m.precision * 100:>5.1f}% | Auto Rec: {m.auto_recall * 100:>5.1f}% | Review: {m.review_capture_rate * 100:>5.1f}%")
        print(f"  - Pose Variation Breakdown ({len(robust_res.pose_metrics)} angles):")
        for m in robust_res.pose_metrics:
            print(f"      [{m.condition_tag:<22}] Prec: {m.precision * 100:>5.1f}% | Auto Rec: {m.auto_recall * 100:>5.1f}% | Review: {m.review_capture_rate * 100:>5.1f}%")
        print(f"  - Face Distance & Scale Breakdown ({len(robust_res.scale_metrics)} brackets):")
        for m in robust_res.scale_metrics:
            print(f"      [{m.condition_tag:<22}] Prec: {m.precision * 100:>5.1f}% | Auto Rec: {m.auto_recall * 100:>5.1f}% | Review: {m.review_capture_rate * 100:>5.1f}%")
        print(f"  - Demographic Fairness & Disparities:")
        for dim, rep in robust_res.demographic_disparities.items():
            status = "PASSED" if rep.fairness_passed else "FLAGGED"
            print(f"      [{dim.upper():<10}] Fairness: {status} | FNMR Disparity: {rep.fnmr_disparity_ratio:.2f}x | FMR Disparity: {rep.fmr_disparity_ratio:.2f}x")
        print(f"\n  * Robustness Artifact: {robust_file}")
        print(f"  * Appended to:         {args.report_path}")

    # 7. Final Week 6 Certification Append (Day 41)
    if 'profile' in locals():
        CalibrationEngine.append_certification_to_report(profile, args.report_path)
        print("\n" + "=" * 70)
        print("Week 6 Final Precision/Recall Certification & Constraints Audit Appended")
        print(f"  * Certified Report: {args.report_path}")

    print("=" * 70)
    print("Evaluation completed successfully.")
    print("=" * 70)


if __name__ == "__main__":
    main()
