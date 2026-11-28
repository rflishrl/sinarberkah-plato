import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";

import { db } from "@/db";
import { account, user } from "@/db/schema";

for (const envFile of [".env.local", ".env"]) {
  const envPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(envPath)) {
    try {
      process.loadEnvFile(envPath);
    } catch {
      // Ignore if already loaded by runtime
    }
  }
}

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Admin Sinar Berkah";

  if (!email || !password) {
    console.error(
      "ADMIN_EMAIL dan ADMIN_PASSWORD wajib diisi di .env / .env.local sebelum menjalankan seed."
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("ADMIN_PASSWORD minimal 8 karakter.");
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  const existingUsers = await db
    .select()
    .from(user)
    .where(eq(user.email, email))
    .limit(1);

  if (existingUsers.length > 0) {
    const existing = existingUsers[0];
    const existingAccounts = await db
      .select()
      .from(account)
      .where(eq(account.userId, existing.id))
      .limit(1);

    if (existingAccounts.length > 0) {
      await db.batch([
        db
          .update(user)
          .set({ name, role: "admin", emailVerified: true, updatedAt: new Date() })
          .where(eq(user.id, existing.id)),
        db
          .update(account)
          .set({ password: passwordHash, updatedAt: new Date() })
          .where(eq(account.id, existingAccounts[0].id)),
      ]);
    } else {
      await db.batch([
        db
          .update(user)
          .set({ name, role: "admin", emailVerified: true, updatedAt: new Date() })
          .where(eq(user.id, existing.id)),
        db.insert(account).values({
          id: crypto.randomUUID(),
          accountId: existing.id,
          providerId: "credential",
          userId: existing.id,
          password: passwordHash,
        }),
      ]);
    }

    console.log(`Akun admin diperbarui (idempoten): ${email} (ID: ${existing.id})`);
    return;
  }

  const userId = crypto.randomUUID();
  const accountId = crypto.randomUUID();

  await db.batch([
    db.insert(user).values({
      id: userId,
      name,
      email,
      emailVerified: true,
      role: "admin",
    }),
    db.insert(account).values({
      id: accountId,
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    }),
  ]);

  console.log(`Akun admin berhasil dibuat: ${email} (ID: ${userId})`);
}

seedAdmin().catch((error) => {
  console.error("Gagal menjalankan seed admin:", error);
  process.exit(1);
});
