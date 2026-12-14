import {
  pgTable,
  varchar,
  integer,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

/**
 * Individual System Users table (separate from platform's school/cohort `users` table).
 * Supports email/password, Google OAuth, and developer API access.
 */
export const mainUsers = pgTable("main_users", {
  id: varchar("id", { length: 100 }).primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  full_name: varchar("full_name", { length: 150 }).notNull(),
  hashed_password: varchar("hashed_password", { length: 255 }),
  auth_provider: varchar("auth_provider", { length: 30 }).default("email").notNull(),
  provider_account_id: varchar("provider_account_id", { length: 255 }),
  avatar_url: varchar("avatar_url", { length: 500 }),
  plan: varchar("plan", { length: 50 }).default("free").notNull(),
  credits: integer("credits").default(5).notNull(),
  target_grade: varchar("target_grade", { length: 10 }),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Legacy/lightweight submission summary table (kept for backward compatibility).
 */
export const mainSubmissions = pgTable("main_submissions", {
  id: varchar("id", { length: 100 }).primaryKey(),
  user_id: varchar("user_id", { length: 100 }).notNull(),
  paper_id: varchar("paper_id", { length: 150 }).notNull(),
  paper_title: varchar("paper_title", { length: 255 }).notNull(),
  subject_code: varchar("subject_code", { length: 50 }).notNull(),
  report_id: varchar("report_id", { length: 150 }).notNull(),
  score: integer("score").default(0).notNull(),
  total_marks: integer("total_marks").default(0).notNull(),
  status: varchar("status", { length: 40 }).default("GRADED").notNull(),
  created_at: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Full individual grading submissions with B2 file key & diagnostic report JSON.
 */
export const individualSubmissions = pgTable("individual_submissions", {
  id: varchar("id", { length: 100 }).primaryKey(),
  user_id: varchar("user_id", { length: 100 }).notNull(),
  mode: varchar("mode", { length: 30 }).default("pastpaper").notNull(),
  subject_code: varchar("subject_code", { length: 50 }).notNull(),
  paper_id: varchar("paper_id", { length: 150 }).notNull(),
  paper_title: varchar("paper_title", { length: 255 }).notNull(),
  file_key: varchar("file_key", { length: 500 }),
  total_marks_awarded: integer("total_marks_awarded").default(0).notNull(),
  total_marks_available: integer("total_marks_available").default(75).notNull(),
  percentage: varchar("percentage", { length: 20 }).default("0%").notNull(),
  grade: varchar("grade", { length: 20 }).default("U").notNull(),
  grade_boundaries_used: boolean("grade_boundaries_used").default(false).notNull(),
  report_data: jsonb("report_data"),
  status: varchar("status", { length: 30 }).default("PENDING").notNull(),
  created_at: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Auto-captured lost-mark parts for 1-click "Retry My Mistakes" practice.
 */
export const mistakeBankItems = pgTable("mistake_bank_items", {
  id: varchar("id", { length: 100 }).primaryKey(),
  user_id: varchar("user_id", { length: 100 }).notNull(),
  submission_id: varchar("submission_id", { length: 100 }).notNull(),
  subject_code: varchar("subject_code", { length: 50 }).notNull(),
  paper_id: varchar("paper_id", { length: 150 }).notNull(),
  question_number: integer("question_number").notNull(),
  part_label: varchar("part_label", { length: 30 }).notNull(),
  chapter_title: varchar("chapter_title", { length: 200 }),
  error_type: varchar("error_type", { length: 30 }).default("procedure").notNull(),
  marks_lost: integer("marks_lost").default(1).notNull(),
  resolved: boolean("resolved").default(false).notNull(),
  created_at: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Audit ledger for user & API credit changes.
 */
export const creditTransactions = pgTable("credit_transactions", {
  id: varchar("id", { length: 100 }).primaryKey(),
  user_id: varchar("user_id", { length: 100 }).notNull(),
  delta: integer("delta").notNull(),
  reason: varchar("reason", { length: 50 }).notNull(),
  reference_id: varchar("reference_id", { length: 150 }),
  created_at: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Scoped developer/partner API keys (hashed with SHA-256).
 */
export const apiKeys = pgTable("api_keys", {
  id: varchar("id", { length: 100 }).primaryKey(),
  user_id: varchar("user_id", { length: 100 }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  key_prefix: varchar("key_prefix", { length: 24 }).notNull(),
  key_hash: varchar("key_hash", { length: 128 }).notNull().unique(),
  scopes: jsonb("scopes").$type<string[]>().default(["grade:write", "papers:read"]).notNull(),
  rate_limit_rpm: integer("rate_limit_rpm").default(30).notNull(),
  is_active: boolean("is_active").default(true).notNull(),
  last_used_at: timestamp("last_used_at"),
  created_at: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Developer API call & billing logs.
 */
export const apiUsageLogs = pgTable("api_usage_logs", {
  id: varchar("id", { length: 100 }).primaryKey(),
  api_key_id: varchar("api_key_id", { length: 100 }).notNull(),
  user_id: varchar("user_id", { length: 100 }).notNull(),
  endpoint: varchar("endpoint", { length: 150 }).notNull(),
  paper_id: varchar("paper_id", { length: 150 }),
  status_code: integer("status_code").notNull(),
  credits_used: integer("credits_used").default(0).notNull(),
  latency_ms: integer("latency_ms").default(0).notNull(),
  created_at: timestamp("created_at").defaultNow().notNull(),
});

export type MainUserRow = typeof mainUsers.$inferSelect;
export type NewMainUserRow = typeof mainUsers.$inferInsert;
export type MainSubmissionRow = typeof mainSubmissions.$inferSelect;
export type NewMainSubmissionRow = typeof mainSubmissions.$inferInsert;
export type IndividualSubmissionRow = typeof individualSubmissions.$inferSelect;
export type MistakeBankItemRow = typeof mistakeBankItems.$inferSelect;
export type CreditTransactionRow = typeof creditTransactions.$inferSelect;
export type ApiKeyRow = typeof apiKeys.$inferSelect;
export type ApiUsageLogRow = typeof apiUsageLogs.$inferSelect;
