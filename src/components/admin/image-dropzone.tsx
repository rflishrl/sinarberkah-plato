"use client";

import { useEffect, useId, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { CheckCircle2, Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import {
  abortUploadAction,
  confirmUploadAction,
  requestUploadPresignAction,
} from "@/actions/upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { formatBytes } from "@/lib/format";
import { compressImageToWebpPair } from "@/lib/image-compress";
import { cn } from "@/lib/utils";
import type { UploadFolder } from "@/lib/validations/upload";

interface ImageDropzoneProps {
  value: string;
  onChange: (url: string) => void;
  folder: UploadFolder;
  required?: boolean;
  error?: string;
}

type Stage = "idle" | "compressing" | "uploading";

function uploadBlobWithProgress(
  url: string,
  blob: Blob,
  cacheControl: string,
  onProgress: (ratio: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", "image/webp");
    xhr.setRequestHeader("Cache-Control", cacheControl);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(event.loaded / event.total);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
      } else {
        reject(new Error(`Penyimpanan R2 menolak unggahan (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => {
      reject(new Error("Koneksi ke Cloudflare R2 gagal. Pastikan CORS bucket R2 sudah diatur."));
    };
    xhr.send(blob);
  });
}

export function ImageDropzone({
  value,
  onChange,
  folder,
  required = false,
  error,
}: ImageDropzoneProps) {
  const uid = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);
  const [metricsText, setMetricsText] = useState<string | null>(null);

  const busy = stage !== "idle";
  const activePreview = previewObjectUrl || value;

  useEffect(() => {
    return () => {
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    };
  }, [previewObjectUrl]);

  async function processFile(file: File | undefined) {
    if (!file || busy) return;

    setLocalError(null);
    setMetricsText(null);
    setProgress(0);

    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    const localPreview = URL.createObjectURL(file);
    setPreviewObjectUrl(localPreview);

    let reservedKey: string | null = null;

    try {
      setStage("compressing");
      const compressed = await compressImageToWebpPair(file);

      setStage("uploading");
      setProgress(10);

      const presign = await requestUploadPresignAction({
        folder,
        contentType: "image/webp",
        fullSizeBytes: compressed.fullSize,
        thumbSizeBytes: compressed.thumbSize,
        width: compressed.width,
        height: compressed.height,
      });

      if (!presign.ok) {
        throw new Error(presign.error);
      }

      reservedKey = presign.data.key;

      await uploadBlobWithProgress(
        presign.data.fullUploadUrl,
        compressed.fullBlob,
        presign.data.cacheControl,
        (ratio) => setProgress(10 + Math.round(ratio * 60))
      );

      await uploadBlobWithProgress(
        presign.data.thumbUploadUrl,
        compressed.thumbBlob,
        presign.data.cacheControl,
        (ratio) => setProgress(70 + Math.round(ratio * 20))
      );

      const confirmed = await confirmUploadAction(presign.data.key);
      if (!confirmed.ok) {
        throw new Error(confirmed.error);
      }

      setProgress(100);
      URL.revokeObjectURL(localPreview);
      setPreviewObjectUrl(null);
      onChange(confirmed.data.url);

      const savedNote =
        compressed.savedPercent > 0 ? ` • Hemat ${compressed.savedPercent}%` : "";
      setMetricsText(
        `${formatBytes(compressed.originalSize)} -> ${formatBytes(compressed.fullSize)} + ${formatBytes(compressed.thumbSize)} WebP${savedNote}`
      );
      toast.success("Foto berhasil diunggah ke Cloudflare R2.");
    } catch (err) {
      if (reservedKey) {
        void abortUploadAction(reservedKey);
      }
      URL.revokeObjectURL(localPreview);
      setPreviewObjectUrl(null);
      const message = err instanceof Error ? err.message : "Gagal mengunggah foto.";
      setLocalError(message);
      toast.error(message);
    } finally {
      setStage("idle");
      setProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (busy) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) void processFile(file);
  }

  function handlePaste(event: ClipboardEvent<HTMLFieldSetElement>) {
    if (busy) return;
    const file = event.clipboardData?.files?.[0];
    if (file) void processFile(file);
  }

  return (
    <fieldset className="space-y-3" onPaste={handlePaste}>
      <legend className="text-sm font-medium text-foreground">
        Foto
        {required ? (
          <span aria-hidden="true" className="text-destructive">
            {" "}
            *
          </span>
        ) : null}
      </legend>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        role="region"
        aria-label="Area pratinjau dan unggah foto"
        className={cn(
          "relative aspect-[4/3] w-full max-w-sm overflow-hidden rounded-md border transition-colors",
          isDragging ? "border-brand bg-brand/10 ring-2 ring-brand" : "border-border bg-muted/30"
        )}
      >
        {isDragging ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 px-4 text-center text-sm font-semibold text-brand">
            <Upload className="size-8" aria-hidden="true" />
            <span>Lepaskan file foto di sini</span>
          </div>
        ) : activePreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={activePreview}
            alt="Pratinjau foto"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1.5 px-4 text-center text-sm text-muted-foreground">
            <ImageIcon className="size-8" aria-hidden="true" />
            <span>Belum ada foto</span>
            <span className="text-xs">Seret berkas ke sini atau tempel (Ctrl+V)</span>
          </div>
        )}
      </div>

      {busy ? (
        <div className="space-y-1.5 rounded-md border bg-muted/40 p-3">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>
              {stage === "compressing"
                ? "Mengompresi gambar ke WebP..."
                : "Mengunggah langsung ke Cloudflare R2..."}
            </span>
            <span className="tabular-nums text-muted-foreground">{progress}%</span>
          </div>
          <Progress value={stage === "compressing" ? 25 : progress} className="h-2" />
        </div>
      ) : null}

      {metricsText && !busy ? (
        <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span className="tabular-nums">{metricsText}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <input
          ref={fileInputRef}
          id={`${uid}-file`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="Pilih file foto"
          onChange={(e) => void processFile(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="mr-2 size-4" aria-hidden="true" />
          {busy
            ? stage === "compressing"
              ? "Mengompresi..."
              : "Mengunggah..."
            : value
              ? "Ganti foto"
              : "Pilih foto"}
        </Button>

        {value ? (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setMetricsText(null);
              setLocalError(null);
              onChange("");
            }}
          >
            <Trash2 className="mr-2 size-4" aria-hidden="true" />
            Hapus foto
          </Button>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">
        JPG, PNG, atau WebP statis. Maksimal 4 MB (otomatis dikonversi ke WebP maks 1600 px + thumbnail 480 px).
      </p>

      {localError ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {localError}
        </p>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-url`} className="text-xs text-muted-foreground">
          Alamat foto R2 (terisi otomatis setelah unggah)
        </Label>
        <Input
          id={`${uid}-url`}
          type="url"
          inputMode="url"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onChange={(e) => {
            setMetricsText(null);
            onChange(e.target.value);
          }}
          placeholder="https://media-sb..."
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${uid}-error` : undefined}
        />
        {error ? (
          <p id={`${uid}-error`} className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </fieldset>
  );
}
