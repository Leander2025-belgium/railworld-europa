-- 9.5 Store 3.0: betalingsherinneringen en automatisch annuleren van onbetaalde overschrijvingen.
-- Alleen toevoegend: bestaande bestellingen, licenties en instellingen blijven ongemoeid.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS reminders_sent int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_reminder_at timestamptz;
CREATE INDEX IF NOT EXISTS orders_awaiting_idx ON orders (created_at) WHERE status = 'awaiting_payment';
-- standaard: één herinnering na 7 dagen; annuleren 7 dagen na het einde van de betaaltermijn (die staat per bestelling in instructions.payWithinDays)
INSERT INTO settings (key, value) VALUES ('store_terms', '{"reminderDays":[7],"autoCancel":true,"graceDays":7}') ON CONFLICT (key) DO NOTHING;
