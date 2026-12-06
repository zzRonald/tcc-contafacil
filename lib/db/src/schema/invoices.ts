import { pgTable, text, serial, integer, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const invoicesTable = pgTable("invoices", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull(),
  number: text("number").notNull(),
  description: text("description").notNull(),
  value: numeric("value", { precision: 12, scale: 2 }).notNull(),
  date: text("date").notNull(),
  type: text("type", { enum: ["entrada", "saida", "servico"] }).notNull(),
  status: text("status", { enum: ["emitida", "cancelada", "pendente"] }).notNull().default("emitida"),
  recipient: text("recipient"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertInvoiceSchema = createInsertSchema(invoicesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;
export type Invoice = typeof invoicesTable.$inferSelect;
