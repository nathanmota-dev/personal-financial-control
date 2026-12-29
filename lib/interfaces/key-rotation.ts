import type { Client, ResultSet } from "@libsql/client";
import type { BaseSQLiteDatabase, SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";

import type { Predicate } from "@/lib/db/content-query";
import type { EncryptedColumn } from "./encryption";

/** The Drizzle connection below the content adapter, or one of its transactions. */
export type RawContentDatabase = Pick<BaseSQLiteDatabase<"async", ResultSet>, "update">;

export type RotationKeys = { current: Buffer; previous?: Buffer };

export type RotationColumn = {
  property: string;
  name: string;
  column: SQLiteColumn;
  /** Set on the columns that hold a payload. */
  encrypted?: EncryptedColumn;
  /** A keyed hash of another column, used by searches and unique indexes. */
  isIndex: boolean;
};

export type RotationTable = {
  name: string;
  table: SQLiteTable;
  primaryKey: string;
  columns: RotationColumn[];
  /** `condition` is the one of a partial index, which only compares the rows that meet it. */
  uniqueIndexes: { name: string; properties: string[]; condition?: Predicate }[];
};

/** Names the place, never the value. */
export type RotationProblem = { table: string; column: string; rowId: string; reason: string };

export type RotationRow = {
  id: string;
  /** What is stored now, by column name. An update only happens while it is still the same. */
  stored: Record<string, string | null>;
  /** The columns to rewrite with the current key. Empty when the row is up to date. */
  changes: Record<string, string>;
  /** The values of the row and the indexes that it has with the current key, by property name. */
  values: Record<string, unknown>;
  problems: RotationProblem[];
};

export type RotationTableReport = { table: string; rows: number; values: number; pending: number };

export type RotationReport = { tables: RotationTableReport[]; problems: RotationProblem[] };

export type KeyRotationCommand = { apply: boolean; confirmTarget?: string };

export type KeyRotationSettings = {
  databaseUrl: string;
  /** The absolute path of a local database. */
  databaseFile?: string;
  token?: string;
  keys: RotationKeys;
  replicaPath?: string;
};

export type KeyRotationDeps = { client: Client; settings: KeyRotationSettings; log: (message: string) => void };
