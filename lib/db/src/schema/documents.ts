import { createInsertSchema } from "drizzle-zod";
import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const documentsTable = pgTable("documents", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull(),
  title: text("title").notNull(),
  category: text("category", {
    enum: ["fiscal", "contabil", "trabalhista", "societario", "financeiro", "outros"],
  }).notNull(),
  referencePeriod: text("reference_period"),
  description: text("description"),
  fileName: text("file_name").notNull(),
  objectPath: text("object_path").notNull(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  version: integer("version").notNull().default(1),
  previousVersionId: integer("previous_version_id"),
  status: text("status", { enum: ["pending_review", "approved", "needs_changes"] })
    .notNull()
    .default("pending_review"),
  reviewNote: text("review_note"),
  uploadedById: integer("uploaded_by_id").notNull(),
  reviewedById: integer("reviewed_by_id"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertDocumentSchema = createInsertSchema(documentsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type Document = typeof documentsTable.$inferSelect;
