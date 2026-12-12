CREATE TABLE platform_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT
);
CREATE TABLE platform_role_permissions (
  role_id UUID NOT NULL REFERENCES platform_roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES platform_permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);
