-- RailWorld Europe 9.4 – kernschema: accounts, sessies, apparaten, licenties, saves, betalingen, beheer, support.
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL UNIQUE CHECK (length(email) <= 254),
  username citext NOT NULL UNIQUE CHECK (username ~ '^[A-Za-z0-9_.-]{3,24}$'),
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'player' CHECK (role IN ('player','support','admin','owner')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','deleted')),
  email_verified_at timestamptz,
  locale text NOT NULL DEFAULT 'nl' CHECK (locale IN ('nl','en','fr','de')),
  avatar bytea, avatar_type text,
  totp_secret_enc text, totp_enabled_at timestamptz,
  failed_logins int NOT NULL DEFAULT 0, locked_until timestamptz,
  blocked_reason text,
  deletion_requested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), last_login_at timestamptz
);
CREATE INDEX users_created_idx ON users (created_at);
CREATE INDEX users_role_idx ON users (role) WHERE role <> 'player';

CREATE TABLE recovery_codes (
  id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash text NOT NULL, used_at timestamptz
);
CREATE INDEX recovery_codes_user_idx ON recovery_codes (user_id);

CREATE TABLE devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id text NOT NULL, name text NOT NULL, platform text NOT NULL,
  first_seen timestamptz NOT NULL DEFAULT now(), last_seen timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
  UNIQUE (user_id, client_id)
);

CREATE TABLE sessions (
  id text PRIMARY KEY,                       -- SHA-256 van het token; het token zelf wordt nooit opgeslagen
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('web','desktop')),
  device_id uuid REFERENCES devices(id) ON DELETE SET NULL,
  csrf text NOT NULL,
  mfa_ok boolean NOT NULL DEFAULT false,     -- tweede factor voldaan (of niet vereist)
  pending_mfa boolean NOT NULL DEFAULT false,-- wachtwoord correct, tweede factor nog nodig
  user_agent text, ip_prefix text,
  created_at timestamptz NOT NULL DEFAULT now(), last_seen timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE INDEX sessions_user_idx ON sessions (user_id) WHERE revoked_at IS NULL;
CREATE INDEX sessions_seen_idx ON sessions (last_seen);

