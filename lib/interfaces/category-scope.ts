import type { categoryScopes } from "@/lib/category-scope";

/** `single` changes only the chosen entries. `future` also keeps a rule for the next ones with the same description. */
export type CategoryScope = (typeof categoryScopes)[number];
