ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS deletion_requested_at timestamptz;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_account_status_check,
  ADD CONSTRAINT profiles_account_status_check
    CHECK (account_status IN ('active', 'suspended', 'deletion_pending'));

CREATE INDEX IF NOT EXISTS profiles_deletion_requested_idx
  ON public.profiles (deletion_requested_at)
  WHERE account_status = 'deletion_pending';

CREATE OR REPLACE FUNCTION public.request_account_deletion()
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  deadline timestamptz := now() + interval '30 days';
BEGIN
  UPDATE public.profiles
  SET account_status = 'deletion_pending',
      deletion_requested_at = deadline
  WHERE id = auth.uid();
  RETURN deadline;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_account_deletion()
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  UPDATE public.profiles
  SET account_status = 'active',
      deletion_requested_at = NULL
  WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.suspend_account()
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  UPDATE public.profiles
  SET account_status = 'suspended',
      deletion_requested_at = NULL
  WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.reactivate_account()
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  UPDATE public.profiles
  SET account_status = 'active',
      deletion_requested_at = NULL
  WHERE id = auth.uid()
$$;

GRANT EXECUTE ON FUNCTION public.request_account_deletion() TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_account_deletion() TO authenticated;
GRANT EXECUTE ON FUNCTION public.suspend_account() TO authenticated;
GRANT EXECUTE ON FUNCTION public.reactivate_account() TO authenticated;

-- Run this function from a trusted scheduled job (for example Supabase Cron).
-- It intentionally does not run from the browser because deleting auth.users
-- requires service-role privileges.
CREATE OR REPLACE FUNCTION public.expire_account_deletions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted integer;
BEGIN
  WITH expired AS (
    SELECT id
    FROM public.profiles
    WHERE account_status = 'deletion_pending'
      AND deletion_requested_at IS NOT NULL
      AND deletion_requested_at <= now()
  )
  DELETE FROM auth.users
  WHERE id IN (SELECT id FROM expired);
  GET DIAGNOSTICS deleted = ROW_COUNT;
  RETURN deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_account_deletions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_account_deletions() TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ping-expire-account-deletions') THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'ping-expire-account-deletions';
  END IF;
  PERFORM cron.schedule(
    'ping-expire-account-deletions',
    '0 3 * * *',
    'SELECT public.expire_account_deletions();'
  );
END;
$$;
