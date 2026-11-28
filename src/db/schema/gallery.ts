import {
  bigint,
  index,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const galleryItems = pgTable(
  "gallery_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    kind: varchar("kind", { length: 20 }).notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    type: varchar("type", { length: 60 }).notNull(),
    description: varchar("description", { length: 1000 }).notNull().default(""),
    imageUrl: varchar("image_url", { length: 2048 }).notNull(),
    imageKey: varchar("image_key", { length: 255 }).notNull().default(""),
    imageSize: bigint("image_size", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("gallery_items_kind_created_at_idx").on(table.kind, table.createdAt.desc()),
  ]
);

export type GalleryItemRow = typeof galleryItems.$inferSelect;
export type NewGalleryItemRow = typeof galleryItems.$inferInsert;
