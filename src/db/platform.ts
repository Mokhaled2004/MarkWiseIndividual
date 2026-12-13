import { neon } from "@neondatabase/serverless";

const PLATFORM_DATABASE_URL = process.env.PLATFORM_DATABASE_URL || process.env.DATABASE_URL || "";

if (!PLATFORM_DATABASE_URL) {
  throw new Error("PLATFORM_DATABASE_URL (or DATABASE_URL) environment variable is required.");
}

/**
 * Read-only/shared Neon SQL client pointing to the Platform/Curriculum database
 * (`curriculum_subjects`, `exam_papers`, etc.).
 */
export const platformSql = neon(PLATFORM_DATABASE_URL);
