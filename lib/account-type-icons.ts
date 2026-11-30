import { Banknote, CreditCard, Landmark, PiggyBank, Wallet } from "lucide-react";

import type { AccountRow } from "@/lib/interfaces/finance-fields";

/** Icon and tone of each account type, shared by Settings and the account dialog. */
export const ACCOUNT_TYPE_ICONS = { checking: Wallet, savings: PiggyBank, cash: Banknote, investment: Landmark, credit: CreditCard } satisfies Record<AccountRow["type"], unknown>;

export const ACCOUNT_TYPE_TONES = { checking: "brand", savings: "success", cash: "warning", investment: "violet", credit: "brand" } as const satisfies Record<AccountRow["type"], string>;
