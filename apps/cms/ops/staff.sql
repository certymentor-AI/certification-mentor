-- Stop the CMS first. One-time conversion for the existing local Payload database.
BEGIN;
LOCK TABLE users IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM users WHERE role::text NOT IN ('admin','author')) THEN
 RAISE EXCEPTION 'Assign legacy staff accounts explicitly before migration';
 END IF;
END $$;
ALTER TYPE enum_users_role RENAME TO retired_users_role;
CREATE TYPE enum_users_role AS ENUM ('author','admin');
ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
ALTER TABLE users ALTER COLUMN role TYPE enum_users_role USING role::text::enum_users_role;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'author';
DROP TYPE retired_users_role;
ALTER TABLE users ADD COLUMN active boolean NOT NULL DEFAULT true;
DELETE FROM users_sessions;
INSERT INTO audit_events(actor,action,target) VALUES ('server:migration','Require MFA and revoke previous sessions','users');
COMMIT;
