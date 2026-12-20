-- 9.7 Mail 2.0: wachtrij met herpogingen en diagnose. Alleen toevoegend.
-- Na verzending of vervallen wordt de inhoud (met eventuele links/tokens) gewist en het adres gemaskeerd (gegevensminimalisatie).
CREATE TABLE IF NOT EXISTS mail_outbox (
  id bigserial PRIMARY KEY,
  kind text NOT NULL,
  to_addr text NOT NULL,
  locale text NOT NULL DEFAULT 'nl',
  status text NOT NULL CHECK (status IN ('sent', 'retry', 'failed', 'expired')),
  attempts int NOT NULL DEFAULT 0,
  next_at timestamptz,
  expires_at timestamptz NOT NULL,
  body jsonb,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX IF NOT EXISTS mail_outbox_due_idx ON mail_outbox (next_at) WHERE status = 'retry';
CREATE INDEX IF NOT EXISTS mail_outbox_created_idx ON mail_outbox (created_at);