CREATE TABLE login_events (
  id bigserial PRIMARY KEY, user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  success boolean NOT NULL, reason text NOT NULL, ip_prefix text, user_agent text, at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_events_user_idx ON login_events (user_id, at DESC);
CREATE INDEX login_events_at_idx ON login_events (at);

CREATE TABLE email_tokens (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify','reset')),
  expires_at timestamptz NOT NULL, used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_tokens_user_idx ON email_tokens (user_id, purpose);

CREATE TABLE audit_log (
  id bigserial PRIMARY KEY, actor_id uuid REFERENCES users(id) ON DELETE SET NULL, action text NOT NULL,
  target_type text, target_id text, data jsonb NOT NULL DEFAULT '{}', ip_prefix text, at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_at_idx ON audit_log (at DESC);
CREATE INDEX audit_log_target_idx ON audit_log (target_type, target_id);

-- licenties ------------------------------------------------------------------------------------------------------------
CREATE TABLE license_types (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9_-]{2,32}$'), name text NOT NULL,
  entitlements jsonb NOT NULL DEFAULT '[]',   -- bv. ["play","route:oostende-brussel","train:nmbs_m7"] of ["play","pack:*","train:*"]
  device_limit int NOT NULL DEFAULT 3 CHECK (device_limit BETWEEN 0 AND 100),
  default_days int CHECK (default_days IS NULL OR default_days > 0),  -- NULL = permanent
  save_slots int NOT NULL DEFAULT 5, rank int NOT NULL DEFAULT 0, active boolean NOT NULL DEFAULT true,
  description text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE license_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code_hash text NOT NULL UNIQUE, hint text NOT NULL,
  type_id text NOT NULL REFERENCES license_types(id), days int CHECK (days IS NULL OR days > 0),
  max_uses int NOT NULL DEFAULT 1 CHECK (max_uses > 0), uses int NOT NULL DEFAULT 0,
  expires_at timestamptz, batch text, note text, created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz
);
CREATE INDEX license_codes_batch_idx ON license_codes (batch);

CREATE TABLE licenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type_id text NOT NULL REFERENCES license_types(id),
  source text NOT NULL CHECK (source IN ('code','admin','free','purchase','dev')),
  starts_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz,
  revoked_at timestamptz, revoke_reason text, code_id uuid REFERENCES license_codes(id) ON DELETE SET NULL,
  order_id uuid, created_by uuid REFERENCES users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX licenses_user_idx ON licenses (user_id);
CREATE INDEX licenses_expiry_idx ON licenses (expires_at) WHERE revoked_at IS NULL;

CREATE TABLE license_history (
  id bigserial PRIMARY KEY, license_id uuid NOT NULL REFERENCES licenses(id) ON DELETE CASCADE, user_id uuid NOT NULL,
  action text NOT NULL, data jsonb NOT NULL DEFAULT '{}', actor_id uuid, at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX license_history_license_idx ON license_history (license_id, at);

CREATE TABLE license_activations (
  license_id uuid NOT NULL REFERENCES licenses(id) ON DELETE CASCADE, device_id uuid NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  activated_at timestamptz NOT NULL DEFAULT now(), last_check timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
  PRIMARY KEY (license_id, device_id)
);

-- cloud saves ----------------------------------------------------------------------------------------------------------
CREATE TABLE saves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot text NOT NULL CHECK (slot ~ '^[A-Za-z0-9_-]{1,32}$'), name text NOT NULL DEFAULT '',
  version int NOT NULL DEFAULT 1, data bytea NOT NULL, size int NOT NULL, sha256 text NOT NULL,
  summary jsonb NOT NULL DEFAULT '{}', device_id uuid REFERENCES devices(id) ON DELETE SET NULL,
  client_time timestamptz, updated_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, slot)
);
CREATE TABLE save_versions (
  id bigserial PRIMARY KEY, save_id uuid NOT NULL REFERENCES saves(id) ON DELETE CASCADE, version int NOT NULL,
  data bytea NOT NULL, size int NOT NULL, sha256 text NOT NULL, summary jsonb NOT NULL DEFAULT '{}',
  kind text NOT NULL DEFAULT 'auto' CHECK (kind IN ('auto','manual','restore_point','conflict')), label text,
  device_id uuid, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (save_id, version, kind)
);
CREATE INDEX save_versions_save_idx ON save_versions (save_id, created_at DESC);

-- betalingen (alleen testmodus in 9.4) ------------------------------------------------------------------------------------
CREATE TABLE products (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9_-]{2,40}$'), name text NOT NULL, license_type_id text NOT NULL REFERENCES license_types(id),
  days int, price_cents int NOT NULL CHECK (price_cents >= 0), currency text NOT NULL DEFAULT 'EUR', active boolean NOT NULL DEFAULT true,
  description text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE discount_codes (
  code citext PRIMARY KEY, percent int CHECK (percent BETWEEN 1 AND 100), amount_cents int CHECK (amount_cents > 0),
  max_uses int, uses int NOT NULL DEFAULT 0, expires_at timestamptz, active boolean NOT NULL DEFAULT true,
  CHECK ((percent IS NULL) <> (amount_cents IS NULL))
);
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  product_id text NOT NULL REFERENCES products(id), amount_cents int NOT NULL, currency text NOT NULL,
  discount_code citext, status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','pending','paid','failed','canceled','expired','refunded')),
  provider text NOT NULL, provider_ref text, test_mode boolean NOT NULL DEFAULT true, billing jsonb NOT NULL DEFAULT '{}',
  license_id uuid REFERENCES licenses(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz, refunded_at timestamptz,
  UNIQUE (provider, provider_ref)
);
CREATE INDEX orders_user_idx ON orders (user_id, created_at DESC);
CREATE TABLE webhook_events (
  provider text NOT NULL, event_id text NOT NULL, received_at timestamptz NOT NULL DEFAULT now(), result text,
  PRIMARY KEY (provider, event_id)
);

-- gamebeheer en inhoud ----------------------------------------------------------------------------------------------------
CREATE TABLE settings (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid);
CREATE TABLE game_versions (
  id serial PRIMARY KEY, version text NOT NULL UNIQUE, channel text NOT NULL DEFAULT 'stable' CHECK (channel IN ('stable','beta')),
  notes text NOT NULL DEFAULT '', published_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE content_flags (
  kind text NOT NULL CHECK (kind IN ('route','train','pack')), id text NOT NULL,
  enabled boolean NOT NULL DEFAULT true, entitlement text, note text, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, id)
);
CREATE TABLE news (
  id serial PRIMARY KEY, slug text NOT NULL, lang text NOT NULL CHECK (lang IN ('nl','en','fr','de')), title text NOT NULL, body text NOT NULL,
  published_at timestamptz, author_id uuid REFERENCES users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (slug, lang)
);
CREATE TABLE announcements (
  id serial PRIMARY KEY, message text NOT NULL, level text NOT NULL DEFAULT 'info' CHECK (level IN ('info','warning','maintenance')),
  starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz, created_by uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE downloads (
  id bigserial PRIMARY KEY, user_id uuid REFERENCES users(id) ON DELETE SET NULL, file text NOT NULL, at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX downloads_at_idx ON downloads (at);

-- support ----------------------------------------------------------------------------------------------------------------
CREATE TABLE tickets (
  id serial PRIMARY KEY, user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('support','bug','feedback','report')), subject text NOT NULL CHECK (length(subject) <= 200),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','answered','closed')),
  meta jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tickets_status_idx ON tickets (status, updated_at DESC);
CREATE INDEX tickets_user_idx ON tickets (user_id);
CREATE TABLE ticket_messages (
  id serial PRIMARY KEY, ticket_id int NOT NULL REFERENCES tickets(id) ON DELETE CASCADE, author_id uuid REFERENCES users(id) ON DELETE SET NULL,
  staff boolean NOT NULL DEFAULT false, body text NOT NULL CHECK (length(body) <= 10000), created_at timestamptz NOT NULL DEFAULT now()
);

-- statistieken (speeltijd, kilometers) voor profiel en dashboard
CREATE TABLE play_stats (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, seconds bigint NOT NULL DEFAULT 0, km double precision NOT NULL DEFAULT 0,
  sessions int NOT NULL DEFAULT 0, last_play timestamptz
);

-- standaardlicentietypes (aanpasbaar in het beheerpaneel). Rechten:
--   play            online game openen       route:<id> / pack:<land> / pack:*   routes en hun wereldgegevens
--   train:<id> / train:*   treinmodellen    downloads:desktop   EXE/AppImage    beta   bètafuncties    dev   ontwikkelaarsfuncties
INSERT INTO license_types (id, name, entitlements, device_limit, default_days, save_slots, rank, description) VALUES
 ('demo', 'Demo', '["play","route:oostende-brussel","route:brugge-knokke","train:nmbs_m7","train:nmbs_am96","train:nmbs_hle18"]', 2, 14, 1, 10, 'Proefversie: Oostende–Brussel en Brugge–Knokke met enkele NMBS-treinen.'),
 ('beta', 'Beta', '["play","pack:*","train:*","beta","downloads:desktop"]', 3, 90, 5, 20, 'Bètatester: alle routes en treinen, bètafuncties.'),
 ('standard', 'Standard', '["play","pack:BE","pack:NL","pack:LU","pack:DE","pack:FR","train:*","downloads:desktop"]', 3, NULL, 5, 30, 'Standaardeditie: Benelux, Duitsland en Frankrijk.'),
 ('premium', 'Premium', '["play","pack:*","train:*","downloads:desktop","premium"]', 5, NULL, 20, 40, 'Alle routes, alle treinen en premiumfuncties.'),
 ('developer', 'Developer', '["play","pack:*","train:*","downloads:desktop","beta","dev"]', 10, NULL, 50, 90, 'Ontwikkelaar: alles, inclusief ontwikkelfuncties.'),
 ('custom', 'Custom', '["play"]', 3, NULL, 5, 5, 'Vrij samen te stellen.');

INSERT INTO settings (key, value) VALUES
 ('maintenance', '{"enabled":false,"message":""}'),
 ('registration', '{"open":true}'),
 ('beta_features', '{}'),
 ('free_license_on_signup', '{"type":null,"days":null}');

INSERT INTO products (id, name, license_type_id, days, price_cents, description) VALUES
 ('standard', 'RailWorld Europe Standard', 'standard', NULL, 2999, 'Permanente licentie (testprijs).'),
 ('premium', 'RailWorld Europe Premium', 'premium', NULL, 4999, 'Permanente licentie (testprijs).'),
 ('premium-30', 'Premium – 30 dagen', 'premium', 30, 499, 'Tijdelijke licentie (testprijs).');
