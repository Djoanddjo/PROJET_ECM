CREATE TABLE platform_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);
CREATE TABLE platform_user_roles (
  user_id UUID NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES platform_roles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);
