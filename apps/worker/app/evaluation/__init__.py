"""
FaceFind Evaluation Package (Week 6 / Day 36 / C-ML-01)
Provides benchmark dataset schemas, ground truth generators, dataset loaders,
and precision/recall metrics calculators.
"""
from app.evaluation.schema import (
    BoundingBox,
    HeadPose,
    HeadPoseClass,
    LightingCondition,
    OcclusionTag,
    FaceAnnotation,
    PhotoAnnotation,
    BenchmarkPair,
    BenchmarkDataset,
    PairType,
    Difficulty,
    FaceScaleClass
)
from app.evaluation.generator import BenchmarkDatasetGenerator
from app.evaluation.loader import GroundTruthLoader
from app.evaluation.metrics import (
    BenchmarkMetricsCalculator,
    MetricPoint,
    TwoThresholdResult
)
from app.evaluation.calibration import (
    CalibrationEngine,
    CalibrationProfile,
    ConditionPerformance,
    ErrorAnalysisResult
)
from app.evaluation.ablation import (
    AblationEngine,
    StrategyComparisonPoint,
    SelfieCountPoint,
    QualityGateResult,
    AblationStudyResult
)
from app.evaluation.robustness import (
    RobustnessEngine,
    StratifiedConditionMetric,
    DemographicSubgroupMetric,
    DemographicDisparityReport,
    RobustnessAnalysisResult
)

__all__ = [
    "BoundingBox",
    "HeadPose",
    "HeadPoseClass",
    "LightingCondition",
    "OcclusionTag",
    "FaceAnnotation",
    "PhotoAnnotation",
    "BenchmarkPair",
    "BenchmarkDataset",
    "PairType",
    "Difficulty",
    "FaceScaleClass",
    "BenchmarkDatasetGenerator",
    "GroundTruthLoader",
    "BenchmarkMetricsCalculator",
    "MetricPoint",
    "TwoThresholdResult",
    "CalibrationEngine",
    "CalibrationProfile",
    "ConditionPerformance",
    "ErrorAnalysisResult",
    "AblationEngine",
    "StrategyComparisonPoint",
    "SelfieCountPoint",
    "QualityGateResult",
    "AblationStudyResult",
    "RobustnessEngine",
    "StratifiedConditionMetric",
    "DemographicSubgroupMetric",
    "DemographicDisparityReport",
    "RobustnessAnalysisResult",
]
