import { db } from "@workspace/db";
import { auditLogsTable } from "@workspace/db";

export interface AuditParams {
  userId: number;
  username: string;
  role: string;
  action: string;
  entity: string;
  entityId?: number | null;
  entityName?: string | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

export async function logAudit(params: AuditParams): Promise<void> {
  try {
    await db.insert(auditLogsTable).values({
      userId: params.userId,
      username: params.username,
      role: params.role,
      action: params.action,
      entity: params.entity,
      entityId: params.entityId ?? null,
      entityName: params.entityName ?? null,
      details: params.details ? JSON.stringify(params.details) : null,
      ipAddress: params.ipAddress ?? null,
    });
  } catch {
    // Audit is non-critical — never throw
  }
}
