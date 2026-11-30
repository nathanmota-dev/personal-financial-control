"use client";

import { DatePickerField } from "@/components/ui/date-picker-field";
import { Label } from "@/components/ui/label";

import type { LabeledDateFieldProps } from "../goals-types";

export function LabeledDateField({ id, label, value, onDateChange }: LabeledDateFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-xs font-medium text-content">{label}</Label>
      <DatePickerField id={id} value={value} required onDateChange={(date) => onDateChange(date ?? "")} />
    </div>
  );
}
