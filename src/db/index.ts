import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

import * as schema from "./schema";

export type AppDb = NeonHttpDatabase<typeof schema>;

let cachedDb: AppDb | undefined;

function resolveDatabaseUrl(): string {
  const url =
    process.env.DATABASE_URL ||
    process.env.DATABASE_URI ||
    process.env.POSTGRES_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL (atau DATABASE_URI / POSTGRES_URL) belum dikonfigurasi."
    );
  }
  return url;
}

export function getDb(): AppDb {
  if (!cachedDb) {
    const client = neon(resolveDatabaseUrl());
    cachedDb = drizzle({ client, schema });
  }
  return cachedDb;
}

export const db = new Proxy({} as AppDb, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export { schema };
