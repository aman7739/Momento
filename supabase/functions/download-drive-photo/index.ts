// Authenticated Google Drive Download Proxy (Supabase Edge Function)
// Streams untouched full-resolution originals to authorized Momento guests or event owners.
// Security:
// - Keeps GOOGLE_DRIVE_API_KEY and external_file_id strictly server-side (C-SEC-01).
// - Verifies caller JWT via public.get_photo_download_access(p_photo_id).
// - Validates upstream HTTP status, Content-Type, Content-Length (<= 50 MB), and image magic bytes.
// - Supports JPEG, PNG, WebP, iPhone HEIC/HEIF, and Camera RAW (.CR2, .CR3, .NEF, .ARW, .DNG, .RAF, .ORF, .RW2, .PEF, .SRW).

const MAX_FILE_BYTES = 52_428_800; // 50 MB
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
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
  "image/tiff",
]);
const DEFAULT_ALLOWED_ORIGINS = [
  "https://momento-e.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

function getCorsHeaders(origin: string | null): Record<string, string> {
  const configuredOrigin = Deno.env.get("ALLOWED_ORIGIN")?.trim();
  const allowedOrigins = configuredOrigin
    ? [...DEFAULT_ALLOWED_ORIGINS, configuredOrigin]
    : DEFAULT_ALLOWED_ORIGINS;

  const allowOrigin =
    origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0]!;

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Expose-Headers": "Content-Disposition, Content-Length, Content-Type",
    "Vary": "Origin",
  };
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function sanitizeFilename(rawName: string | null | undefined, fallbackId: string, mime: string): string {
  const extMap: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/heif": "heif",
    "image/heic-sequence": "heic",
    "image/heif-sequence": "heif",
    "image/x-canon-cr2": "cr2",
    "image/x-canon-cr3": "cr3",
    "image/x-nikon-nef": "nef",
    "image/x-sony-arw": "arw",
    "image/x-adobe-dng": "dng",
    "image/dng": "dng",
    "image/x-fuji-raf": "raf",
    "image/x-olympus-orf": "orf",
    "image/x-panasonic-rw2": "rw2",
    "image/x-pentax-pef": "pef",
    "image/x-samsung-srw": "srw",
    "image/tiff": "dng",
  };
  const fallbackExt = extMap[mime] || "jpg";
  const base = (rawName || `momento_${fallbackId.slice(0, 8)}.${fallbackExt}`)
    .replace(/[\r\n"\\/]+/g, "_")
    .replace(/[^\x20-\x7E]/g, "_")
    .trim();
  return base.length > 0 ? base.slice(0, 180) : `momento_${fallbackId.slice(0, 8)}.${fallbackExt}`;
}

function readAscii(bytes: Uint8Array, start: number, end: number): string {
  let out = "";
  for (let i = start; i < end && i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]!);
  }
  return out;
}

export function detectImageMagicMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return "image/webp";
  }
  // ISO-BMFF (HEIC / HEIF / Canon CR3)
  if (bytes.length >= 12 && readAscii(bytes, 4, 8) === "ftyp") {
    const brand = readAscii(bytes, 8, 12).toLowerCase();
    if (["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs"].includes(brand)) {
      return "image/heic";
    }
    if (brand === "mif1" || brand === "msf1") {
      return "image/heif";
    }
    if (brand === "crx ") {
      return "image/x-canon-cr3";
    }
  }
  // Fujifilm RAF
  if (bytes.length >= 15 && readAscii(bytes, 0, 15) === "FUJIFILMCCD-RAW") {
    return "image/x-fuji-raf";
  }
  // Olympus ORF
  if (bytes.length >= 4 && bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x52 && (bytes[3] === 0x4f || bytes[3] === 0x53)) {
    return "image/x-olympus-orf";
  }
  // Panasonic RW2
  if (bytes.length >= 4 && bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x55 && bytes[3] === 0x00) {
    return "image/x-panasonic-rw2";
  }
  // TIFF / IFD-based Camera RAW (.CR2, .NEF, .ARW, .DNG, .PEF, .SRW)
  if (bytes.length >= 4) {
    const isLeTiff = bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00;
    const isBeTiff = bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a;
    if (isLeTiff && bytes.length >= 10 && bytes[8] === 0x43 && bytes[9] === 0x52) {
      return "image/x-canon-cr2";
    }
    if (isLeTiff || isBeTiff) {
      return "image/tiff";
    }
  }
  return null;
}

