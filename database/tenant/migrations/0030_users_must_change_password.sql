-- Comptes créés ou réinitialisés par un administrateur : mot de passe temporaire à changer dès la première connexion.
ALTER TABLE users
  ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN password_changed_at TIMESTAMPTZ;
