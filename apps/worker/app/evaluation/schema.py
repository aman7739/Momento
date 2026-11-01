"""
Benchmark Dataset Schema & Annotation Format for FaceFind Worker (Day 36 / C-ML-01)
Defines domain data structures for ground truth face matching evaluation:
- Subject identity, bounding box, lighting conditions, head pose yaw/pitch/roll, occlusion tags, quality score.
- Positive pairs (same identity under varying conditions) and negative pairs (different identities / impostor attempts).
- JSON and CSV serializable representations for evaluation pipelines.
"""
from enum import Enum
from typing import List, Dict, Any, Optional, Union
import math
from dataclasses import dataclass, field, asdict


class LightingCondition(str, Enum):
    WELL_LIT = "well_lit"           # Balanced studio / daylight illumination
    DIM = "dim"                     # Low-light / evening / high ISO indoor
    BACKLIT = "backlit"             # Strong backlight / silhouette contrast
    HARSH = "harsh"                 # Direct harsh flash / high specular highlights / noon sun
    COLORED = "colored"             # Saturated party / DJ stage / theatrical lighting


class HeadPoseClass(str, Enum):
    FRONTAL = "frontal"             # |yaw| <= 15°, |pitch| <= 15°
    SLIGHT_ANGLE = "slight_angle"   # 15° < |yaw| <= 35° or 15° < |pitch| <= 25°
    PROFILE = "profile"             # |yaw| > 35° or |pitch| > 25° (extreme angle)


class OcclusionTag(str, Enum):
    NONE = "none"
    SUNGLASSES = "sunglasses"
    GLASSES = "glasses"
    HAT = "hat"
    HAIR = "hair"
    HAND = "hand"
    MASK = "mask"
    MICROPHONE = "microphone"
    PARTIAL_SHADOW = "partial_shadow"


class PairType(str, Enum):
    POSITIVE = "positive"           # Same subject identity (genuine match)
    NEGATIVE = "negative"           # Different subject identities (impostor attempt)


class Difficulty(str, Enum):
    EASY = "easy"                   # Clean frontal well-lit pair or distinct impostor
    MEDIUM = "medium"               # Moderate pose / dim light or shared demographic impostor
    HARD = "hard"                   # Extreme angle / sunglasses / backlit or visual lookalike


class FaceScaleClass(str, Enum):
    CLOSE_UP = "close_up"           # min_dim >= 160px (large portrait / selfie)
    MEDIUM = "medium"               # 96px <= min_dim < 160px (medium shot / mid-distance)
    DISTANT = "distant"             # 64px <= min_dim < 96px (crowd / distant guest)


@dataclass
class BoundingBox:
    """
    Standard FaceFind Bounding Box: {x, y, w, h}
    Coordinates are pixel-based relative to the image dimensions.
    """
    x: float
    y: float
    w: float
    h: float

    @property
    def scale_class(self) -> FaceScaleClass:
        min_dim = min(self.w, self.h)
        if min_dim >= 160.0:
            return FaceScaleClass.CLOSE_UP
        elif min_dim >= 96.0:
            return FaceScaleClass.MEDIUM
        return FaceScaleClass.DISTANT

    def to_dict(self) -> Dict[str, float]:
        return {"x": round(self.x, 2), "y": round(self.y, 2), "w": round(self.w, 2), "h": round(self.h, 2)}

    def to_xyxy(self) -> List[float]:
        """Convert to [x1, y1, x2, y2] standard format."""
        return [self.x, self.y, self.x + self.w, self.y + self.h]

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "BoundingBox":
        return cls(
            x=float(data["x"]),
            y=float(data["y"]),
            w=float(data["w"]),
            h=float(data["h"])
        )

    @classmethod
    def from_xyxy(cls, coords: List[Union[int, float]]) -> "BoundingBox":
        x1, y1, x2, y2 = coords[:4]
        return cls(
            x=float(x1),
            y=float(y1),
            w=float(max(0.0, x2 - x1)),
            h=float(max(0.0, y2 - y1))
        )

    def area(self) -> float:
        return max(0.0, self.w) * max(0.0, self.h)

    def is_valid(self, min_dim: float = 20.0) -> bool:
        return self.w >= min_dim and self.h >= min_dim


