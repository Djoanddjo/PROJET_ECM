CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,61}$'),
  name TEXT NOT NULL,
  country CHAR(2) NOT NULL DEFAULT 'CM',
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  default_locale TEXT NOT NULL DEFAULT 'fr' CHECK (default_locale IN ('fr','en')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','provisioning','active','suspended','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
