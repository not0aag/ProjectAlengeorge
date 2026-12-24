import crypto from 'node:crypto';
import { nowMs } from '../crypto/timing.js';

export function createAuditService(db) {
  return {
    record({ userId = null, email = null, event, ip = null, userAgent = null, metadata = null }) {
      db.insertAudit({
        id: crypto.randomUUID(),
        user_id: userId,
        email,
        event,
        ip,
        user_agent: userAgent,
        metadata: metadata ? JSON.stringify(metadata) : null,
        created_at: nowMs(),
      });
    },
    list(limit) {
      return db.listAudit(limit);
    },
  };
}
