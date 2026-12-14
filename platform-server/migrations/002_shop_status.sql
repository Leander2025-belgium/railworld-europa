-- 9.4: winkel standaard gesloten (alleen testbetalingen; openen in het beheerpaneel), statusgeschiedenis voor de statuspagina.
INSERT INTO settings (key, value) VALUES ('shop', '{"enabled":false}') ON CONFLICT (key) DO NOTHING;
CREATE TABLE status_samples (
  at timestamptz NOT NULL DEFAULT now() PRIMARY KEY, api_ok boolean NOT NULL, db_ms int, p50_ms real, p99_ms real, errors int NOT NULL DEFAULT 0, requests int NOT NULL DEFAULT 0
);
CREATE INDEX saves_user_idx ON saves (user_id, updated_at DESC);
CREATE INDEX licenses_code_idx ON licenses (code_id) WHERE code_id IS NOT NULL;
CREATE INDEX license_activations_device_idx ON license_activations (device_id);
CREATE INDEX sessions_device_idx ON sessions (device_id) WHERE revoked_at IS NULL;
