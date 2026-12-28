import { decryptContent,encryptContent } from "@/lib/crypto/content";
import type { ContentType,ContentValue,EncryptedColumn } from "@/lib/interfaces/encryption";
import type { Column } from "drizzle-orm";
import { customType } from "drizzle-orm/sqlite-core";

function column<T extends ContentValue>(name: string, context: string, type: ContentType) {
  return customType<{ data: T; driverData: string; config: EncryptedColumn; configRequired: true }>({
    dataType: () => "text",
    toDriver: (value) => encryptContent(value, context, type),
    fromDriver: (value) => decryptContent(value, context, type) as T,
  })(name, { context, type });
}
/** How a column of the schema is encrypted, or undefined when it is not. Key rotation finds its columns with this. */
export function encryptedColumn(column: Column) {
  const { fieldConfig } = (column as unknown as { config: { fieldConfig?: Partial<EncryptedColumn> } }).config;
  return fieldConfig?.context && fieldConfig.type ? fieldConfig as EncryptedColumn : undefined;
}
export function encryptedText<T extends string = string>(name: string, context: string, options?: { enum: readonly T[] }) {
  void options;
  return column<T>(name, context, "text");
}
export function encryptedInteger(name: string, context: string) { return column<number>(name, context, "integer"); }
export function encryptedBoolean(name: string, context: string) { return column<boolean>(name, context, "boolean"); }
export function encryptedTimestamp(name: string, context: string) { return column<Date>(name, context, "timestamp"); }
