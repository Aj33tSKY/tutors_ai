import { z } from "zod";
import { plainLine } from "./text";

/** Pausing (or resuming) an account. A reason is needed to pause: it is kept for the owner and the audit trail, and is not shown to the person. */
export const suspensionInput = z.object({ suspend: z.boolean(), reason: plainLine(500, 0).optional() }).strict();
export type AdminUser = { id: string; full_name: string; email: string; role: "student" | "tutor" | "admin"; created_at: string; suspended_at: string | null; suspended_reason: string | null; lessons: number | string; open_reports: number | string };
