"use client";

import { Pencil, Plus, Trash2, Undo2 } from "lucide-react";

import { undoChangeAction } from "@/app/actions/finance";
import { ChangeField } from "@/components/finance/change-history/change-field";
import { ConfirmActionDialog } from "@/components/finance/confirm-action-dialog";
import { IconTile } from "@/components/finance/ds/icon-tile";
import { ToneChip } from "@/components/finance/ds/tone-chip";
import { Button } from "@/components/ui/button";
import { changeActionLabels, changeEntityLabels, changeOriginLabels, undoRefusalLabels } from "@/lib/change-field-labels";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";
import type { ChangeHistoryRowProps } from "@/lib/interfaces/components/change-history";
import { formatPluggyDateTime } from "@/lib/pluggy-ui";

const actionDisplay = {
  create: { Icon: Plus, tone: "success" },
  update: { Icon: Pencil, tone: "brand" },
  delete: { Icon: Trash2, tone: "danger" },
} as const;

export function ChangeHistoryRow({ change }: ChangeHistoryRowProps) {
  const { Icon, tone } = actionDisplay[change.action];
  return (
    <li className="flex flex-wrap items-start gap-3 px-[22px] py-4 sm:flex-nowrap">
      <IconTile tone={tone}><Icon /></IconTile>
      <div className="min-w-0 flex-1 basis-[200px]">
        <p data-user-content className="break-words text-[13px] font-semibold text-content-strong">{change.description}</p>
        <p className="mt-0.5 text-xs text-content-muted">
          <span>{changeActionLabels[change.action]}</span> · <span>{changeEntityLabels[change.entityType]}</span> · <time dateTime={change.changedAt}>{formatPluggyDateTime(change.changedAt)}</time>
        </p>
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
          {change.fields.map((field) => <ChangeField key={field.field} field={field} />)}
        </dl>
      </div>
      <div className="flex w-full shrink-0 flex-wrap items-center gap-2 pl-[52px] sm:w-auto sm:flex-col sm:items-end sm:pl-0">
        <span className="flex gap-1.5">
          {change.isUndo ? <ToneChip tone="brand" icon={<Undo2 aria-hidden="true" />}>Desfazer</ToneChip> : null}
          <ToneChip>{changeOriginLabels[change.origin]}</ToneChip>
        </span>
        {change.refusal ? <p className="max-w-[230px] text-xs text-content-muted sm:text-right">{undoRefusalLabels[change.refusal]}</p> : (
          <ConfirmActionDialog
            eyebrow="Histórico de alterações"
            title="Desfazer alteração"
            description="O registro volta a ser como era antes desta alteração. Você também pode desfazer isso depois."
            successMessage="Alteração desfeita."
            onConfirm={() => undoChangeAction(change.id)}
            trigger={<Button variant="outline" size="sm"><Undo2 className="size-4" />Desfazer</Button>}
            confirmLabel="Desfazer"
            pendingLabel="Desfazendo..."
            illustration={DIALOG_ILLUSTRATIONS.transaction}
            variant="default"
          />
        )}
      </div>
    </li>
  );
}
