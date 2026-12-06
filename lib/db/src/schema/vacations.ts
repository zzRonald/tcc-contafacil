import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const vacationsTable = pgTable("vacations", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull(),
  employeeId: integer("employee_id").notNull(),
  employeeName: text("employee_name").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  status: text("status", { enum: ["scheduled", "approved", "completed", "cancelled"] }).notNull().default("scheduled"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertVacationSchema = createInsertSchema(vacationsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertVacation = z.infer<typeof insertVacationSchema>;
export type Vacation = typeof vacationsTable.$inferSelect;
