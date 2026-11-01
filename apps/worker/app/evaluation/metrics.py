"""
Evaluation Metrics & Precision/Recall Calculation Engine for FaceFind (Day 36 / C-ML-01 & C-ML-02)
Computes empirical metrics across threshold sweeps:
- Precision, Recall, F1, Accuracy, Specificity
- False Acceptance Rate (FAR / FPR), False Rejection Rate (FRR / FNR)
- Two-threshold system evaluation (ADR-005: Auto-accept, Review queue, Rejected)
- Condition-stratified precision/recall breakdowns
"""
from typing import List, Dict, Any, Optional, Tuple
from dataclasses import dataclass
from app.evaluation.schema import (
    BenchmarkPair,
    BenchmarkDataset,
    PairType,
    Difficulty
)


@dataclass
class MetricPoint:
    threshold: float
    tp: int
    fp: int
    tn: int
    fn: int
    precision: float
    recall: float
    f1: float
    accuracy: float
    far: float  # False Acceptance Rate (FPR) = FP / (FP + TN)
    frr: float  # False Rejection Rate (FNR) = FN / (TP + FN)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "threshold": round(self.threshold, 4),
            "tp": self.tp,
            "fp": self.fp,
            "tn": self.tn,
            "fn": self.fn,
            "precision": round(self.precision, 4),
            "recall": round(self.recall, 4),
            "f1": round(self.f1, 4),
            "accuracy": round(self.accuracy, 4),
            "far": round(self.far, 6),
            "frr": round(self.frr, 6)
        }


@dataclass
class TwoThresholdResult:
    auto_threshold: float
    review_threshold: float
    total_pairs: int
    # Auto-accepted counts
    auto_tp: int
    auto_fp: int
    auto_precision: float
    auto_recall: float
    # Review queue counts
    review_tp: int
    review_fp: int
    review_total: int
    review_rate: float # % of pairs sent to photographer
    # Discarded below review threshold
    discarded_tn: int
    discarded_fn: int

    def to_dict(self) -> Dict[str, Any]:
        return {
            "auto_threshold": round(self.auto_threshold, 4),
            "review_threshold": round(self.review_threshold, 4),
            "total_pairs": self.total_pairs,
            "auto_tp": self.auto_tp,
            "auto_fp": self.auto_fp,
            "auto_precision": round(self.auto_precision, 4),
            "auto_recall": round(self.auto_recall, 4),
            "review_tp": self.review_tp,
            "review_fp": self.review_fp,
            "review_total": self.review_total,
            "review_rate_pct": round(self.review_rate * 100.0, 2),
            "discarded_tn": self.discarded_tn,
            "discarded_fn": self.discarded_fn
        }


