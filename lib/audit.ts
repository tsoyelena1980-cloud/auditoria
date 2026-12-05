import { db, type Tx } from "@/db";
import { auditLog } from "@/db/schema";

type Writer = Tx | typeof db;

export async function writeAudit(
  writer: Writer,
  input: {
    adminUserId?: string | null;
    entity: string;
    entityId?: string;
    action: string;
    diff?: unknown;
  },
) {
  await writer.insert(auditLog).values({
    adminUserId: input.adminUserId ?? null,
    entity: input.entity,
    entityId: input.entityId ?? "",
    action: input.action,
    diffJson: input.diff ?? null,
  });
}
