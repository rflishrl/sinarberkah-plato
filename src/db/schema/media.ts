import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const mediaObjects = pgTable(
  "media_objects",
  {
    key: varchar("key", { length: 255 }).primaryKey(),
    folder: varchar("folder", { length: 60 }).notNull().default(""),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    thumbSizeBytes: bigint("thumb_size_bytes", { mode: "number" }).notNull().default(0),
    contentType: varchar("content_type", { length: 100 }).notNull().default("image/webp"),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("media_objects_size_bytes_check", sql`${table.sizeBytes} >= 0`),
    check("media_objects_thumb_size_bytes_check", sql`${table.thumbSizeBytes} >= 0`),
    check("media_objects_width_check", sql`${table.width} > 0`),
    check("media_objects_height_check", sql`${table.height} > 0`),
    index("media_objects_created_at_idx").on(table.createdAt.desc()),
  ]
);

export type MediaObjectRow = typeof mediaObjects.$inferSelect;
export type NewMediaObjectRow = typeof mediaObjects.$inferInsert;
