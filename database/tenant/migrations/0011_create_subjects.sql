CREATE TABLE subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  -- Décimal exact, jamais de flottant (coefficients utilisés par les moyennes).
  coefficient NUMERIC(4,2) NOT NULL DEFAULT 1 CHECK (coefficient > 0 AND coefficient <= 20)
);
