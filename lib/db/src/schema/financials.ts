import { pgTable, text, serial, integer, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const financialsTable = pgTable("financials", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull(),
  month: integer("month").notNull(),
  year: integer("year").notNull(),
  revenue: numeric("revenue", { precision: 12, scale: 2 }).notNull(),
  expenses: numeric("expenses", { precision: 12, scale: 2 }).notNull(),
  profit: numeric("profit", { precision: 12, scale: 2 }).notNull(),
  taxes: numeric("taxes", { precision: 12, scale: 2 }).notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertFinancialSchema = createInsertSchema(financialsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertFinancial = z.infer<typeof insertFinancialSchema>;
export type Financial = typeof financialsTable.$inferSelect;
