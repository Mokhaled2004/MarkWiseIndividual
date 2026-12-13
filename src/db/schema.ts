import { pgTable, varchar, integer, timestamp } from "drizzle-orm/pg-core";

/**
 * Main System Users table (separate from platform's student/teacher `users` table).
 * Supports both email/password and Google OAuth authentication.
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
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Personal user grading submissions stored in MarkWiseMain.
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

export type MainUserRow = typeof mainUsers.$inferSelect;
export type NewMainUserRow = typeof mainUsers.$inferInsert;
export type MainSubmissionRow = typeof mainSubmissions.$inferSelect;
export type NewMainSubmissionRow = typeof mainSubmissions.$inferInsert;
