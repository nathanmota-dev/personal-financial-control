import { CategoryRulesView } from "@/components/finance/category-rules/category-rules-view";
import { requirePageSession } from "@/lib/auth/server";
import type { CategoryRulesViewProps } from "@/lib/interfaces/components/category-rules";
import { listCategories } from "@/lib/server/categories";
import { listCategoryRules } from "@/lib/server/pluggy/category-rule-management";

export default async function CategoryRulesPage() {
  await requirePageSession();
  let data: Pick<CategoryRulesViewProps, "rules" | "categories"> | undefined;
  try {
    const [rules, categories] = await Promise.all([listCategoryRules(), listCategories()]);
    data = { rules, categories };
  } catch {}
  return <CategoryRulesView rules={data?.rules ?? []} categories={data?.categories ?? []} loadError={!data} />;
}
