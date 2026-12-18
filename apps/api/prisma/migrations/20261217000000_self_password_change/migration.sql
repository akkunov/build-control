-- C4: narrowly scoped password replacement, without granting account UPDATE.
BEGIN;
ALTER TABLE public."auth_security_event"
  DROP CONSTRAINT "auth_security_event_kind_check",
  ADD CONSTRAINT "auth_security_event_kind_check"
    CHECK ("kind" IN ('SESSIONS_REVOKED', 'PASSWORD_CHANGED'));

-- The application verifies the current password with Better Auth under the
-- shared identity lock. This function enforces the live session, actor,
-- credential compare-and-swap and active IAM membership at the DB boundary.
CREATE FUNCTION public.bc_replace_own_password(
  p_actor UUID,
  p_session TEXT,
  p_previous_hash TEXT,
  p_next_hash TEXT
) RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  changed INTEGER;
  revoked INTEGER;
  actor_email TEXT;
BEGIN
  IF session_user <> 'foundation_auth'
    OR p_previous_hash IS NULL OR p_next_hash IS NULL
    OR length(p_next_hash) NOT BETWEEN 1 AND 1024
    OR p_previous_hash = p_next_hash THEN
    RETURN 0;
  END IF;

  SELECT "email" INTO actor_email
  FROM public."ba_user" WHERE "id" = p_actor;
  IF NOT FOUND OR NOT pg_try_advisory_xact_lock(
    hashtextextended(actor_email, 172934)
  ) THEN RETURN 0; END IF;

  PERFORM 1
  FROM public."ba_session" AS s
  JOIN public."ba_user" AS profile ON profile."id" = s."user_id"
  JOIN public."iam_user" AS u ON u."id" = s."user_id"
  WHERE s."id" = p_session AND s."user_id" = p_actor
    AND s."expires_at" > clock_timestamp()
    AND profile."email_verified" AND u."is_active"
    AND NOT EXISTS (
      SELECT 1 FROM public."iam_system_admin" AS sa
      WHERE sa."user_id" = p_actor
    )
    AND EXISTS (
      SELECT 1 FROM public."iam_membership" AS m
      JOIN public."iam_organization" AS org ON org."id" = m."tenant_id"
      JOIN public."iam_membership_role" AS mr
        ON mr."tenant_id" = m."tenant_id"
        AND mr."membership_id" = m."id"
      WHERE m."user_id" = p_actor AND m."is_active" AND org."is_active"
    )
  FOR UPDATE OF s;
  IF NOT FOUND THEN RETURN 0; END IF;

  UPDATE public."ba_account"
  SET "password" = p_next_hash, "updated_at" = clock_timestamp()
  WHERE "user_id" = p_actor AND "account_id" = p_actor::text
    AND "provider_id" = 'credential' AND "password" = p_previous_hash;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed = 0 THEN RETURN 0; END IF;
  IF changed <> 1 THEN RAISE EXCEPTION 'Credential invariant failed'; END IF;

  DELETE FROM public."auth_recovery_code" WHERE "user_id" = p_actor;
  DELETE FROM public."ba_session" WHERE "user_id" = p_actor;
  GET DIAGNOSTICS revoked = ROW_COUNT;
  IF revoked < 1 THEN RAISE EXCEPTION 'Session invariant failed'; END IF;
  INSERT INTO public."auth_security_event" ("id", "actor_id", "kind", "session_count")
  VALUES (gen_random_uuid(), p_actor, 'PASSWORD_CHANGED', revoked);
  RETURN revoked;
END;
$$;
REVOKE ALL ON FUNCTION public.bc_replace_own_password(UUID, TEXT, TEXT, TEXT)
  FROM PUBLIC, foundation_runtime, foundation_identity;
GRANT EXECUTE ON FUNCTION public.bc_replace_own_password(UUID, TEXT, TEXT, TEXT)
  TO foundation_auth;
COMMIT;
