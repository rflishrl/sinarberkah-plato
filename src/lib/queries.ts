import { and, desc, eq, ilike, or, sql } from "drizzle-orm";

import { db } from "@/db";
import { galleryItems, products } from "@/db/schema";
import { isUuid } from "@/lib/format";
import { getPublicMediaUrl, getPublicThumbUrl } from "@/lib/r2";
import type { GalleryKind } from "@/lib/validations/gallery";

export interface ProductItem {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  imageUrl: string;
  thumbUrl: string;
  imageKey: string;
  imageSize: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GalleryItem {
  id: string;
  kind: GalleryKind;
  title: string;
  type: string;
  description: string;
  imageUrl: string;
  thumbUrl: string;
  imageKey: string;
  imageSize: number;
  createdAt: string;
  updatedAt: string;
}

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function mapProduct(row: typeof products.$inferSelect): ProductItem {
  const rawImage = row.imageKey || row.imageUrl;
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    price: Number(row.price),
    imageUrl: getPublicMediaUrl(rawImage),
    thumbUrl: getPublicThumbUrl(rawImage),
    imageKey: row.imageKey || rawImage,
    imageSize: Number(row.imageSize ?? 0),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapGalleryItem(row: typeof galleryItems.$inferSelect): GalleryItem {
  const rawImage = row.imageKey || row.imageUrl;
  return {
    id: row.id,
    kind: row.kind as GalleryKind,
    title: row.title,
    type: row.type,
    description: row.description,
    imageUrl: getPublicMediaUrl(rawImage),
    thumbUrl: getPublicThumbUrl(rawImage),
    imageKey: row.imageKey || rawImage,
    imageSize: Number(row.imageSize ?? 0),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listPublicProducts(params?: {
  q?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: ProductItem[]; total: number }> {
  const page = Math.max(1, params?.page ?? 1);
  const limit = Math.min(100, Math.max(1, params?.limit ?? 100));
  const offset = (page - 1) * limit;
  const search = params?.q?.trim();
  const escapedSearch = search ? escapeIlikePattern(search) : undefined;

  const condition = escapedSearch
    ? and(
        eq(products.isActive, true),
        or(ilike(products.name, `%${escapedSearch}%`), ilike(products.category, `%${escapedSearch}%`))
      )
    : eq(products.isActive, true);

  const [countRows, rows] = await Promise.all([
    db.select({ count: sql<number>`COUNT(*)::int` }).from(products).where(condition),
    db
      .select()
      .from(products)
      .where(condition)
      .orderBy(desc(products.createdAt))
      .limit(limit)
      .offset(offset),
  ]);

  return {
    items: rows.map(mapProduct),
    total: Number(countRows[0]?.count ?? 0),
  };
}

export async function findPublicProductById(id: string): Promise<ProductItem | null> {
  if (!isUuid(id)) return null;
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.isActive, true)))
    .limit(1);
  return rows[0] ? mapProduct(rows[0]) : null;
}

export async function listPublicGallery(
  kind: GalleryKind,
  params?: { q?: string; page?: number; limit?: number }
): Promise<{ items: GalleryItem[]; total: number }> {
  const page = Math.max(1, params?.page ?? 1);
  const limit = Math.min(100, Math.max(1, params?.limit ?? 100));
  const offset = (page - 1) * limit;
  const search = params?.q?.trim();
  const escapedSearch = search ? escapeIlikePattern(search) : undefined;

  const condition = escapedSearch
    ? and(
        eq(galleryItems.kind, kind),
        or(ilike(galleryItems.title, `%${escapedSearch}%`), ilike(galleryItems.type, `%${escapedSearch}%`))
      )
    : eq(galleryItems.kind, kind);

  const [countRows, rows] = await Promise.all([
    db.select({ count: sql<number>`COUNT(*)::int` }).from(galleryItems).where(condition),
    db
      .select()
      .from(galleryItems)
      .where(condition)
      .orderBy(desc(galleryItems.createdAt))
      .limit(limit)
      .offset(offset),
  ]);

  return {
    items: rows.map(mapGalleryItem),
    total: Number(countRows[0]?.count ?? 0),
  };
}

export async function listAdminProducts(): Promise<ProductItem[]> {
  const rows = await db
    .select()
    .from(products)
    .orderBy(desc(products.createdAt))
    .limit(1000);
  return rows.map(mapProduct);
}

export async function listAdminGallery(kind: GalleryKind): Promise<GalleryItem[]> {
  const rows = await db
    .select()
    .from(galleryItems)
    .where(eq(galleryItems.kind, kind))
    .orderBy(desc(galleryItems.createdAt))
    .limit(1000);
  return rows.map(mapGalleryItem);
}

export async function getDashboardStats() {
  const [productCount, activeProductCount, portfolioCount, patternCount, recentProducts] =
    await Promise.all([
      db.select({ count: sql<number>`COUNT(*)::int` }).from(products),
      db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(products)
        .where(eq(products.isActive, true)),
      db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(galleryItems)
        .where(eq(galleryItems.kind, "portfolio")),
      db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(galleryItems)
        .where(eq(galleryItems.kind, "pattern")),
      db.select().from(products).orderBy(desc(products.updatedAt)).limit(5),
    ]);

  return {
    products: Number(productCount[0]?.count ?? 0),
    activeProducts: Number(activeProductCount[0]?.count ?? 0),
    portfolio: Number(portfolioCount[0]?.count ?? 0),
    patterns: Number(patternCount[0]?.count ?? 0),
    recentProducts: recentProducts.map(mapProduct),
  };
}

export function toLegacyProductDto(item: ProductItem) {
  return {
    _id: item.id,
    name: item.name,
    category: item.category,
    description: item.description,
    price: item.price,
    image: {
      image_url: item.imageUrl,
      ...(item.thumbUrl ? { thumb_url: item.thumbUrl } : {}),
    },
    isActive: item.isActive,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export function toLegacyGalleryDto(item: GalleryItem) {
  return {
    _id: item.id,
    kind: item.kind,
    title: item.title,
    type: item.type,
    description: item.description,
    image: {
      image_url: item.imageUrl,
      ...(item.thumbUrl ? { thumb_url: item.thumbUrl } : {}),
    },
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}