async function fetchDriveWithRetry(url: string, maxAttempts = 3): Promise<globalThis.Response> {
  let lastResponse: globalThis.Response | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await fetch(url, { method: "GET", redirect: "follow" });
    if (res.status !== 429 && res.status !== 502 && res.status !== 503) {
      return res;
    }
    lastResponse = res;
    await res.body?.cancel().catch(() => {});
    if (attempt < maxAttempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, 400 * (2 ** attempt)));
    }
  }
  return lastResponse!;
}

async function readLeadingBytes(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  minBytes = 12,
): Promise<{ head: Uint8Array; done: boolean }> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  let streamDone = false;

  while (total < minBytes) {
    const { value, done } = await reader.read();
    if (done) {
      streamDone = true;
      break;
    }
    if (value && value.length > 0) {
      chunks.push(value);
      total += value.length;
    }
  }

  const head = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    head.set(chunk, offset);
    offset += chunk.length;
  }

  return { head, done: streamDone };
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get("origin");
  const corsHeaders = getCorsHeaders(origin);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "GET") {
    return jsonResponse(405, { error_code: "METHOD_NOT_ALLOWED", message: "Only GET is supported" }, corsHeaders);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const driveApiKey = Deno.env.get("GOOGLE_DRIVE_API_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey || !driveApiKey) {
    return jsonResponse(
      500,
      { error_code: "PROXY_MISCONFIGURED", message: "Download proxy server secrets are not configured." },
      corsHeaders,
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return jsonResponse(401, { error_code: "UNAUTHORIZED", message: "Authentication token required." }, corsHeaders);
  }

  const url = new URL(req.url);
  const photoId = url.searchParams.get("photo_id")?.trim() || "";
  if (!UUID_RE.test(photoId)) {
    return jsonResponse(400, { error_code: "INVALID_PHOTO_ID", message: "Valid photo_id UUID is required." }, corsHeaders);
  }

  // 1. Verify user match / owner access strictly under caller JWT
  const accessRes = await fetch(`${supabaseUrl}/rest/v1/rpc/get_photo_download_access`, {
    method: "POST",
    headers: {
      "apikey": supabaseAnonKey,
      "Authorization": authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_photo_id: photoId }),
  });

  if (!accessRes.ok) {
    const status = accessRes.status === 401 ? 401 : 403;
    return jsonResponse(status, { error_code: "ACCESS_DENIED", message: "Not authorized to download this photo." }, corsHeaders);
  }

  const accessPayload = (await accessRes.json()) as {
    allowed?: boolean;
    source_type?: string | null;
    error?: string;
  };

  if (!accessPayload?.allowed) {
    return jsonResponse(
      403,
      { error_code: "ACCESS_DENIED", message: accessPayload?.error || "Access denied." },
      corsHeaders,
    );
  }

  if (accessPayload.source_type !== "gdrive") {
    return jsonResponse(
      400,
      { error_code: "NOT_DRIVE_PHOTO", message: "Requested photo is not Google Drive-backed." },
      corsHeaders,
    );
  }

  // 2. Resolve server-only Google Drive file ID via service_role RPC
  const targetRes = await fetch(`${supabaseUrl}/rest/v1/rpc/get_drive_download_target`, {
    method: "POST",
    headers: {
      "apikey": supabaseServiceKey,
      "Authorization": `Bearer ${supabaseServiceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_photo_id: photoId }),
  });

  if (!targetRes.ok) {
    return jsonResponse(500, { error_code: "TARGET_LOOKUP_FAILED", message: "Failed to resolve photo source." }, corsHeaders);
  }

  const target = (await targetRes.json()) as {
    found?: boolean;
    source_type?: string;
    external_file_id?: string | null;
    external_filename?: string | null;
    external_mime_type?: string | null;
  };

  if (!target?.found || target.source_type !== "gdrive" || !target.external_file_id) {
    return jsonResponse(404, { error_code: "PHOTO_NOT_FOUND", message: "Drive photo reference not found." }, corsHeaders);
  }

  // 3. Stream raw original from Google Drive API v3
  const driveUrl =
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(target.external_file_id)}` +
    `?alt=media&supportsAllDrives=true&key=${encodeURIComponent(driveApiKey)}`;

  const driveRes = await fetchDriveWithRetry(driveUrl);

  if (driveRes.status === 403 || driveRes.status === 404) {
    await driveRes.body?.cancel().catch(() => {});
    return jsonResponse(
      410,
      {
        error_code: "DRIVE_ORIGINAL_UNAVAILABLE",
        message: "Original file is no longer accessible on Google Drive (it may have been deleted or unshared by the photographer).",
      },
      corsHeaders,
    );
  }

  if (driveRes.status === 429 || driveRes.status === 503) {
    await driveRes.body?.cancel().catch(() => {});
    return jsonResponse(
      503,
      {
        error_code: "DRIVE_RATE_LIMITED",
        message: "Google Drive is temporarily rate-limiting downloads. Please try again shortly.",
      },
      corsHeaders,
    );
  }

  if (!driveRes.ok || !driveRes.body) {
    await driveRes.body?.cancel().catch(() => {});
    return jsonResponse(
      502,
      {
        error_code: "DRIVE_UPSTREAM_ERROR",
        message: `Google Drive returned HTTP ${driveRes.status} while fetching the original photo.`,
      },
      corsHeaders,
    );
  }

  // 4. Validate Content-Type & Content-Length before streaming
  const rawMime = (driveRes.headers.get("content-type") || "").split(";")[0]?.trim().toLowerCase() || "";
  if (rawMime.startsWith("text/") || rawMime === "application/json") {
    await driveRes.body.cancel().catch(() => {});
    return jsonResponse(
      502,
      {
        error_code: "INVALID_UPSTREAM_RESPONSE",
        message: "Google Drive returned a non-image response instead of the original photo.",
      },
      corsHeaders,
    );
  }

  const contentLengthHeader = driveRes.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLength = Number(contentLengthHeader);
    if (!Number.isFinite(parsedLength) || parsedLength <= 0 || parsedLength > MAX_FILE_BYTES) {
      await driveRes.body.cancel().catch(() => {});
      return jsonResponse(
        502,
        {
          error_code: "INVALID_FILE_SIZE",
          message: "Original photo size is empty or exceeds the 50 MB limit.",
        },
        corsHeaders,
      );
    }
  }

  // 5. Inspect leading magic bytes from first chunk(s) to guarantee image integrity
  const reader = driveRes.body.getReader();
  const { head, done: initialDone } = await readLeadingBytes(reader, 16);
  const magicMime = detectImageMagicMime(head);

  if (!magicMime || !ALLOWED_IMAGE_MIMES.has(magicMime) || head.length > MAX_FILE_BYTES) {
    await reader.cancel().catch(() => {});
    return jsonResponse(
      502,
      {
        error_code: "INVALID_IMAGE_DATA",
        message: "Upstream Drive file did not pass image signature verification.",
      },
      corsHeaders,
    );
  }

  const targetMime = (target.external_mime_type || "").toLowerCase().trim();
  const verifiedMime = ALLOWED_IMAGE_MIMES.has(targetMime)
    ? targetMime
    : ALLOWED_IMAGE_MIMES.has(rawMime)
    ? rawMime
    : magicMime;
  const safeFilename = sanitizeFilename(target.external_filename, photoId, verifiedMime);

  let streamedBytes = head.length;
  const outputStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(head);
      if (initialDone) {
        controller.close();
      }
    },
    async pull(controller) {
      try {
        const { value, done } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        if (value) {
          streamedBytes += value.length;
          if (streamedBytes > MAX_FILE_BYTES) {
            await reader.cancel().catch(() => {});
            controller.error(new Error("Upstream Drive stream exceeded 50 MB cap"));
            return;
          }
          controller.enqueue(value);
        }
      } catch (err) {
        controller.error(err);
      }
    },
    cancel() {
      return reader.cancel();
    },
  });

  const responseHeaders: Record<string, string> = {
    ...corsHeaders,
    "Content-Type": verifiedMime,
    "Content-Disposition": `attachment; filename="${safeFilename}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (contentLengthHeader) {
    responseHeaders["Content-Length"] = contentLengthHeader;
  }

  return new Response(outputStream, {
    status: 200,
    headers: responseHeaders,
  });
});
