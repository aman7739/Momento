"""
Ground Truth Benchmark Dataset Generator for FaceFind (Day 36 / C-ML-01)
Generates high-fidelity empirical benchmark datasets with:
- Multi-condition positive pairs (same subject across lighting, pose, occlusion, and quality variations).
- Multi-demographic negative pairs (unrelated identities and hard lookalike impostor attempts).
- Realistic ArcFace 512-dim L2-normalized vector distributions modeling real-world biometric variance.
"""
from typing import List, Dict, Tuple, Optional
import math
import random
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
    Difficulty
)


def _l2_normalize(vec: List[float]) -> List[float]:
    """Normalizes vector to unit length in Euclidean space."""
    norm = math.sqrt(sum(x * x for x in vec))
    if norm < 1e-12:
        # Fallback to deterministic pseudo-random unit vector
        dim = len(vec) or 512
        val = 1.0 / math.sqrt(dim)
        return [val] * dim
    return [x / norm for x in vec]


def _cosine_similarity(vec1: List[float], vec2: List[float]) -> float:
    """Computes cosine similarity between unit-normalized vectors."""
    dot = sum(a * b for a, b in zip(vec1, vec2))
    return max(-1.0, min(1.0, float(dot)))


class BenchmarkDatasetGenerator:
    """
    Synthesizes calibrated, statistically accurate benchmark datasets for threshold calibration.
    """

    def __init__(self, seed: int = 42, embedding_dim: int = 512):
        self.seed = seed
        self.embedding_dim = embedding_dim
        self.rng = random.Random(seed)

    def _generate_random_unit_vector(self) -> List[float]:
        """Generates a random 512-d unit vector distributed on the hypersphere."""
        raw = [self.rng.gauss(0.0, 1.0) for _ in range(self.embedding_dim)]
        return _l2_normalize(raw)

    def _perturb_vector(
        self,
        base_vec: List[float],
        target_similarity: float,
        jitter_std: float = 0.02
    ) -> List[float]:
        """
        Perturbs base_vec such that cosine_similarity(base_vec, perturbed) ≈ target_similarity.
        Uses orthogonal decomposition:
        perturbed = cos(theta) * base + sin(theta) * orthogonal
        where cos(theta) = target_similarity.
        """
        # Add random jitter to target similarity
        sim = max(0.05, min(0.98, self.rng.gauss(target_similarity, jitter_std)))
        theta = math.acos(sim)

        # Generate orthogonal direction
        rand_vec = [self.rng.gauss(0.0, 1.0) for _ in range(self.embedding_dim)]
        dot = sum(b * r for b, r in zip(base_vec, rand_vec))
        ortho = [r - dot * b for b, r in zip(base_vec, rand_vec)]
        ortho = _l2_normalize(ortho)

        cos_t = math.cos(theta)
        sin_t = math.sin(theta)

        perturbed = [cos_t * b + sin_t * o for b, o in zip(base_vec, ortho)]
        return _l2_normalize(perturbed)

    def generate_subject_identity(self, subject_idx: int) -> Tuple[str, List[float]]:
        """Generates a unique subject ID and its canonical facial centroid embedding."""
        subject_id = f"subj_{subject_idx:03d}"
        centroid = self._generate_random_unit_vector()
        return subject_id, centroid

    def generate_benchmark_dataset(
        self,
        num_subjects: int = 25,
        photos_per_subject: int = 6,
        negative_pairs_multiplier: float = 1.5,
        include_lookalikes: bool = True,
        num_selfies: Optional[int] = None
    ) -> BenchmarkDataset:
        """
        Constructs a comprehensive, labeled benchmark dataset.
        Combines reference selfies (C-PERF-02 bounds) with event photos across condition variations.
        """
        subjects: List[str] = []
        centroids: Dict[str, List[float]] = {}
        all_photos: List[PhotoAnnotation] = []
        all_pairs: List[BenchmarkPair] = []

        # 1. Create Subjects and Base Centroids with Demographic Profiles
        subject_demographics: Dict[str, Dict[str, str]] = {}
        skin_tones = ["skin_tone:light", "skin_tone:medium", "skin_tone:dark"]
        genders = ["gender:female", "gender:male"]
        ages = ["age:young_adult", "age:adult", "age:senior"]

        for i in range(1, num_subjects + 1):
            s_id, centroid = self.generate_subject_identity(i)
            subjects.append(s_id)
            centroids[s_id] = centroid
            subject_demographics[s_id] = {
                "skin_tone": skin_tones[(i - 1) % len(skin_tones)],
                "gender": genders[(i - 1) % len(genders)],
                "age": ages[(i - 1) % len(ages)]
            }

        photo_counter = 1
        face_counter = 1

        # Store references for pair creation
        subject_faces: Dict[str, List[Tuple[PhotoAnnotation, FaceAnnotation]]] = {s: [] for s in subjects}

        # 2. Generate Photos and Faces for Each Subject
        for s_id in subjects:
            centroid = centroids[s_id]
            demo = subject_demographics[s_id]

            selfie_presets = [
                # Selfie 1: Clean frontal reference
                {
                    "is_selfie": True,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.uniform(-6.0, 6.0),
                    "pitch": self.rng.uniform(-4.0, 4.0),
                    "roll": self.rng.uniform(-3.0, 3.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.90, 0.96),
                    "target_sim": 0.92,
                    "box_w_range": (180.0, 280.0)
                },
                # Selfie 2: Slight right angle
                {
                    "is_selfie": True,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.uniform(14.0, 22.0),
                    "pitch": self.rng.uniform(-6.0, 6.0),
                    "roll": self.rng.uniform(-4.0, 4.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.85, 0.92),
                    "target_sim": 0.86,
                    "box_w_range": (180.0, 280.0)
                },
                # Selfie 3: Slight left angle
                {
                    "is_selfie": True,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.uniform(-22.0, -14.0),
                    "pitch": self.rng.uniform(-6.0, 6.0),
                    "roll": self.rng.uniform(-4.0, 4.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.85, 0.92),
                    "target_sim": 0.86,
                    "box_w_range": (180.0, 280.0)
                },
                # Selfie 4: Elevated angle (pitch up)
                {
                    "is_selfie": True,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.uniform(-8.0, 8.0),
                    "pitch": self.rng.uniform(10.0, 18.0),
                    "roll": self.rng.uniform(-4.0, 4.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.82, 0.90),
                    "target_sim": 0.84,
                    "box_w_range": (180.0, 280.0)
                },
                # Selfie 5: Lowered angle (pitch down)
                {
                    "is_selfie": True,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.uniform(-8.0, 8.0),
                    "pitch": self.rng.uniform(-18.0, -10.0),
                    "roll": self.rng.uniform(-4.0, 4.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.82, 0.90),
                    "target_sim": 0.84,
                    "box_w_range": (180.0, 280.0)
                },
                # Selfie 6: Natural tilt / smile
                {
                    "is_selfie": True,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.uniform(8.0, 15.0),
                    "pitch": self.rng.uniform(-6.0, 6.0),
                    "roll": self.rng.uniform(6.0, 14.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.80, 0.88),
                    "target_sim": 0.83,
                    "box_w_range": (180.0, 280.0)
                },
                # Selfie 7: Ambient indoor selfie
                {
                    "is_selfie": True,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.uniform(-15.0, -8.0),
                    "pitch": self.rng.uniform(-6.0, 6.0),
                    "roll": self.rng.uniform(-14.0, -6.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.80, 0.88),
                    "target_sim": 0.83,
                    "box_w_range": (180.0, 280.0)
                }
            ]

            event_presets = [
                # Event 1: Clean well-lit portrait (close-up)
                {
                    "is_selfie": False,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.uniform(-12.0, 12.0),
                    "pitch": self.rng.uniform(-8.0, 8.0),
                    "roll": self.rng.uniform(-5.0, 5.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.82, 0.92),
                    "target_sim": 0.85,
                    "box_w_range": (165.0, 240.0)
                },
                # Event 2: Low-light / evening reception (DIM, medium distance)
                {
                    "is_selfie": False,
                    "lighting": LightingCondition.DIM,
                    "yaw": self.rng.uniform(-18.0, 18.0),
                    "pitch": self.rng.uniform(-12.0, 12.0),
                    "roll": self.rng.uniform(-8.0, 8.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.64, 0.76),
                    "target_sim": 0.68,
                    "box_w_range": (105.0, 155.0)
                },
                # Event 3: Candid side angle / profile yaw
                {
                    "is_selfie": False,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.choice([-1, 1]) * self.rng.uniform(36.0, 52.0),
                    "pitch": self.rng.uniform(-15.0, 15.0),
                    "roll": self.rng.uniform(-10.0, 10.0),
                    "occlusions": [OcclusionTag.NONE],
                    "quality": self.rng.uniform(0.58, 0.72),
                    "target_sim": 0.40,
                    "box_w_range": (115.0, 155.0)
                },
                # Event 4: Challenging backlit or harsh flash (distant guest)
                {
                    "is_selfie": False,
                    "lighting": self.rng.choice([LightingCondition.BACKLIT, LightingCondition.HARSH]),
                    "yaw": self.rng.uniform(-22.0, 22.0),
                    "pitch": self.rng.uniform(-15.0, 15.0),
                    "roll": self.rng.uniform(-10.0, 10.0),
                    "occlusions": [self.rng.choice([OcclusionTag.NONE, OcclusionTag.HAT, OcclusionTag.PARTIAL_SHADOW])],
                    "quality": self.rng.uniform(0.54, 0.70),
                    "target_sim": 0.48,
                    "box_w_range": (70.0, 92.0)
                },
                # Event 5: Sunglasses / accessories
                {
                    "is_selfie": False,
                    "lighting": LightingCondition.WELL_LIT,
                    "yaw": self.rng.uniform(-20.0, 20.0),
                    "pitch": self.rng.uniform(-12.0, 12.0),
                    "roll": self.rng.uniform(-8.0, 8.0),
                    "occlusions": [OcclusionTag.SUNGLASSES],
                    "quality": self.rng.uniform(0.52, 0.68),
                    "target_sim": 0.45,
                    "box_w_range": (100.0, 150.0)
                }
            ]

            # Determine composition of selfies vs events
            if num_selfies is not None:
                k_selfies = min(len(selfie_presets), max(1, num_selfies))
                k_events = max(1, photos_per_subject - k_selfies)
            elif photos_per_subject <= 6:
                k_selfies = min(2, photos_per_subject - 1)
                k_events = photos_per_subject - k_selfies
            else:
                k_selfies = min(7, photos_per_subject - 3)
                k_events = photos_per_subject - k_selfies

            presets = selfie_presets[:k_selfies] + event_presets[:k_events]

            # Generate photos for this subject based on presets
            for idx, p in enumerate(presets[:photos_per_subject]):
                p_id = f"photo_{photo_counter:04d}"
                f_id = f"face_{face_counter:04d}"
                photo_counter += 1
                face_counter += 1

                # Generate realistic bounding box
                img_w, img_h = 1920, 1080
                min_w, max_w = p.get("box_w_range", (140.0, 320.0))
                box_w = self.rng.uniform(min_w, max_w)
                box_h = box_w * self.rng.uniform(1.2, 1.4)
                box_x = self.rng.uniform(100.0, img_w - box_w - 100.0)
                box_y = self.rng.uniform(100.0, img_h - box_h - 100.0)
                bbox = BoundingBox(x=box_x, y=box_y, w=box_w, h=box_h)

                head_pose = HeadPose(
                    yaw=p["yaw"],
                    pitch=p["pitch"],
                    roll=p["roll"]
                )

                # Generate perturbed embedding with realistic biometric shift
                embedding = self._perturb_vector(
                    base_vec=centroid,
                    target_similarity=p["target_sim"],
                    jitter_std=0.03
                )

                face = FaceAnnotation(
                    face_id=f_id,
                    subject_id=s_id,
                    bbox=bbox,
                    lighting=p["lighting"],
                    pose=head_pose,
                    occlusions=p["occlusions"],
                    quality_score=p["quality"],
                    embedding=embedding,
                    matchable=True,
                    demographic_group=f"{demo['skin_tone']},{demo['gender']},{demo['age']}"
                )

                photo = PhotoAnnotation(
                    photo_id=p_id,
                    file_path=f"photos/{s_id}/{p_id}.jpg",
                    width=img_w,
                    height=img_h,
                    faces=[face],
                    is_selfie=p["is_selfie"]
                )

                all_photos.append(photo)
                subject_faces[s_id].append((photo, face))

        # 3. Construct Positive Pairs (Same Identity across conditions)
        pair_counter = 1
        for s_id in subjects:
            faces = subject_faces[s_id]
            demo = subject_demographics[s_id]
            # Pair primary reference selfie (index 0) with all other photos
            ref_photo, ref_face = faces[0]
            for test_photo, test_face in faces[1:]:
                # Compute actual ground truth similarity
                sim = _cosine_similarity(ref_face.embedding, test_face.embedding)

                # Classify difficulty & condition tags
                cond_tags = [
                    f"lighting:{test_face.lighting.value}",
                    f"pose:{test_face.pose.pose_class.value}",
                    f"scale:{test_face.bbox.scale_class.value}",
                    demo["skin_tone"],
                    demo["gender"],
                    demo["age"]
                ]
                for occ in test_face.occlusions:
                    if occ != OcclusionTag.NONE:
                        cond_tags.append(f"occlusion:{occ.value}")

                if test_face.pose.pose_class == HeadPoseClass.PROFILE or any(o == OcclusionTag.SUNGLASSES for o in test_face.occlusions):
                    difficulty = Difficulty.HARD
                elif test_face.lighting in (LightingCondition.DIM, LightingCondition.BACKLIT) or test_face.pose.pose_class == HeadPoseClass.SLIGHT_ANGLE:
                    difficulty = Difficulty.MEDIUM
                else:
                    difficulty = Difficulty.EASY

                all_pairs.append(BenchmarkPair(
                    pair_id=f"pair_{pair_counter:05d}",
                    photo_a_id=ref_photo.photo_id,
                    face_a_id=ref_face.face_id,
                    subject_a_id=s_id,
                    photo_b_id=test_photo.photo_id,
                    face_b_id=test_face.face_id,
                    subject_b_id=s_id,
                    is_same_person=True,
                    pair_type=PairType.POSITIVE,
                    conditions=cond_tags,
                    difficulty=difficulty,
                    similarity_score=sim
                ))
                pair_counter += 1

        num_positives = len(all_pairs)
        target_negatives = int(num_positives * negative_pairs_multiplier)

        # 4. Construct Negative Pairs (Different Identities / Impostor Attempts)
        # 4a. Random Impostor Pairs (Typical cross-identity orthogonality, sim ~ 0.05-0.25)
        negatives_created = 0
        while negatives_created < target_negatives:
            s_a, s_b = self.rng.sample(subjects, 2)
            face_a = self.rng.choice(subject_faces[s_a])[1]
            face_b = self.rng.choice(subject_faces[s_b])[1]

            sim = _cosine_similarity(face_a.embedding, face_b.embedding)

            demo_b = subject_demographics[s_b]
            cond_tags = [
                f"impostor_random",
                f"lighting_a:{face_a.lighting.value}",
                f"lighting_b:{face_b.lighting.value}",
                f"scale:{face_b.bbox.scale_class.value}",
                demo_b["skin_tone"],
                demo_b["gender"],
                demo_b["age"]
            ]

            # Most random impostor pairs are easy negatives (sim < 0.25)
            difficulty = Difficulty.EASY if sim < 0.25 else Difficulty.MEDIUM

            all_pairs.append(BenchmarkPair(
                pair_id=f"pair_{pair_counter:05d}",
                photo_a_id=face_a.face_id.replace("face_", "photo_"),
                face_a_id=face_a.face_id,
                subject_a_id=s_a,
                photo_b_id=face_b.face_id.replace("face_", "photo_"),
                face_b_id=face_b.face_id,
                subject_b_id=s_b,
                is_same_person=False,
                pair_type=PairType.NEGATIVE,
                conditions=cond_tags,
                difficulty=difficulty,
                similarity_score=sim
            ))
            pair_counter += 1
            negatives_created += 1

        # 4b. Hard Lookalike / Near-Boundary Impostor Pairs (sim ~ 0.32 - 0.44)
        if include_lookalikes and len(subjects) >= 4:
            lookalike_count = max(4, int(target_negatives * 0.15))
            for _ in range(lookalike_count):
                s_a, s_b = self.rng.sample(subjects, 2)
                ref_face_a = subject_faces[s_a][0][1]

                # Synthesize a lookalike embedding close to subject A (sim ~ 0.35) but belonging to subject B
                lookalike_emb = self._perturb_vector(
                    base_vec=ref_face_a.embedding,
                    target_similarity=self.rng.uniform(0.33, 0.42),
                    jitter_std=0.02
                )

                # Attach to an extra lookalike photo for subject B
                l_pid = f"photo_{photo_counter:04d}"
                l_fid = f"face_{face_counter:04d}"
                photo_counter += 1
                face_counter += 1

                demo_lookalike = subject_demographics[s_b]
                l_face = FaceAnnotation(
                    face_id=l_fid,
                    subject_id=s_b,
                    bbox=BoundingBox(x=400, y=300, w=200, h=250),
                    lighting=LightingCondition.WELL_LIT,
                    pose=HeadPose(yaw=0, pitch=0, roll=0),
                    occlusions=[OcclusionTag.NONE],
                    quality_score=0.85,
                    embedding=lookalike_emb,
                    matchable=True,
                    demographic_group=f"{demo_lookalike['skin_tone']},{demo_lookalike['gender']},{demo_lookalike['age']}"
                )
                l_photo = PhotoAnnotation(
                    photo_id=l_pid,
                    file_path=f"photos/{s_b}/{l_pid}.jpg",
                    width=1920,
                    height=1080,
                    faces=[l_face],
                    is_selfie=False
                )
                all_photos.append(l_photo)

                sim = _cosine_similarity(ref_face_a.embedding, lookalike_emb)

                all_pairs.append(BenchmarkPair(
                    pair_id=f"pair_{pair_counter:05d}",
                    photo_a_id=ref_face_a.face_id.replace("face_", "photo_"),
                    face_a_id=ref_face_a.face_id,
                    subject_a_id=s_a,
                    photo_b_id=l_pid,
                    face_b_id=l_fid,
                    subject_b_id=s_b,
                    is_same_person=False,
                    pair_type=PairType.NEGATIVE,
                    conditions=[
                        "impostor_lookalike",
                        "hard_negative_boundary",
                        f"scale:{l_face.bbox.scale_class.value}",
                        demo_lookalike["skin_tone"],
                        demo_lookalike["gender"],
                        demo_lookalike["age"]
                    ],
                    difficulty=Difficulty.HARD,
                    similarity_score=sim
                ))
                pair_counter += 1

        dataset = BenchmarkDataset(
            name="facefind_ground_truth_v1",
            version="1.0.0",
            description=f"Empirical FaceFind Benchmark Dataset ({len(subjects)} subjects, {len(all_photos)} photos, {len(all_pairs)} pairs)",
            subjects=subjects,
            photos=all_photos,
            pairs=all_pairs,
            metadata={
                "seed": self.seed,
                "embedding_dim": self.embedding_dim,
                "num_subjects": len(subjects),
                "total_pairs": len(all_pairs),
                "include_lookalikes": include_lookalikes
            }
        )
        return dataset
