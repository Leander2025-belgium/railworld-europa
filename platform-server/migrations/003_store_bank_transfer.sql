-- 9.4.1: RailWorld Store met handmatige bankoverschrijving.
-- Alleen toevoegingen; bestaande accounts, licenties, saves en bestellingen blijven ongewijzigd (oude statussen blijven geldig).

-- bestelstatussen: nieuwe statussen voor overschrijvingen naast de bestaande (historische) waarden
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN
  ('created','pending','paid','failed','canceled','expired','refunded',
   'awaiting_payment','payment_received','license_active','cancelled'));

CREATE SEQUENCE IF NOT EXISTS order_no_seq START 1001;
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS order_no text,                         -- RW-2026-001001
  ADD COLUMN IF NOT EXISTS payment_ref text,                      -- gestructureerde mededeling, alleen cijfers (12)
  ADD COLUMN IF NOT EXISTS instructions jsonb,                    -- momentopname van begunstigde/IBAN/BIC/verkoper bij het bestellen
  ADD COLUMN IF NOT EXISTS product_snapshot jsonb,                -- naam, prijs, licentietype bij het bestellen
  ADD COLUMN IF NOT EXISTS consent jsonb,                         -- akkoord voorwaarden + directe levering digitale inhoud
  ADD COLUMN IF NOT EXISTS received_at timestamptz,
  ADD COLUMN IF NOT EXISTS activated_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS confirmation_no text,                  -- nummer van de betalingsbevestiging
  ADD COLUMN IF NOT EXISTS mail_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS orders_order_no_idx ON orders (order_no) WHERE order_no IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS orders_payment_ref_idx ON orders (payment_ref) WHERE payment_ref IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS orders_confirmation_no_idx ON orders (confirmation_no) WHERE confirmation_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status, created_at DESC);

-- geregistreerde betalingen en terugbetalingen (handmatig door de beheerder, na eigen controle van de bankrekening)
CREATE TABLE IF NOT EXISTS order_payments (
  id bigserial PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('payment','refund')),
  amount_cents int NOT NULL CHECK (amount_cents > 0), currency text NOT NULL,
  bank_date date, payer_name text, reference_seen text, ref_override boolean NOT NULL DEFAULT false, note text,
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL, recorded_at timestamptz NOT NULL DEFAULT now()
);
-- één betaling en één terugbetaling per bestelling: een tweede bevestiging faalt ook op databaseniveau
CREATE UNIQUE INDEX IF NOT EXISTS order_payments_once_idx ON order_payments (order_id, kind);

-- producten: editie-informatie voor de winkel
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS features jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS sort int NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS highlight boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- standaardedities. Bestaande producten alleen bijwerken als ze nog de oorspronkelijke testteksten hebben (niet door de beheerder aangepast).
INSERT INTO products (id, name, license_type_id, days, price_cents, description, features, sort, active)
VALUES ('demo', 'Demo Edition', 'demo', NULL, 0, 'Gratis proefversie: Oostende–Brussel en Brugge–Knokke met enkele NMBS-treinen.',
        '["2 Belgische routes","NMBS M7, AM96 en HLE 18","14 dagen","1 cloud save"]', 10, true)
ON CONFLICT (id) DO NOTHING;
UPDATE products SET name = 'Standard Edition', description = 'Benelux, Duitsland en Frankrijk met alle treinen. Permanente licentie.',
  features = '["Routes in BE, NL, LU, DE en FR","Alle treintypes","Desktopdownloads","3 apparaten, 5 cloud saves"]', sort = 20
  WHERE id = 'standard' AND description = 'Permanente licentie (testprijs).';
UPDATE products SET name = 'Premium Edition', description = 'Alle routes in alle landen, alle treinen en premiumfuncties. Permanente licentie.',
  features = '["Alle routes in alle landen","Alle treintypes","Premiumfuncties","5 apparaten, 20 cloud saves"]', sort = 30, highlight = true
  WHERE id = 'premium' AND description = 'Permanente licentie (testprijs).';
UPDATE products SET active = false, sort = 90 WHERE id = 'premium-30' AND description = 'Tijdelijke licentie (testprijs).';

-- winkel: standaard GESLOTEN. Openen kan alleen de eigenaar, na de verplichte controles (zie routes/store.mjs).
UPDATE settings SET value = '{"enabled":false}' WHERE key = 'shop';
INSERT INTO settings (key, value) VALUES ('shop', '{"enabled":false}') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('store_bank', '{}') ON CONFLICT (key) DO NOTHING;              -- begunstigde, IBAN, BIC (alleen via beheer)
INSERT INTO settings (key, value) VALUES ('store_seller', '{}') ON CONFLICT (key) DO NOTHING;            -- verkopergegevens (consumentenrecht)
INSERT INTO settings (key, value) VALUES ('commercial_checklist', '{}') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('commercial_sources', '{}') ON CONFLICT (key) DO NOTHING;      -- bronnen met schriftelijke toestemming
