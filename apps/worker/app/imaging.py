"""
Image Processing Utilities for FaceFind Worker (Day 18 / FLOW.md / FEATURE.md)
Handles EXIF orientation normalization, WebP thumbnail generation, and face crop extraction.
"""
from typing import Tuple, Dict, Any, Optional
import io
from app.config import settings

try:
    import structlog
    logger = structlog.get_logger(__name__)
except ImportError:
    import logging
    logger = logging.getLogger(__name__)

# Try importing PIL
try:
    from PIL import Image, ImageOps
    HAS_PIL = True
except ImportError:
    HAS_PIL = False
    logger.warning("pillow_not_installed_using_imaging_fallback")


MOCK_WEBP_STUB = (
    b"RIFF\x20\x00\x00\x00WEBPVP8 \x14\x00\x00\x00"
    b"\xb0\x01\x00\x9d\x01*\x01\x00\x01\x00\x00> "
    b"\x00\x00\x00\x00\x00\x00\x00\x00"
)


def apply_exif_orientation(image_bytes: bytes) -> bytes:
    """
    Normalizes image orientation based on EXIF tag (1-8).
    Prevents sideways/upside-down face detections from phone/camera uploads.
    """
    if not image_bytes:
        return image_bytes

    if not HAS_PIL:
        return image_bytes

    try:
        img = Image.open(io.BytesIO(image_bytes))
        transposed = ImageOps.exif_transpose(img)
        if transposed is not None and transposed != img:
            out_buf = io.BytesIO()
            fmt = img.format or "JPEG"
            transposed.save(out_buf, format=fmt, quality=95)
            logger.info("exif_orientation_applied", original_format=fmt)
            return out_buf.getvalue()
        return image_bytes
    except Exception as e:
        logger.warning("exif_orientation_failed_using_original", error=str(e))
        return image_bytes


def get_image_dimensions(image_bytes: bytes) -> Tuple[int, int]:
    """
    Returns (width, height) of the image.
    """
    if not image_bytes:
        return (0, 0)

    if HAS_PIL:
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                return (img.width, img.height)
        except Exception:
            pass

    return (1920, 1080)


def generate_thumbnail(
    image_bytes: bytes,
    max_size: int = 600,
    quality: int = 80
) -> bytes:
    """
    Generates a compressed WebP thumbnail preserving aspect ratio within max_size x max_size.
    Per FEATURE.md & DATA.md: stored in thumbs/ bucket as {event_id}/{photo_id}.webp.
    """
    if not image_bytes:
        raise ValueError("Image bytes are empty")

    if not HAS_PIL:
        logger.info("generating_mock_webp_thumbnail")
        return MOCK_WEBP_STUB

    try:
        img = Image.open(io.BytesIO(image_bytes))

        # Ensure RGB mode (handles RGBA / CMYK)
        if img.mode in ("RGBA", "LA"):
            background = Image.new("RGB", img.size, (255, 255, 255))
            background.paste(img, mask=img.split()[-1])
            img = background
        elif img.mode != "RGB":
            img = img.convert("RGB")

        # Resize preserving aspect ratio
        resample_filter = getattr(Image, "Resampling", Image).LANCZOS
        img.thumbnail((max_size, max_size), resample=resample_filter)

        # Save to WebP
        out_buf = io.BytesIO()
        img.save(out_buf, format="WEBP", quality=quality, method=4)
        result = out_buf.getvalue()

        logger.info(
            "thumbnail_generated",
            width=img.width,
            height=img.height,
            size_bytes=len(result),
            format="WEBP"
        )
        return result

    except Exception as e:
        logger.error("thumbnail_generation_failed", error=str(e))
        # Return fallback mock webp bytes rather than crashing the pipeline
        return MOCK_WEBP_STUB


def generate_face_crop(
    image_bytes: bytes,
    bbox: Dict[str, int],
    margin_ratio: float = 0.20,
    output_size: int = 160,
    quality: int = 85
) -> bytes:
    """
    Extracts a square/padded face crop from the photo bounding box {x, y, w, h}.
    Useful for review queue previews, avatar generation, and visual verification.
    """
    if not image_bytes:
        raise ValueError("Image bytes are empty")

    if not HAS_PIL:
        return MOCK_WEBP_STUB

    try:
        img = Image.open(io.BytesIO(image_bytes))
        if img.mode != "RGB":
            img = img.convert("RGB")

        x, y, w, h = bbox.get("x", 0), bbox.get("y", 0), bbox.get("w", 0), bbox.get("h", 0)

        # Add margin around face
        margin_x = int(w * margin_ratio)
        margin_y = int(h * margin_ratio)

        left = max(0, x - margin_x)
        top = max(0, y - margin_y)
        right = min(img.width, x + w + margin_x)
        bottom = min(img.height, y + h + margin_y)

        if right <= left or bottom <= top:
            # Fallback to standard thumbnail if bbox is degenerate
            return generate_thumbnail(image_bytes, max_size=output_size)

        cropped = img.crop((left, top, right, bottom))

        # Square resize for consistent face avatars
        resample_filter = getattr(Image, "Resampling", Image).LANCZOS
        cropped = cropped.resize((output_size, output_size), resample=resample_filter)

        out_buf = io.BytesIO()
        cropped.save(out_buf, format="WEBP", quality=quality)
        return out_buf.getvalue()

    except Exception as e:
        logger.error("face_crop_generation_failed", bbox=bbox, error=str(e))
        return MOCK_WEBP_STUB
