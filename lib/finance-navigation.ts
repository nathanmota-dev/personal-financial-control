import type { FinancePageDestination } from "@/lib/interfaces/finance-command";
import type { SidebarNavigationItem } from "@/lib/interfaces/sidebar-navigation";
import {
  CalendarRange,
  Calculator,
  ChartNoAxesCombined,
  CreditCard,
  House,
  Landmark,
  LayoutDashboard,
  ListPlus,
  PiggyBank,
  Repeat2,
  Scale,
  Settings,
  Target,
} from "lucide-react";

export const FINANCE_NAVIGATION: SidebarNavigationItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    aliases: ["início", "resumo", "visão mensal"],
  },
  {
    href: "/housing",
    label: "Casa",
    icon: House,
    aliases: ["moradia", "aluguel", "condomínio", "contas da casa", "nossa casa"],
  },
  {
    href: "/credit-card",
    label: "Cartões",
    icon: CreditCard,
    aliases: ["cartão", "cartão de crédito", "fatura", "compras"],
  },
  {
    href: "/transactions",
    label: "Lançamentos",
    icon: ListPlus,
    aliases: ["lançamento", "transação", "receita", "despesa", "entrada", "saída"],
  },
  {
    href: "/budgets",
    label: "Orçamentos",
    icon: Target,
    aliases: ["orçamento", "limites"],
  },
  {
    href: "/recurring",
    label: "Recorrentes",
    icon: Repeat2,
    aliases: ["recorrência", "recorrências", "contas fixas"],
  },
  {
    href: "/predictability",
    label: "Previsibilidade",
    icon: CalendarRange,
    aliases: ["orçamento diário", "quanto posso gastar", "por dia", "gasto diário", "ciclo"],
  },
  {
    href: "/projected-balance",
    label: "Saldo Projetado",
    icon: ChartNoAxesCombined,
    aliases: ["projeção", "fluxo", "saldo futuro"],
  },
  {
    href: "/net-worth",
    label: "Patrimônio líquido",
    icon: Scale,
    aliases: ["patrimônio", "quanto tenho", "riqueza", "total"],
  },
  {
    href: "/investments",
    label: "Investimentos",
    icon: Landmark,
    aliases: ["investimento"],
    children: [
      { href: "/investments", label: "Visão geral", aliases: ["investimentos geral"] },
      {
        href: "/investments/portfolio",
        label: "Carteira",
        aliases: ["carteira de longo prazo", "ativos", "investimentos carteira"],
      },
    ],
  },
  {
    href: "/reserve",
    label: "Reserva",
    icon: PiggyBank,
    aliases: ["reserva de emergência", "emergência", "reserva financeira"],
  },
  {
    href: "/reports",
    label: "Relatórios",
    icon: ChartNoAxesCombined,
    aliases: ["relatório", "análises", "exportar"],
  },
  {
    href: "/goals",
    label: "Metas",
    icon: Target,
    aliases: ["meta", "objetivos", "objetivo"],
  },
  {
    href: "/calculators",
    label: "Calculadoras",
    icon: Calculator,
    aliases: ["calculadora", "juros", "simulador"],
    children: [
      {
        href: "/calculators/compound-interest",
        label: "Juros compostos",
        aliases: ["juros compostos", "calculadora de juros compostos"],
      },
      { href: "/calculators/net-salary", label: "Salário líquido CLT", aliases: ["salário", "CLT", "INSS", "IRRF"] },
      { href: "/calculators/pj-income", label: "Renda PJ", aliases: ["PJ", "MEI", "Simples Nacional", "pró-labore"] },
    ],
  },
];

export const FINANCE_UTILITY_NAVIGATION: SidebarNavigationItem[] = [
  {
    href: "/settings",
    label: "Configurações",
    icon: Settings,
    aliases: ["configuração", "contas", "categorias", "preferências"],
  },
];

export function getFinancePageDestinations(): FinancePageDestination[] {
  return [...FINANCE_NAVIGATION, ...FINANCE_UTILITY_NAVIGATION].flatMap((item) => [
    { href: item.href, label: item.label, aliases: item.aliases ?? [], icon: item.icon },
    ...(item.children ?? []).map((child) => ({
      href: child.href,
      label: child.label,
      aliases: child.aliases ?? [],
      icon: item.icon,
    })),
  ]);
}
