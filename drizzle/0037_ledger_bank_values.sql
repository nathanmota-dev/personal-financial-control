ALTER TABLE pluggy_import_ledger ADD bank_amount_cents TEXT CONSTRAINT pluggy_import_ledger_bank_amount_cents_encrypted CHECK (bank_amount_cents IS NULL OR (typeof(bank_amount_cents) = 'text' AND bank_amount_cents LIKE 'pfc:v2:%'));
--> statement-breakpoint
ALTER TABLE pluggy_import_ledger ADD bank_transaction_date TEXT CONSTRAINT pluggy_import_ledger_bank_transaction_date_encrypted CHECK (bank_transaction_date IS NULL OR (typeof(bank_transaction_date) = 'text' AND bank_transaction_date LIKE 'pfc:v2:%'));
--> statement-breakpoint
ALTER TABLE pluggy_import_ledger ADD external_account_id TEXT CONSTRAINT pluggy_import_ledger_external_account_id_encrypted CHECK (external_account_id IS NULL OR (typeof(external_account_id) = 'text' AND external_account_id LIKE 'pfc:v2:%'));
