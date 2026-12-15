BEGIN;
DO $$
DECLARE t text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') INTO t
    FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('app_config', 'app_secrets', 'plans', 'schema_migrations');
  IF t IS NOT NULL THEN EXECUTE 'TRUNCATE TABLE ' || t || ' RESTART IDENTITY CASCADE'; END IF;
END $$;
INSERT INTO users(email, name, pw_salt, pw_hash) VALUES ('ameenim@gmail.com', 'Ameen Shafakoj', 'd51674cb738d69b93a4c5ece59d9aea4', '0079479f7e0c97bee2b5df0bfda430fc82a4d1a1c5b69641b9d8c561cfc449670ab2a95ad64de3657fefc4eadb68cb11e9491317c2ca6b7144cd4e4bae712ada');
INSERT INTO user_flags(user_id, is_super, status) SELECT id, true, 'active' FROM users WHERE email = 'ameenim@gmail.com';
INSERT INTO email_state(user_id, verified_at) SELECT id, now() FROM users WHERE email = 'ameenim@gmail.com';
INSERT INTO subscriptions(user_id, trial_start, trial_end) SELECT id, now(), now() + interval '15 days' FROM users WHERE email = 'ameenim@gmail.com';
COMMIT;
