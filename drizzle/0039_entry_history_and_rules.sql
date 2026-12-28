ALTER TABLE transactions ADD refund_category_id TEXT REFERENCES categories(id) ON DELETE RESTRICT;
--> statement-breakpoint
CREATE INDEX transactions_refund_category_idx ON transactions(refund_category_id);
--> statement-breakpoint
ALTER TABLE pluggy_category_rules ADD match_type TEXT CONSTRAINT pluggy_category_rules_match_type_encrypted CHECK (match_type IS NULL OR (typeof(match_type) = 'text' AND match_type LIKE 'pfc:v2:%'));
--> statement-breakpoint
DROP INDEX pluggy_category_rules_description_direction_unique;
--> statement-breakpoint
CREATE UNIQUE INDEX pluggy_category_rules_description_direction_unique ON pluggy_category_rules(normalized_description_hash, direction_hash) WHERE match_type IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX pluggy_category_rules_contains_direction_unique ON pluggy_category_rules(normalized_description_hash, direction_hash) WHERE match_type IS NOT NULL;
--> statement-breakpoint
CREATE TABLE pluggy_transfer_holds (
 id TEXT PRIMARY KEY NOT NULL,
 transfer_id TEXT NOT NULL,
 known_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 direction TEXT NOT NULL CHECK (direction LIKE 'pfc:v2:%'),
 amount_cents TEXT NOT NULL CHECK (amount_cents LIKE 'pfc:v2:%'),
 transfer_date TEXT NOT NULL CHECK (transfer_date LIKE 'pfc:v2:%'),
 created_at TEXT NOT NULL CHECK (created_at LIKE 'pfc:v2:%'),
 updated_at TEXT NOT NULL CHECK (updated_at LIKE 'pfc:v2:%')
);
--> statement-breakpoint
CREATE UNIQUE INDEX pluggy_transfer_holds_transfer_unique ON pluggy_transfer_holds(transfer_id);
--> statement-breakpoint
CREATE TABLE change_history (
 id TEXT PRIMARY KEY NOT NULL,
 entity_type TEXT NOT NULL CHECK (entity_type LIKE 'pfc:v2:%'),
 entity_id TEXT NOT NULL,
 action TEXT NOT NULL CHECK (action LIKE 'pfc:v2:%'),
 origin TEXT NOT NULL CHECK (origin LIKE 'pfc:v2:%'),
 previous_value TEXT CHECK (previous_value IS NULL OR previous_value LIKE 'pfc:v2:%'),
 new_value TEXT CHECK (new_value IS NULL OR new_value LIKE 'pfc:v2:%'),
 reverts_id TEXT REFERENCES change_history(id) ON DELETE SET NULL,
 created_at TEXT NOT NULL CHECK (created_at LIKE 'pfc:v2:%'),
 updated_at TEXT NOT NULL CHECK (updated_at LIKE 'pfc:v2:%'),
 CHECK (previous_value IS NOT NULL OR new_value IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX change_history_entity_idx ON change_history(entity_id);
--> statement-breakpoint
CREATE UNIQUE INDEX change_history_reverts_unique ON change_history(reverts_id);
