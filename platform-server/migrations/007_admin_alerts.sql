-- 9.7 Control Center 4.0: storingsmeldingen (schijfruimte, back-ups, gezondheidscontroles, e-mail). Alleen toevoegend.
-- Eén rij per soort storing (key); een melding wordt één keer gemaild per open periode en automatisch afgesloten wanneer de oorzaak weg is.
CREATE TABLE IF NOT EXISTS admin_alerts (
  key text PRIMARY KEY CHECK (length(key) <= 200),
  level text NOT NULL CHECK (level IN ('warn', 'error')),
  message text NOT NULL CHECK (length(message) <= 500),
  data jsonb,
  first_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  notified_at timestamptz,
  acked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  acked_at timestamptz
);
CREATE INDEX IF NOT EXISTS admin_alerts_open_idx ON admin_alerts (last_at) WHERE resolved_at IS NULL;
