CREATE TABLE subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price_monthly NUMERIC(14,2) NOT NULL CHECK (price_monthly >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  max_students INTEGER,
  max_campuses INTEGER,
  features JSONB NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);
