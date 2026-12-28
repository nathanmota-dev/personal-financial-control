"use client";

import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import type { TransactionSearchProps } from "@/lib/interfaces/transactions";
import { MAX_SEARCH_LENGTH } from "@/lib/transaction-search";

export function TransactionSearch({ value, onChange }: TransactionSearchProps) {
  return (
    <label className="relative mx-[22px] mt-5 block">
      <span className="sr-only">Buscar lançamentos</span>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-content-muted" />
      <Input
        type="search"
        value={value}
        maxLength={MAX_SEARCH_LENGTH}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Buscar por descrição, categoria, conta ou valor (45,90)"
        className="h-10 rounded-xl border-border bg-muted/30 pl-10 text-sm"
      />
    </label>
  );
}
