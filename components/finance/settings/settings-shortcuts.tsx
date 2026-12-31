import { History, ListFilter } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export function SettingsShortcuts() {
  return (
    <>
      <Button asChild variant="outline"><Link href="/settings/rules"><ListFilter className="size-4" />Regras de categoria</Link></Button>
      <Button asChild variant="outline"><Link href="/settings/history"><History className="size-4" />Histórico de alterações</Link></Button>
    </>
  );
}
