import { z } from "zod";

import { mediaImageUrl, optionalText, requiredText } from "@/lib/validations/common";

export type GalleryKind = "portfolio" | "pattern";

const galleryFields = {
  title: requiredText("Judul", 120),
  type: requiredText("Jenis", 60),
  description: optionalText("Deskripsi", 1000),
  imageUrl: mediaImageUrl,
};

export const galleryCreateSchema = z.object({
  ...galleryFields,
  description: galleryFields.description.default(""),
});

export const galleryUpdateSchema = z.object(galleryFields).partial();

export type GalleryCreateInput = z.output<typeof galleryCreateSchema>;
export type GalleryUpdateInput = z.output<typeof galleryUpdateSchema>;
export type GalleryFormValues = z.input<typeof galleryCreateSchema>;
