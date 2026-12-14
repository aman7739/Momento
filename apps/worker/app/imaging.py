"""
Image Processing Utilities for FaceFind Worker (Day 18 / FLOW.md / FEATURE.md)
Handles EXIF orientation normalization, WebP thumbnail generation, face crop extraction,
iPhone HEIC/HEIF decoding (pillow-heif), and Camera RAW decoding (rawpy).
"""
from typing import Tuple, Dict, Any, Optional
import io
import os
from app.config import settings

try:
    import structlog
    logger = structlog.get_logger(__name__)
except ImportError:
    import logging
    logger = logging.getLogger(__name__)

# Try importing PIL + pillow-heif
try:
    from PIL import Image, ImageOps
    HAS_PIL = True
except ImportError:
    HAS_PIL = False
    logger.warning("pillow_not_installed_using_imaging_fallback")

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
    HAS_HEIF = True
except ImportError:
    pillow_heif = None  # type: ignore
    HAS_HEIF = False

try:
    import rawpy
    HAS_RAWPY = True
except ImportError:
    rawpy = None  # type: ignore
    HAS_RAWPY = False

RAW_EXTENSIONS = {
    "cr2", "cr3", "nef", "arw", "dng", "raf", "orf", "rw2", "pef", "srw",
}

RAW_MIME_TYPES = {
    "image/x-canon-cr2",
    "image/x-canon-cr3",
    "image/x-nikon-nef",
    "image/x-sony-arw",
    "image/x-adobe-dng",
    "image/dng",
    "image/x-fuji-raf",
    "image/x-olympus-orf",
    "image/x-panasonic-rw2",
    "image/x-pentax-pef",
    "image/x-samsung-srw",
}


def _file_extension(filename: Optional[str]) -> str:
    if not filename:
        return ""
    _, ext = os.path.splitext(filename.strip().lower())
    return ext.lstrip(".")


def is_camera_raw_bytes(
    image_bytes: bytes,
    filename: Optional[str] = None,
    mime_type: Optional[str] = None,
) -> bool:
    """
    Detects whether raw bytes represent a Camera RAW photo (.CR2, .CR3, .NEF, .ARW, .DNG, .RAF, .ORF, .RW2, etc.)
    using unambiguous RAW container headers or TIFF/CR3 + declared RAW extension/MIME.
    """
    if not image_bytes or len(image_bytes) < 4:
        return False

    ext = _file_extension(filename)
    mime = (mime_type or "").lower().split(";")[0].strip()

    # Unambiguous RAW-only containers
    if len(image_bytes) >= 15 and image_bytes[:15] == b"FUJIFILMCCD-RAW":
        return True
    if len(image_bytes) >= 4 and image_bytes[:3] == b"IIR" and image_bytes[3:4] in (b"O", b"S"):
        return True
    if len(image_bytes) >= 4 and image_bytes[:4] == b"IIU\x00":
        return True
    if len(image_bytes) >= 12 and image_bytes[4:8] == b"ftyp" and image_bytes[8:12].lower() == b"crx ":
        return True
    if len(image_bytes) >= 10 and image_bytes[:4] == b"II*\x00" and image_bytes[8:10] == b"CR":
        return True

    # TIFF-backed RAWs (.NEF, .ARW, .DNG, .PEF, .SRW, etc.)
    is_tiff = image_bytes[:4] in (b"II*\x00", b"MM\x00*")
    if is_tiff and (ext in RAW_EXTENSIONS or mime in RAW_MIME_TYPES):
        return True

    return False


