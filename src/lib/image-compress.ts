"use client";

import {
  FULL_MAX_BYTES,
  MAX_IMAGE_PIXELS,
  THUMB_MAX_BYTES,
} from "@/lib/media-key";

export const MAX_SOURCE_BYTES = 4 * 1024 * 1024;
export const FULL_MAX_DIMENSION = 1600;
export const THUMB_MAX_DIMENSION = 480;
export { FULL_MAX_BYTES, THUMB_MAX_BYTES, MAX_IMAGE_PIXELS };

const FULL_QUALITY_LADDER = [0.82, 0.72, 0.64, 0.56, 0.48] as const;
const THUMB_QUALITY = 0.78;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface CompressedWebpPair {
  fullBlob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  originalSize: number;
  fullSize: number;
  thumbSize: number;
  totalCompressedSize: number;
  savedPercent: number;
}

function matchesAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.byteLength < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function hasAnimatedWebpMarker(bytes: Uint8Array): boolean {
  if (!matchesAscii(bytes, 0, "RIFF") || !matchesAscii(bytes, 8, "WEBP")) {
    return false;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const chunkId = String.fromCharCode(
      bytes[offset] ?? 0,
      bytes[offset + 1] ?? 0,
      bytes[offset + 2] ?? 0,
      bytes[offset + 3] ?? 0
    );
    const chunkSize = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;

    if (chunkId === "ANIM" || chunkId === "ANMF") return true;
    if (chunkId === "VP8X" && chunkSize >= 1 && dataStart < bytes.byteLength) {
      if (((bytes[dataStart] ?? 0) & 0x02) !== 0) return true;
    }

    const paddedSize = chunkSize + (chunkSize & 1);
    const next = dataStart + paddedSize;
    if (next <= offset) break;
    offset = next;
  }
  return false;
}

function validateMagicBytes(bytes: Uint8Array, declaredType: string): void {
  if (bytes.byteLength === 0) {
    throw new Error("File foto tidak boleh kosong.");
  }

  let detected: string = "unknown";
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    detected = "image/jpeg";
  } else if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    detected = "image/png";
  } else if (matchesAscii(bytes, 0, "RIFF") && matchesAscii(bytes, 8, "WEBP")) {
    detected = "image/webp";
  } else if (matchesAscii(bytes, 0, "GIF87a") || matchesAscii(bytes, 0, "GIF89a")) {
    throw new Error("Format GIF tidak didukung. Gunakan foto JPG, PNG, atau WebP statis.");
  } else {
    const sample = new TextDecoder("utf-8", { fatal: false })
      .decode(bytes.subarray(0, 512))
      .trimStart()
      .toLowerCase();
    if (sample.startsWith("<svg") || (sample.startsWith("<?xml") && sample.includes("<svg"))) {
      throw new Error("Format SVG tidak didukung demi keamanan. Gunakan JPG, PNG, atau WebP.");
    }
  }

  if (!ACCEPTED_TYPES.has(detected)) {
    throw new Error("Format foto harus JPG, PNG, atau WebP statis.");
  }

  const normalizedDeclared = declaredType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedDeclared && normalizedDeclared !== detected) {
    throw new Error("Isi file tidak cocok dengan format fotonya.");
  }

  if (detected === "image/webp" && hasAnimatedWebpMarker(bytes)) {
    throw new Error("WebP beranimasi tidak didukung. Gunakan gambar statis.");
  }
}

function fitDimensions(
  width: number,
  height: number,
  maxSide: number
): { width: number; height: number } {
  if (width <= maxSide && height <= maxSide) {
    return { width, height };
  }
  const scale = maxSide / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function decodeImage(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw new Error("Gambar gagal dibaca oleh browser.", { cause: error });
  }
}

async function renderWebpBlob(
  source: CanvasImageSource,
  width: number,
  height: number,
  quality: number
): Promise<Blob> {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Konteks kanvas 2D tidak tersedia.");
    ctx.drawImage(source, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: "image/webp", quality });
    if (blob.type !== "image/webp") {
      throw new Error("Browser ini belum mendukung konversi ke WebP. Gunakan browser modern.");
    }
    return blob;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Konteks kanvas 2D tidak tersedia.");
  ctx.drawImage(source, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.type !== "image/webp") {
          reject(new Error("Gagal mengonversi gambar ke WebP di browser."));
          return;
        }
        resolve(blob);
      },
      "image/webp",
      quality
    );
  });
}

export async function compressImageToWebpPair(file: File): Promise<CompressedWebpPair> {
  const normalizedType = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedType && !ACCEPTED_TYPES.has(normalizedType)) {
    throw new Error("Format foto harus JPG, PNG, atau WebP statis.");
  }

  if (file.size === 0) {
    throw new Error("File foto tidak boleh kosong.");
  }

  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error("Ukuran file asli maksimal 4 MB.");
  }

  const rawBytes = new Uint8Array(await file.arrayBuffer());
  validateMagicBytes(rawBytes, file.type);

  const decoded = await decodeImage(file);
  try {
    if (
      decoded.width <= 0 ||
      decoded.height <= 0 ||
      decoded.width * decoded.height > MAX_IMAGE_PIXELS
    ) {
      throw new Error("Resolusi gambar terlalu besar (maksimal 50 megapiksel).");
    }

    const fullDims = fitDimensions(decoded.width, decoded.height, FULL_MAX_DIMENSION);
    let fullBlob: Blob | null = null;

    for (const quality of FULL_QUALITY_LADDER) {
      const candidate = await renderWebpBlob(
        decoded.source,
        fullDims.width,
        fullDims.height,
        quality
      );
      if (candidate.size <= FULL_MAX_BYTES) {
        fullBlob = candidate;
        break;
      }
    }

    if (!fullBlob) {
      throw new Error(
        "Ukuran gambar setelah kompresi WebP masih melebihi 1 MB. Perkecil resolusi atau gunakan gambar lain."
      );
    }

    const thumbDims = fitDimensions(decoded.width, decoded.height, THUMB_MAX_DIMENSION);
    let thumbBlob = await renderWebpBlob(
      decoded.source,
      thumbDims.width,
      thumbDims.height,
      THUMB_QUALITY
    );

    if (thumbBlob.size > THUMB_MAX_BYTES) {
      thumbBlob = await renderWebpBlob(decoded.source, thumbDims.width, thumbDims.height, 0.6);
    }

    if (thumbBlob.size > THUMB_MAX_BYTES) {
      throw new Error("Ukuran thumbnail WebP melebihi batas maksimal 256 KB.");
    }

    const totalCompressedSize = fullBlob.size + thumbBlob.size;
    const savedPercent =
      file.size > 0
        ? Math.max(0, Math.round(((file.size - totalCompressedSize) / file.size) * 100))
        : 0;

    return {
      fullBlob,
      thumbBlob,
      width: fullDims.width,
      height: fullDims.height,
      originalSize: file.size,
      fullSize: fullBlob.size,
      thumbSize: thumbBlob.size,
      totalCompressedSize,
      savedPercent,
    };
  } finally {
    decoded.cleanup();
  }
}
