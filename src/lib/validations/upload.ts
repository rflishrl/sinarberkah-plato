import { z } from "zod";

export const UPLOAD_FOLDERS = ["products", "portfolio", "patterns"] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

export const presignRequestSchema = z.object({
  folder: z.enum(UPLOAD_FOLDERS, { message: "Folder tujuan tidak valid." }),
  contentType: z.literal("image/webp", {
    message: "Hanya gambar WebP terkompresi yang diizinkan.",
  }),
  fullSizeBytes: z.number().int().positive().max(1_048_576, "Ukuran foto WebP maksimal 1 MB."),
  thumbSizeBytes: z
    .number()
    .int()
    .positive()
    .max(262_144, "Ukuran thumbnail WebP maksimal 256 KB."),
  width: z.number().int().positive().max(16_000),
  height: z.number().int().positive().max(16_000),
});

export const confirmUploadSchema = z.object({
  key: z.string().trim().min(1),
});

export type PresignRequestInput = z.output<typeof presignRequestSchema>;
