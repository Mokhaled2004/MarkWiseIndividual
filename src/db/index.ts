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
    await sql`ALTER TABLE main_users ADD COLUMN IF NOT EXISTS target_grade VARCHAR(10);`;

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

    await sql`
      CREATE TABLE IF NOT EXISTS individual_submissions (
        id VARCHAR(100) PRIMARY KEY,
        user_id VARCHAR(100) NOT NULL,
        mode VARCHAR(30) NOT NULL DEFAULT 'pastpaper',
        subject_code VARCHAR(50) NOT NULL,
        paper_id VARCHAR(150) NOT NULL,
        paper_title VARCHAR(255) NOT NULL,
        file_key VARCHAR(500),
        total_marks_awarded INTEGER NOT NULL DEFAULT 0,
        total_marks_available INTEGER NOT NULL DEFAULT 75,
        percentage VARCHAR(20) NOT NULL DEFAULT '0%',
        grade VARCHAR(20) NOT NULL DEFAULT 'U',
        grade_boundaries_used BOOLEAN NOT NULL DEFAULT FALSE,
        report_data JSONB,
        status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_ind_sub_user ON individual_submissions (user_id, created_at DESC);`;

    await sql`
      CREATE TABLE IF NOT EXISTS mistake_bank_items (
        id VARCHAR(100) PRIMARY KEY,
        user_id VARCHAR(100) NOT NULL,
        submission_id VARCHAR(100) NOT NULL,
        subject_code VARCHAR(50) NOT NULL,
        paper_id VARCHAR(150) NOT NULL,
        question_number INTEGER NOT NULL,
        part_label VARCHAR(30) NOT NULL,
        chapter_title VARCHAR(200),
        error_type VARCHAR(30) NOT NULL DEFAULT 'procedure',
        marks_lost INTEGER NOT NULL DEFAULT 1,
        resolved BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_mistake_user ON mistake_bank_items (user_id, resolved, subject_code);`;

    await sql`
      CREATE TABLE IF NOT EXISTS credit_transactions (
        id VARCHAR(100) PRIMARY KEY,
        user_id VARCHAR(100) NOT NULL,
        delta INTEGER NOT NULL,
        reason VARCHAR(50) NOT NULL,
        reference_id VARCHAR(150),
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_credit_tx_user ON credit_transactions (user_id, created_at DESC);`;

    await sql`
      CREATE TABLE IF NOT EXISTS api_keys (
        id VARCHAR(100) PRIMARY KEY,
        user_id VARCHAR(100) NOT NULL,
        name VARCHAR(120) NOT NULL,
        key_prefix VARCHAR(24) NOT NULL,
        key_hash VARCHAR(128) NOT NULL UNIQUE,
        scopes JSONB NOT NULL DEFAULT '["grade:write","papers:read"]'::jsonb,
        rate_limit_rpm INTEGER NOT NULL DEFAULT 30,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        last_used_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS api_usage_logs (
        id VARCHAR(100) PRIMARY KEY,
        api_key_id VARCHAR(100) NOT NULL,
        user_id VARCHAR(100) NOT NULL,
        endpoint VARCHAR(150) NOT NULL,
        paper_id VARCHAR(150),
        status_code INTEGER NOT NULL,
        credits_used INTEGER NOT NULL DEFAULT 0,
        latency_ms INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_api_usage_key ON api_usage_logs (api_key_id, created_at DESC);`;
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
