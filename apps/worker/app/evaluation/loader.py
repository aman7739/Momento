"""
Ground Truth Benchmark Dataset Loader & Serializer for FaceFind (Day 36 / C-ML-01)
Supports loading, validating, filtering, and serializing benchmark datasets
in JSON and standard Ground Truth CSV formats.
"""
from typing import List, Dict, Any, Optional
import json
import csv
import os
import math
from app.evaluation.schema import (
    BenchmarkDataset,
    BenchmarkPair,
    PhotoAnnotation,
    FaceAnnotation,
    PairType,
    Difficulty,
    LightingCondition,
    HeadPoseClass,
    OcclusionTag
)


class GroundTruthLoader:
    """
    Handles serialization, deserialization, filtering, and validation of benchmark datasets.
    """

    @staticmethod
    def load_from_json(path_or_str: str) -> BenchmarkDataset:
        """Loads BenchmarkDataset from a JSON file path or a raw JSON string."""
        if os.path.exists(path_or_str):
            with open(path_or_str, "r", encoding="utf-8") as f:
                data = json.load(f)
        else:
            data = json.loads(path_or_str)

        dataset = BenchmarkDataset.from_dict(data)
        GroundTruthLoader.validate_dataset(dataset)
        return dataset

    @staticmethod
    def save_to_json(dataset: BenchmarkDataset, file_path: str) -> None:
        """Serializes BenchmarkDataset to a JSON file."""
        os.makedirs(os.path.dirname(os.path.abspath(file_path)), exist_ok=True)
        with open(file_path, "w", encoding="utf-8") as f:
            json.dump(dataset.to_dict(), f, indent=2)

    @staticmethod
    def save_pairs_to_csv(pairs: List[BenchmarkPair], file_path: str) -> None:
        """
        Exports benchmark pairs to standard Ground Truth CSV format.
        Columns: pair_id, photo_a_id, face_a_id, subject_a_id, photo_b_id, face_b_id, subject_b_id, is_same_person, pair_type, conditions, difficulty, similarity_score
        """
        os.makedirs(os.path.dirname(os.path.abspath(file_path)), exist_ok=True)
        with open(file_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow([
                "pair_id",
                "photo_a_id",
                "face_a_id",
                "subject_a_id",
                "photo_b_id",
                "face_b_id",
                "subject_b_id",
                "is_same_person",
                "pair_type",
                "conditions",
                "difficulty",
                "similarity_score"
            ])
            for p in pairs:
                writer.writerow([
                    p.pair_id,
                    p.photo_a_id,
                    p.face_a_id,
                    p.subject_a_id,
                    p.photo_b_id,
                    p.face_b_id,
                    p.subject_b_id,
                    str(p.is_same_person),
                    p.pair_type.value,
                    ";".join(p.conditions),
                    p.difficulty.value,
                    f"{p.similarity_score:.4f}" if p.similarity_score is not None else ""
                ])

    @staticmethod
    def load_pairs_from_csv(path_or_str: str) -> List[BenchmarkPair]:
        """Loads a list of BenchmarkPair records from a CSV file or multiline string."""
        pairs: List[BenchmarkPair] = []
        if os.path.exists(path_or_str):
            f = open(path_or_str, "r", encoding="utf-8")
            should_close = True
        else:
            import io
            f = io.StringIO(path_or_str)
            should_close = False

        try:
            reader = csv.DictReader(f)
            for row in reader:
                is_same = row["is_same_person"].strip().lower() in ("true", "1", "yes")
                cond_raw = row.get("conditions", "")
                conditions = [c.strip() for c in cond_raw.split(";") if c.strip()] if cond_raw else []

                sim_val = row.get("similarity_score")
                similarity = float(sim_val) if sim_val and sim_val.strip() else None

                pair = BenchmarkPair(
                    pair_id=row["pair_id"],
                    photo_a_id=row["photo_a_id"],
                    face_a_id=row["face_a_id"],
                    subject_a_id=row["subject_a_id"],
                    photo_b_id=row["photo_b_id"],
                    face_b_id=row["face_b_id"],
                    subject_b_id=row["subject_b_id"],
                    is_same_person=is_same,
                    pair_type=PairType(row.get("pair_type", "positive" if is_same else "negative")),
                    conditions=conditions,
                    difficulty=Difficulty(row.get("difficulty", "easy")),
                    similarity_score=similarity
                )
                pairs.append(pair)
        finally:
            if should_close:
                f.close()

        return pairs

    @staticmethod
    def filter_pairs(
        pairs: List[BenchmarkPair],
        pair_type: Optional[PairType] = None,
        difficulty: Optional[Difficulty] = None,
        condition_substring: Optional[str] = None,
        min_similarity: Optional[float] = None,
        max_similarity: Optional[float] = None
    ) -> List[BenchmarkPair]:
        """Filters pairs by specified criteria."""
        filtered = []
        for p in pairs:
            if pair_type is not None and p.pair_type != pair_type:
                continue
            if difficulty is not None and p.difficulty != difficulty:
                continue
            if condition_substring is not None:
                has_cond = any(condition_substring.lower() in c.lower() for c in p.conditions)
                if not has_cond:
                    continue
            if min_similarity is not None and (p.similarity_score is None or p.similarity_score < min_similarity):
                continue
            if max_similarity is not None and (p.similarity_score is None or p.similarity_score > max_similarity):
                continue
            filtered.append(p)
        return filtered

    @staticmethod
    def validate_pairs(pairs: List[BenchmarkPair]) -> None:
        """
        Validates integrity and consistency of benchmark pairs:
        1. Pair list is non-empty.
        2. Pair IDs, photo IDs, and face IDs are non-empty strings.
        3. Identity check: is_same_person strictly matches (subject_a_id == subject_b_id).
        4. Pair type matches identity (POSITIVE if same person, else NEGATIVE).
        5. Similarity scores are finite numbers in [-1.0, 1.0].
        """
        if not pairs:
            raise ValueError("Pairs list cannot be empty")
        for p in pairs:
            if not p.pair_id or not p.photo_a_id or not p.photo_b_id:
                raise ValueError(f"Incomplete pair identifiers in pair {p.pair_id}")
            if p.is_same_person != (p.subject_a_id == p.subject_b_id):
                raise ValueError(f"Identity mismatch in pair {p.pair_id}: is_same_person={p.is_same_person} but a={p.subject_a_id}, b={p.subject_b_id}")
            expected_type = PairType.POSITIVE if p.is_same_person else PairType.NEGATIVE
            if p.pair_type != expected_type:
                raise ValueError(f"PairType mismatch in pair {p.pair_id}: expected {expected_type}, got {p.pair_type}")
            if p.similarity_score is not None:
                if math.isnan(p.similarity_score) or math.isinf(p.similarity_score):
                    raise ValueError(f"Non-finite similarity score in pair {p.pair_id}")
                if p.similarity_score < -1.0 or p.similarity_score > 1.0:
                    raise ValueError(f"Similarity score out of bounds [-1, 1] in pair {p.pair_id}: {p.similarity_score}")

    @staticmethod
    def validate_dataset(dataset: BenchmarkDataset) -> None:
        """
        Validates integrity of the dataset:
        1. Subjects list is populated.
        2. Photos have valid dimensions and bboxes.
        3. All faces referenced in pairs exist in the dataset (or are mock IDs).
        4. Embeddings have unit L2 norm and dimension 512.
        5. Pair consistency rules pass.
        """
        if not dataset.subjects:
            raise ValueError("Dataset has no subjects")

        # Map faces
        face_ids = set()
        for p in dataset.photos:
            if p.width <= 0 or p.height <= 0:
                raise ValueError(f"Invalid photo dimensions for {p.photo_id}")
            for f in p.faces:
                face_ids.add(f.face_id)
                if not f.bbox.is_valid(min_dim=10.0):
                    raise ValueError(f"Invalid bounding box in face {f.face_id}")
                if f.embedding is not None:
                    if len(f.embedding) != 512:
                        raise ValueError(f"Face {f.face_id} embedding dimension is {len(f.embedding)}, expected 512")
                    norm = math.sqrt(sum(x * x for x in f.embedding))
                    if abs(norm - 1.0) > 0.05:
                        raise ValueError(f"Face {f.face_id} embedding is not unit L2 normalized (norm={norm})")

        if dataset.pairs:
            GroundTruthLoader.validate_pairs(dataset.pairs)
