import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const DATABASE_URL = process.env.DATABASE_URL || "";

if (!DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is required.");
}

const sql = neon(DATABASE_URL);
export const db = drizzle(sql, { schema });

let tableEnsured = false;

/**
 * Ensures `main_users` and `main_submissions` exist and match the current schema.
 */
export async function ensureMainUsersTable(): Promise<void> {
  if (tableEnsured) return;
  await withDbRetry(async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS main_users (
        id VARCHAR(100) PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        full_name VARCHAR(150) NOT NULL,
        hashed_password VARCHAR(255),
        auth_provider VARCHAR(30) NOT NULL DEFAULT 'email',
        provider_account_id VARCHAR(255),
        avatar_url VARCHAR(500),
        plan VARCHAR(50) NOT NULL DEFAULT 'free',
        credits INTEGER NOT NULL DEFAULT 5,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `;
    await sql`ALTER TABLE main_users DROP COLUMN IF EXISTS organization;`;
    await sql`ALTER TABLE main_users ALTER COLUMN hashed_password DROP NOT NULL;`;
    await sql`ALTER TABLE main_users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(30) NOT NULL DEFAULT 'email';`;
    await sql`ALTER TABLE main_users ADD COLUMN IF NOT EXISTS provider_account_id VARCHAR(255);`;
    await sql`ALTER TABLE main_users ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500);`;
    await sql`ALTER TABLE main_users ADD COLUMN IF NOT EXISTS credits INTEGER NOT NULL DEFAULT 5;`;

    await sql`
      CREATE TABLE IF NOT EXISTS main_submissions (
        id VARCHAR(100) PRIMARY KEY,
        user_id VARCHAR(100) NOT NULL,
        paper_id VARCHAR(150) NOT NULL,
        paper_title VARCHAR(255) NOT NULL,
        subject_code VARCHAR(50) NOT NULL,
        report_id VARCHAR(150) NOT NULL,
        score INTEGER NOT NULL DEFAULT 0,
        total_marks INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(40) NOT NULL DEFAULT 'GRADED',
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `;
  });
  tableEnsured = true;
}

/**
 * Retries transient Neon cold-start / connection errors with exponential backoff.
 */
export async function withDbRetry<T>(operation: () => Promise<T>, maxRetries = 3): Promise<T> {
  let attempt = 0;
  let delayMs = 400;

  while (attempt < maxRetries) {
    try {
      return await operation();
    } catch (err: unknown) {
      attempt++;
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      const isTransient =
        msg.includes("timeout") ||
        msg.includes("wake") ||
        msg.includes("connection") ||
        msg.includes("503") ||
        msg.includes("econnreset") ||
        msg.includes("ssl");

      if (attempt >= maxRetries || !isTransient) {
        throw err;
      }

      await new Promise((res) => setTimeout(res, delayMs));
      delayMs *= 2;
    }
  }

  throw new Error("Neon Database could not be reached after retries.");
}
