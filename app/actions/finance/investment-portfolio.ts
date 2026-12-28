"use server";

import { requireActionSession } from "@/lib/auth/server";
import {
archiveInvestmentHolding,
archiveInvestmentPurpose,
createInvestmentHolding,
createInvestmentPurpose,
deleteInvestmentPurposeAllocation,
retireStalePosition,
updateInvestmentHolding,
updateInvestmentPurpose,
upsertInvestmentPurposeAllocation,
} from "@/lib/server/investment-portfolio";
import {
applyInvestmentReduction,
getInvestmentReductionSources,
} from "@/lib/server/investment-reconciliation";
import {
classifyPendingReserveWithdrawal,
classifyReserveDestination,
configureInvestmentPortfolio,
createInvestmentContribution,
createInvestmentWithdrawal,
reconcileInvestmentBalance,
setBankReserveAmount,
setReserveMonthlyContribution,
updateInvestmentSettings,
} from "@/lib/server/investments";
import { runFinanceAction, runScreenChange } from "./action-runtime";

export async function configureInvestmentPortfolioAction(
  input: Parameters<typeof configureInvestmentPortfolio>[0]
) {
  await requireActionSession();
  return runScreenChange(() => configureInvestmentPortfolio(input));
}

export async function setBankReserveAmountAction(
  input: Parameters<typeof setBankReserveAmount>[0]
) {
  await requireActionSession();
  return runScreenChange(() => setBankReserveAmount(input));
}

export async function classifyReserveWithdrawalAction(
  input: Parameters<typeof classifyPendingReserveWithdrawal>[0]
) {
  await requireActionSession();
  return runScreenChange(() => classifyPendingReserveWithdrawal(input));
}

export async function classifyReserveDestinationAction(
  input: Parameters<typeof classifyReserveDestination>[0]
) {
  await requireActionSession();
  return runFinanceAction(() => classifyReserveDestination(input));
}

export async function retireStalePositionAction(
  input: Parameters<typeof retireStalePosition>[0]
) {
  await requireActionSession();
  return runScreenChange(() => retireStalePosition(input));
}

export async function setReserveMonthlyContributionAction(
  input: Parameters<typeof setReserveMonthlyContribution>[0]
) {
  await requireActionSession();
  return runScreenChange(() => setReserveMonthlyContribution(input));
}

export async function updateInvestmentSettingsAction(
  input: Parameters<typeof updateInvestmentSettings>[0]
) {
  await requireActionSession();
  return runScreenChange(() => updateInvestmentSettings(input));
}

export async function reconcileInvestmentBalanceAction(
  input: Parameters<typeof reconcileInvestmentBalance>[0]
) {
  await requireActionSession();
  return runScreenChange(() => reconcileInvestmentBalance(input));
}

export async function getInvestmentReductionSourcesAction(
  input?: Parameters<typeof getInvestmentReductionSources>[1]
) {
  await requireActionSession();
  return getInvestmentReductionSources(undefined, input);
}

export async function applyInvestmentReductionAction(
  input: Parameters<typeof applyInvestmentReduction>[0]
) {
  await requireActionSession();
  return runScreenChange(() => applyInvestmentReduction(input));
}

export async function createInvestmentContributionAction(
  input: Parameters<typeof createInvestmentContribution>[0]
) {
  await requireActionSession();
  return runScreenChange(() => createInvestmentContribution(input));
}

export async function createInvestmentWithdrawalAction(
  input: Parameters<typeof createInvestmentWithdrawal>[0]
) {
  await requireActionSession();
  return runScreenChange(() => createInvestmentWithdrawal(input));
}

export async function createInvestmentHoldingAction(
  input: Parameters<typeof createInvestmentHolding>[0]
) {
  await requireActionSession();
  return runScreenChange(() => createInvestmentHolding(input));
}

export async function updateInvestmentHoldingAction(
  input: Parameters<typeof updateInvestmentHolding>[0]
) {
  await requireActionSession();
  return runScreenChange(() => updateInvestmentHolding(input));
}

export async function archiveInvestmentHoldingAction(id: string) {
  await requireActionSession();
  return runScreenChange(() => archiveInvestmentHolding(id));
}

export async function createInvestmentPurposeAction(
  input: Parameters<typeof createInvestmentPurpose>[0]
) {
  await requireActionSession();
  return runScreenChange(() => createInvestmentPurpose(input));
}

export async function updateInvestmentPurposeAction(
  input: Parameters<typeof updateInvestmentPurpose>[0]
) {
  await requireActionSession();
  return runScreenChange(() => updateInvestmentPurpose(input));
}

export async function archiveInvestmentPurposeAction(id: string) {
  await requireActionSession();
  return runScreenChange(() => archiveInvestmentPurpose(id));
}

export async function upsertInvestmentPurposeAllocationAction(
  input: Parameters<typeof upsertInvestmentPurposeAllocation>[0]
) {
  await requireActionSession();
  return runScreenChange(() => upsertInvestmentPurposeAllocation(input));
}

export async function deleteInvestmentPurposeAllocationAction(
  input: Parameters<typeof deleteInvestmentPurposeAllocation>[0]
) {
  await requireActionSession();
  return runScreenChange(() => deleteInvestmentPurposeAllocation(input));
}
