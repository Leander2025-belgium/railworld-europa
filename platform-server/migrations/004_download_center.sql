-- 9.5: Download Center. Alleen toevoegingen; bestaande accounts, licenties, bestellingen, saves en downloadlogs blijven ongewijzigd.

-- gepubliceerde installatiebestanden (Windows-installer, Linux AppImage/DEB, volledige ZIP) met echte grootte en SHA-256
CREATE TABLE IF NOT EXISTS releases (
  id serial PRIMARY KEY,
  version text NOT NULL CHECK (version ~ '^[0-9]{1,3}(\.[0-9]{1,4}){1,3}(-[A-Za-z0-9.]{1,20})?$'),
  platform text NOT NULL CHECK (platform IN ('windows-x64','linux-appimage','linux-deb','zip-full')),
  channel text NOT NULL DEFAULT 'stable' CHECK (channel IN ('stable','beta')),
  file text NOT NULL UNIQUE CHECK (file ~ '^[A-Za-z0-9._-]{1,120}$'),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  entitlement text NOT NULL DEFAULT 'downloads:desktop',
  code_signed boolean NOT NULL DEFAULT false,         -- alleen true als het bestand echt met een codesigning-certificaat ondertekend is
  notes jsonb NOT NULL DEFAULT '{}',                  -- wijzigingen per taal {nl,en,fr,de}
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','revoked')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz, revoked_at timestamptz, revoke_reason text,
  UNIQUE (platform, channel, version)
);
CREATE INDEX IF NOT EXISTS releases_pub_idx ON releases (platform, channel, status, published_at DESC);

-- hervatbare uploads vanuit het Control Center (stukken van max. 32 MiB; de server bewaart hoeveel bytes er al zijn)
CREATE TABLE IF NOT EXISTS uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file text NOT NULL CHECK (file ~ '^[A-Za-z0-9._-]{1,120}$'),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  received_bytes bigint NOT NULL DEFAULT 0 CHECK (received_bytes >= 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','complete','aborted')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS uploads_status_idx ON uploads (status, updated_at);

-- downloadlog koppelen aan een release (oude rijen houden release_id NULL)
ALTER TABLE downloads ADD COLUMN IF NOT EXISTS release_id int REFERENCES releases(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS downloads_release_idx ON downloads (release_id, at);

-- standaardinstellingen (aanpasbaar in het Control Center)
INSERT INTO settings (key, value) VALUES ('downloads', '{"perDownloadKBs":0,"maxConcurrent":12,"perUserConcurrent":2,"linkMinutes":15,"minFreeGB":5}')
  ON CONFLICT (key) DO NOTHING;
