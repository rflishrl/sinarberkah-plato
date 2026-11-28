import { z } from "zod";

import { optionalMediaImageUrl, optionalText, requiredText } from "@/lib/validations/common";

const productFields = {
  name: requiredText("Nama produk", 120),
  category: optionalText("Kategori", 60),
  description: optionalText("Deskripsi", 2000),
  price: z.coerce
    .number({ message: "Harga harus berupa angka." })
    .int("Harga harus bilangan bulat.")
    .min(0, "Harga tidak boleh negatif.")
    .max(1_000_000_000, "Harga terlalu besar."),
  imageUrl: optionalMediaImageUrl,
  isActive: z.boolean(),
};

export const productCreateSchema = z.object({
  ...productFields,
  category: productFields.category.default(""),
  description: productFields.description.default(""),
  imageUrl: productFields.imageUrl.default(""),
  isActive: productFields.isActive.default(true),
});

export const productUpdateSchema = z.object(productFields).partial();

export type ProductCreateInput = z.output<typeof productCreateSchema>;
export type ProductUpdateInput = z.output<typeof productUpdateSchema>;
export type ProductFormValues = z.input<typeof productCreateSchema>;