class BenchmarkMetricsCalculator:
    """
    Computes statistical and empirical evaluation metrics for benchmark pair datasets.
    """

    @staticmethod
    def evaluate_at_threshold(pairs: List[BenchmarkPair], threshold: float) -> MetricPoint:
        """
        Computes standard confusion matrix and derived rates for a single threshold.
        """
        tp = fp = tn = fn = 0

        for p in pairs:
            score = p.similarity_score if p.similarity_score is not None else 0.0
            predicted_positive = (score >= threshold)

            if p.is_same_person:
                if predicted_positive:
                    tp += 1
                else:
                    fn += 1
            else:
                if predicted_positive:
                    fp += 1
                else:
                    tn += 1

        total = tp + fp + tn + fn
        precision = tp / (tp + fp) if (tp + fp) > 0 else 1.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0
        accuracy = (tp + tn) / total if total > 0 else 0.0
        far = fp / (fp + tn) if (fp + tn) > 0 else 0.0
        frr = fn / (tp + fn) if (tp + fn) > 0 else 0.0

        return MetricPoint(
            threshold=threshold,
            tp=tp,
            fp=fp,
            tn=tn,
            fn=fn,
            precision=precision,
            recall=recall,
            f1=f1,
            accuracy=accuracy,
            far=far,
            frr=frr
        )

    @staticmethod
    def sweep_thresholds(
        pairs: List[BenchmarkPair],
        start: float = 0.0,
        stop: float = 1.0,
        step: float = 0.02
    ) -> List[MetricPoint]:
        """
        Sweeps similarity threshold across [start, stop] to generate a complete PR curve.
        """
        points: List[MetricPoint] = []
        curr = start
        while curr <= stop + 1e-6:
            pt = BenchmarkMetricsCalculator.evaluate_at_threshold(pairs, round(curr, 4))
            points.append(pt)
            curr += step
        return points

    @staticmethod
    def find_threshold_for_target_precision(
        pairs: List[BenchmarkPair],
        target_precision: float = 0.98,
        min_threshold: float = 0.20,
        max_threshold: float = 0.95,
        step: float = 0.005
    ) -> Optional[MetricPoint]:
        """
        Implements C-ML-02: Sets precision target first, then picks the lowest
        threshold that achieves that target to maximize recall.
        """
        best_point: Optional[MetricPoint] = None
        curr = min_threshold
        while curr <= max_threshold:
            pt = BenchmarkMetricsCalculator.evaluate_at_threshold(pairs, round(curr, 4))
            if pt.precision >= target_precision:
                # Lowest threshold that satisfies target precision
                best_point = pt
                break
            curr += step
        return best_point

    @staticmethod
    def evaluate_two_threshold_system(
        pairs: List[BenchmarkPair],
        auto_threshold: float = 0.50,
        review_threshold: float = 0.35
    ) -> TwoThresholdResult:
        """
        Evaluates FaceFind's two-threshold system per ADR-005:
        - >= auto_threshold: Auto-accepted into guest gallery
        - review_threshold <= score < auto_threshold: Held in photographer review queue
        - < review_threshold: Discarded
        """
        auto_tp = auto_fp = 0
        review_tp = review_fp = 0
        discarded_tn = discarded_fn = 0

        for p in pairs:
            score = p.similarity_score if p.similarity_score is not None else 0.0
            is_same = p.is_same_person

            if score >= auto_threshold:
                if is_same:
                    auto_tp += 1
                else:
                    auto_fp += 1
            elif score >= review_threshold:
                if is_same:
                    review_tp += 1
                else:
                    review_fp += 1
            else:
                if is_same:
                    discarded_fn += 1
                else:
                    discarded_tn += 1

        total_pairs = len(pairs)
        total_positives = sum(1 for p in pairs if p.is_same_person)

        auto_prec = auto_tp / (auto_tp + auto_fp) if (auto_tp + auto_fp) > 0 else 1.0
        auto_rec = auto_tp / total_positives if total_positives > 0 else 0.0

        review_total = review_tp + review_fp
        review_rate = review_total / total_pairs if total_pairs > 0 else 0.0

        return TwoThresholdResult(
            auto_threshold=auto_threshold,
            review_threshold=review_threshold,
            total_pairs=total_pairs,
            auto_tp=auto_tp,
            auto_fp=auto_fp,
            auto_precision=auto_prec,
            auto_recall=auto_rec,
            review_tp=review_tp,
            review_fp=review_fp,
            review_total=review_total,
            review_rate=review_rate,
            discarded_tn=discarded_tn,
            discarded_fn=discarded_fn
        )

    @staticmethod
    def breakdown_by_condition(
        pairs: List[BenchmarkPair],
        threshold: float = 0.50
    ) -> Dict[str, Dict[str, Any]]:
        """
        Evaluates precision and recall segmented across individual photographic conditions.
        """
        # Collect distinct condition tags
        tags = set()
        for p in pairs:
            for c in p.conditions:
                tags.add(c)

        breakdown: Dict[str, Dict[str, Any]] = {}

        for tag in sorted(tags):
            tag_pairs = [p for p in pairs if tag in p.conditions]
            if not tag_pairs:
                continue

            pt = BenchmarkMetricsCalculator.evaluate_at_threshold(tag_pairs, threshold)
            breakdown[tag] = {
                "pair_count": len(tag_pairs),
                "precision": round(pt.precision, 4),
                "recall": round(pt.recall, 4),
                "f1": round(pt.f1, 4),
                "tp": pt.tp,
                "fp": pt.fp,
                "fn": pt.fn,
                "tn": pt.tn
            }

        return breakdown
