ALTER TABLE pluggy_account_links ADD balance_cents TEXT CONSTRAINT pluggy_account_links_balance_cents_encrypted CHECK (balance_cents IS NULL OR (typeof(balance_cents) = 'text' AND balance_cents LIKE 'pfc:v2:%'));
--> statement-breakpoint
ALTER TABLE pluggy_account_links ADD balance_collected_at TEXT CONSTRAINT pluggy_account_links_balance_collected_at_encrypted CHECK (balance_collected_at IS NULL OR (typeof(balance_collected_at) = 'text' AND balance_collected_at LIKE 'pfc:v2:%'));
--> statement-breakpoint
ALTER TABLE pluggy_account_links ADD balance_saved_at TEXT CONSTRAINT pluggy_account_links_balance_saved_at_encrypted CHECK (balance_saved_at IS NULL OR (typeof(balance_saved_at) = 'text' AND balance_saved_at LIKE 'pfc:v2:%'));
--> statement-breakpoint
ALTER TABLE recurring_templates ADD match_amount_percent TEXT CONSTRAINT recurring_templates_match_amount_percent_encrypted CHECK (match_amount_percent IS NULL OR (typeof(match_amount_percent) = 'text' AND match_amount_percent LIKE 'pfc:v2:%'));
--> statement-breakpoint
ALTER TABLE recurring_templates ADD match_day_window TEXT CONSTRAINT recurring_templates_match_day_window_encrypted CHECK (match_day_window IS NULL OR (typeof(match_day_window) = 'text' AND match_day_window LIKE 'pfc:v2:%'));
--> statement-breakpoint
CREATE TABLE recurring_paid_marks (
 id TEXT PRIMARY KEY NOT NULL,
 recurring_template_id TEXT NOT NULL REFERENCES recurring_templates(id) ON DELETE CASCADE,
 competence_month TEXT NOT NULL CHECK (competence_month LIKE 'pfc:v2:%'),
 competence_month_hash TEXT NOT NULL CHECK (length(competence_month_hash) = 64 AND competence_month_hash NOT GLOB '*[^0-9a-f]*'),
 created_at TEXT NOT NULL CHECK (created_at LIKE 'pfc:v2:%'),
 updated_at TEXT NOT NULL CHECK (updated_at LIKE 'pfc:v2:%')
);
--> statement-breakpoint
CREATE UNIQUE INDEX recurring_paid_marks_template_month_unique ON recurring_paid_marks(recurring_template_id, competence_month_hash);
