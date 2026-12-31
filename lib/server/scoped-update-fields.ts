import { z } from "zod";

import { categoryScopes } from "@/lib/category-scope";

/** Common to every record whose category the app can learn from. */
export const scopedUpdateFields = {
  id: z.string().uuid(),
  /** Whether a new category is only for this record or also for the next ones the bank sends. Absent means only this one. */
  categoryScope: z.enum(categoryScopes).optional(),
};