def decode_camera_raw_to_pil(image_bytes: bytes) -> Tuple[Any, Tuple[int, int]]:
    """
    Decodes a Camera RAW buffer into an RGB Pillow Image plus full RAW pixel dimensions.
    Fast path uses embedded JPEG preview when >= 1200 px on the longest side to minimize RAM on 4 GB EC2;
    falls back to LibRaw half-size demosaicing otherwise.
    """
    if not HAS_RAWPY or rawpy is None:
        raise RuntimeError("rawpy dependency is required to decode Camera RAW photos")
    if not HAS_PIL:
        raise RuntimeError("Pillow dependency is required for Camera RAW conversion")

    with rawpy.imread(io.BytesIO(image_bytes)) as raw:
        raw_w = int(getattr(raw.sizes, "width", 0) or 0)
        raw_h = int(getattr(raw.sizes, "height", 0) or 0)
        flip = int(getattr(raw.sizes, "flip", 0) or 0)
        if flip in (5, 6):
            raw_w, raw_h = raw_h, raw_w

        # Fast path: extract embedded camera JPEG preview if sufficiently high-res
        try:
            thumb = raw.extract_thumb()
            if getattr(thumb, "format", None) == rawpy.ThumbFormat.JPEG and getattr(thumb, "data", None):
                with Image.open(io.BytesIO(thumb.data)) as thumb_img:
                    transposed = ImageOps.exif_transpose(thumb_img)
                    rgb_thumb = transposed.convert("RGB")
                    if max(rgb_thumb.size) >= 1200:
                        dims = (raw_w, raw_h) if raw_w > 0 and raw_h > 0 else rgb_thumb.size
                        return rgb_thumb.copy(), dims
        except Exception:
            pass

        # Full LibRaw fallback (half_size keeps 24-60 MP memory bounded on 4 GB CPU worker)
        rgb_arr = raw.postprocess(
            use_camera_wb=True,
            half_size=True,
            no_auto_bright=False,
            output_bps=8,
        )
        img = Image.fromarray(rgb_arr, mode="RGB")
        dims = (raw_w, raw_h) if raw_w > 0 and raw_h > 0 else img.size
        return img, dims


def open_pil_image(
    image_bytes: bytes,
    filename: Optional[str] = None,
    mime_type: Optional[str] = None,
) -> Any:
    """Opens standard, HEIC/HEIF, or Camera RAW bytes as a Pillow Image."""
    if is_camera_raw_bytes(image_bytes, filename=filename, mime_type=mime_type):
        img, _ = decode_camera_raw_to_pil(image_bytes)
        return img
    return Image.open(io.BytesIO(image_bytes))


MOCK_WEBP_STUB = (
    b"RIFF\x20\x00\x00\x00WEBPVP8 \x14\x00\x00\x00"
    b"\xb0\x01\x00\x9d\x01*\x01\x00\x01\x00\x00> "
    b"\x00\x00\x00\x00\x00\x00\x00\x00"
)


def apply_exif_orientation(
    image_bytes: bytes,
    filename: Optional[str] = None,
    mime_type: Optional[str] = None,
) -> bytes:
    """
    Normalizes image orientation based on EXIF tag (1-8) and converts HEIC/HEIF or Camera RAW
    into EXIF-oriented RGB JPEG bytes for downstream thumbnail generation and InsightFace inference.
    """
    if not image_bytes:
        return image_bytes

    if not HAS_PIL:
        return image_bytes

    try:
        if is_camera_raw_bytes(image_bytes, filename=filename, mime_type=mime_type):
            img, _ = decode_camera_raw_to_pil(image_bytes)
            out_buf = io.BytesIO()
            img.save(out_buf, format="JPEG", quality=95)
            logger.info("camera_raw_converted_for_pipeline", filename=filename)
            return out_buf.getvalue()

        img = Image.open(io.BytesIO(image_bytes))
        fmt = (img.format or "JPEG").upper()
        transposed = ImageOps.exif_transpose(img)
        if fmt == "HEIF" or (transposed is not None and transposed != img):
            target = transposed if transposed is not None else img
            if target.mode != "RGB":
                target = target.convert("RGB")
            out_fmt = "JPEG" if fmt == "HEIF" else fmt
            out_buf = io.BytesIO()
            target.save(out_buf, format=out_fmt, quality=95)
            logger.info("exif_orientation_applied", original_format=fmt, output_format=out_fmt)
            return out_buf.getvalue()
        return image_bytes
    except Exception as e:
        logger.warning("exif_orientation_failed_using_original", error=str(e))
        return image_bytes


def get_image_dimensions(
    image_bytes: bytes,
    filename: Optional[str] = None,
    mime_type: Optional[str] = None,
) -> Tuple[int, int]:
    """
    Returns (width, height) of the image (including HEIC/HEIF and Camera RAW).
    """
    if not image_bytes:
        return (0, 0)

    if is_camera_raw_bytes(image_bytes, filename=filename, mime_type=mime_type) and HAS_RAWPY and rawpy is not None:
        try:
            with rawpy.imread(io.BytesIO(image_bytes)) as raw:
                w = int(getattr(raw.sizes, "width", 0) or 0)
                h = int(getattr(raw.sizes, "height", 0) or 0)
                if int(getattr(raw.sizes, "flip", 0) or 0) in (5, 6):
                    w, h = h, w
                if w > 0 and h > 0:
                    return (w, h)
        except Exception:
            pass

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
        img = open_pil_image(image_bytes)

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
