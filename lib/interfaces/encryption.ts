export type ContentType = "text" | "integer" | "boolean" | "timestamp";
export type ContentValue = string | number | boolean | Date;

/** What authenticates an encrypted column: moving a payload to another column or type makes it unreadable. */
export type EncryptedColumn = { context: string; type: ContentType };
