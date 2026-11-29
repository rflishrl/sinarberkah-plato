import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    category: varchar("category", { length: 60 }).notNull().default(""),
    description: text("description").notNull().default(""),
    price: integer("price").notNull(),
    imageUrl: varchar("image_url", { length: 2048 }).notNull().default(""),
    imageKey: varchar("image_key", { length: 255 }).notNull().default(""),
    imageSize: bigint("image_size", { mode: "number" }).notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check("products_price_check", sql`${table.price} >= 0`),
    index("products_created_at_idx").on(table.createdAt.desc()),
    index("products_updated_at_idx").on(table.updatedAt.desc()),
    index("products_active_idx").on(table.isActive, table.createdAt.desc()),
  ]
);

export type ProductRow = typeof products.$inferSelect;
export type NewProductRow = typeof products.$inferInsert;