@dataclass
class HeadPose:
    """
    3D Head Pose Angles in Degrees:
    - yaw: horizontal rotation (-180 to +180, negative = left, positive = right)
    - pitch: vertical rotation (-90 to +90, negative = down, positive = up)
    - roll: in-plane tilt (-180 to +180, negative = tilt left, positive = tilt right)
    """
    yaw: float = 0.0
    pitch: float = 0.0
    roll: float = 0.0
    pose_class: Optional[HeadPoseClass] = None

    def __post_init__(self):
        if self.pose_class is None:
            self.pose_class = self.classify_pose(self.yaw, self.pitch, self.roll)
        elif isinstance(self.pose_class, str):
            self.pose_class = HeadPoseClass(self.pose_class)

    @staticmethod
    def classify_pose(yaw: float, pitch: float, roll: float) -> HeadPoseClass:
        abs_yaw = abs(yaw)
        abs_pitch = abs(pitch)
        if abs_yaw <= 15.0 and abs_pitch <= 15.0:
            return HeadPoseClass.FRONTAL
        elif abs_yaw <= 35.0 and abs_pitch <= 25.0:
            return HeadPoseClass.SLIGHT_ANGLE
        return HeadPoseClass.PROFILE

    def to_dict(self) -> Dict[str, Any]:
        return {
            "yaw": round(self.yaw, 2),
            "pitch": round(self.pitch, 2),
            "roll": round(self.roll, 2),
            "pose_class": self.pose_class.value
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "HeadPose":
        yaw = float(data.get("yaw", 0.0))
        pitch = float(data.get("pitch", 0.0))
        roll = float(data.get("roll", 0.0))
        pose_class_val = data.get("pose_class")
        pose_class = HeadPoseClass(pose_class_val) if pose_class_val else cls.classify_pose(yaw, pitch, roll)
        return cls(yaw=yaw, pitch=pitch, roll=roll, pose_class=pose_class)


@dataclass
class FaceAnnotation:
    """
    Ground truth annotation for an individual face detected in an image.
    """
    face_id: str
    subject_id: str
    bbox: BoundingBox
    lighting: LightingCondition = LightingCondition.WELL_LIT
    pose: HeadPose = field(default_factory=HeadPose)
    occlusions: List[OcclusionTag] = field(default_factory=lambda: [OcclusionTag.NONE])
    quality_score: float = 0.85
    embedding: Optional[List[float]] = None
    matchable: bool = True
    model_version: str = "insightface-buffalo_l-v1"
    demographic_group: Optional[str] = None

    def __post_init__(self):
        if isinstance(self.lighting, str):
            self.lighting = LightingCondition(self.lighting)
        if isinstance(self.bbox, dict):
            self.bbox = BoundingBox.from_dict(self.bbox)
        if isinstance(self.pose, dict):
            self.pose = HeadPose.from_dict(self.pose)
        self.occlusions = [
            OcclusionTag(tag) if isinstance(tag, str) else tag
            for tag in self.occlusions
        ]
        # Quality score bounds enforcement (0.0 to 1.0)
        self.quality_score = max(0.0, min(1.0, float(self.quality_score)))
        # C-ML-04 quality rule enforcement
        if self.quality_score < 0.50 or not self.bbox.is_valid(min_dim=64.0):
            self.matchable = False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "face_id": self.face_id,
            "subject_id": self.subject_id,
            "bbox": self.bbox.to_dict(),
            "lighting": self.lighting.value,
            "pose": self.pose.to_dict(),
            "occlusions": [tag.value for tag in self.occlusions],
            "quality_score": round(self.quality_score, 4),
            "matchable": self.matchable,
            "model_version": self.model_version,
            "demographic_group": self.demographic_group,
            "embedding": self.embedding
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "FaceAnnotation":
        return cls(
            face_id=data["face_id"],
            subject_id=data["subject_id"],
            bbox=BoundingBox.from_dict(data["bbox"]),
            lighting=LightingCondition(data.get("lighting", "well_lit")),
            pose=HeadPose.from_dict(data.get("pose", {})),
            occlusions=[OcclusionTag(t) for t in data.get("occlusions", ["none"])],
            quality_score=float(data.get("quality_score", 0.85)),
            embedding=data.get("embedding"),
            matchable=bool(data.get("matchable", True)),
            model_version=data.get("model_version", "insightface-buffalo_l-v1"),
            demographic_group=data.get("demographic_group")
        )


@dataclass
class PhotoAnnotation:
    """
    Image-level metadata and associated face annotations.
    """
    photo_id: str
    file_path: str
    width: int
    height: int
    faces: List[FaceAnnotation] = field(default_factory=list)
    is_selfie: bool = False
    created_at: str = "2026-11-01T00:00:00Z"

    def to_dict(self) -> Dict[str, Any]:
        return {
            "photo_id": self.photo_id,
            "file_path": self.file_path,
            "width": self.width,
            "height": self.height,
            "is_selfie": self.is_selfie,
            "created_at": self.created_at,
            "faces": [face.to_dict() for face in self.faces]
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "PhotoAnnotation":
        faces = [FaceAnnotation.from_dict(f) for f in data.get("faces", [])]
        return cls(
            photo_id=data["photo_id"],
            file_path=data.get("file_path", ""),
            width=int(data.get("width", 1920)),
            height=int(data.get("height", 1080)),
            is_selfie=bool(data.get("is_selfie", False)),
            created_at=data.get("created_at", "2026-11-01T00:00:00Z"),
            faces=faces
        )


@dataclass
class BenchmarkPair:
    """
    A labeled comparison pair between two face instances:
    - Positive pair: subject_a_id == subject_b_id (is_same_person = True)
    - Negative pair: subject_a_id != subject_b_id (is_same_person = False)
    """
    pair_id: str
    photo_a_id: str
    face_a_id: str
    subject_a_id: str
    photo_b_id: str
    face_b_id: str
    subject_b_id: str
    is_same_person: bool
    pair_type: PairType
    conditions: List[str] = field(default_factory=list)
    difficulty: Difficulty = Difficulty.EASY
    similarity_score: Optional[float] = None

    def __post_init__(self):
        if isinstance(self.pair_type, str):
            self.pair_type = PairType(self.pair_type)
        if isinstance(self.difficulty, str):
            self.difficulty = Difficulty(self.difficulty)
        # Verify identity consistency
        self.is_same_person = (self.subject_a_id == self.subject_b_id)
        if self.is_same_person:
            self.pair_type = PairType.POSITIVE
        else:
            self.pair_type = PairType.NEGATIVE

    def to_dict(self) -> Dict[str, Any]:
        return {
            "pair_id": self.pair_id,
            "photo_a_id": self.photo_a_id,
            "face_a_id": self.face_a_id,
            "subject_a_id": self.subject_a_id,
            "photo_b_id": self.photo_b_id,
            "face_b_id": self.face_b_id,
            "subject_b_id": self.subject_b_id,
            "is_same_person": self.is_same_person,
            "pair_type": self.pair_type.value,
            "conditions": self.conditions,
            "difficulty": self.difficulty.value,
            "similarity_score": round(self.similarity_score, 4) if self.similarity_score is not None else None
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "BenchmarkPair":
        return cls(
            pair_id=data["pair_id"],
            photo_a_id=data["photo_a_id"],
            face_a_id=data["face_a_id"],
            subject_a_id=data["subject_a_id"],
            photo_b_id=data["photo_b_id"],
            face_b_id=data["face_b_id"],
            subject_b_id=data["subject_b_id"],
            is_same_person=bool(data["is_same_person"]),
            pair_type=PairType(data.get("pair_type", "positive" if data["is_same_person"] else "negative")),
            conditions=data.get("conditions", []),
            difficulty=Difficulty(data.get("difficulty", "easy")),
            similarity_score=float(data["similarity_score"]) if data.get("similarity_score") is not None else None
        )


@dataclass
class BenchmarkDataset:
    """
    Top-level container for a complete labeled evaluation dataset:
    - Photos with face bounding boxes, poses, conditions, quality scores, and embeddings.
    - Verified evaluation pairs (positive genuine + negative impostor).
    """
    name: str
    version: str = "1.0.0"
    description: str = "FaceFind Ground Truth Face Matching Benchmark"
    created_at: str = "2026-11-01T00:00:00Z"
    subjects: List[str] = field(default_factory=list)
    photos: List[PhotoAnnotation] = field(default_factory=list)
    pairs: List[BenchmarkPair] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "version": self.version,
            "description": self.description,
            "created_at": self.created_at,
            "subjects": self.subjects,
            "photos": [p.to_dict() for p in self.photos],
            "pairs": [pr.to_dict() for pr in self.pairs],
            "metadata": self.metadata
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "BenchmarkDataset":
        photos = [PhotoAnnotation.from_dict(p) for p in data.get("photos", [])]
        pairs = [BenchmarkPair.from_dict(pr) for pr in data.get("pairs", [])]
        return cls(
            name=data["name"],
            version=data.get("version", "1.0.0"),
            description=data.get("description", ""),
            created_at=data.get("created_at", "2026-11-01T00:00:00Z"),
            subjects=data.get("subjects", []),
            photos=photos,
            pairs=pairs,
            metadata=data.get("metadata", {})
        )

    def get_face_by_id(self, face_id: str) -> Optional[FaceAnnotation]:
        for photo in self.photos:
            for face in photo.faces:
                if face.face_id == face_id:
                    return face
        return None

    def get_stats(self) -> Dict[str, Any]:
        total_photos = len(self.photos)
        total_faces = sum(len(p.faces) for p in self.photos)
        total_pairs = len(self.pairs)
        pos_pairs = sum(1 for p in self.pairs if p.is_same_person)
        neg_pairs = total_pairs - pos_pairs

        # Condition breakdown among faces
        lighting_counts: Dict[str, int] = {}
        pose_counts: Dict[str, int] = {}
        occlusion_counts: Dict[str, int] = {}

        for p in self.photos:
            for f in p.faces:
                lighting_counts[f.lighting.value] = lighting_counts.get(f.lighting.value, 0) + 1
                pose_counts[f.pose.pose_class.value] = pose_counts.get(f.pose.pose_class.value, 0) + 1
                for occ in f.occlusions:
                    occlusion_counts[occ.value] = occlusion_counts.get(occ.value, 0) + 1

        return {
            "total_subjects": len(self.subjects),
            "total_photos": total_photos,
            "total_faces": total_faces,
            "total_pairs": total_pairs,
            "positive_pairs": pos_pairs,
            "negative_pairs": neg_pairs,
            "lighting_distribution": lighting_counts,
            "pose_distribution": pose_counts,
            "occlusion_distribution": occlusion_counts
        }
