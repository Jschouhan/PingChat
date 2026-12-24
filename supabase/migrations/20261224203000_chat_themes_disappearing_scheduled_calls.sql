BEGIN;

DO $preflight$
DECLARE
  settings_oid regclass := to_regclass('public.chat_member_settings');
  messages_oid regclass := to_regclass('public.messages');
  attachments_oid regclass := to_regclass('public.attachments');
  storage_objects_oid regclass := to_regclass('storage.objects');
  chat_members_oid regclass := to_regclass('public.chat_members');
  overview_fn regprocedure := to_regprocedure('public.get_chat_overview()');
  theme_constraint text;
  invalid_theme_count bigint;
BEGIN
  IF to_regclass('public.chats') IS NULL OR settings_oid IS NULL
    OR messages_oid IS NULL OR attachments_oid IS NULL
    OR storage_objects_oid IS NULL THEN
    RAISE EXCEPTION 'Preflight failed: expected PingChat base tables are missing';
  END IF;

  IF chat_members_oid IS NULL THEN
    RAISE EXCEPTION 'Preflight failed: public.chat_members is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_index i
    WHERE i.indrelid = chat_members_oid
      AND i.indisunique
      AND i.indisvalid
      AND i.indisready
      AND i.indpred IS NULL
      AND i.indexprs IS NULL
      AND i.indnkeyatts = 2
      AND i.indkey[0] = (
        SELECT a.attnum
        FROM pg_attribute a
        WHERE a.attrelid = chat_members_oid
          AND a.attname = 'chat_id'
          AND a.attnum > 0
          AND NOT a.attisdropped
      )
      AND i.indkey[1] = (
        SELECT a.attnum
        FROM pg_attribute a
        WHERE a.attrelid = chat_members_oid
          AND a.attname = 'user_id'
          AND a.attnum > 0
          AND NOT a.attisdropped
      )
  ) THEN
    RAISE EXCEPTION 'Preflight failed: chat_members(chat_id, user_id) lacks a valid unique index required by scheduled_calls';
  END IF;

  IF overview_fn IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    WHERE p.oid = overview_fn::oid
      AND p.proretset
      AND p.prorettype = 'record'::regtype
      AND p.proargmodes = ARRAY[
        't'::"char", 't'::"char", 't'::"char", 't'::"char", 't'::"char",
        't'::"char", 't'::"char", 't'::"char", 't'::"char", 't'::"char",
        't'::"char", 't'::"char", 't'::"char", 't'::"char", 't'::"char",
        't'::"char", 't'::"char"
      ]
      AND p.proargnames = ARRAY[
        'chat_id', 'chat_type', 'name', 'avatar_url', 'last_message_at',
        'pinned_at', 'other_user_id', 'other_display_name', 'other_avatar_url',
        'other_last_seen', 'last_content', 'last_type', 'last_sender_id',
        'last_created_at', 'last_deleted_at', 'unread_count',
        'other_user_available'
      ]::text[]
      AND p.proallargtypes = ARRAY[
        'uuid'::regtype::oid,
        'public.chat_type'::regtype::oid,
        'text'::regtype::oid,
        'text'::regtype::oid,
        'timestamptz'::regtype::oid,
        'timestamptz'::regtype::oid,
        'uuid'::regtype::oid,
        'text'::regtype::oid,
        'text'::regtype::oid,
        'timestamptz'::regtype::oid,
        'text'::regtype::oid,
        'public.message_type'::regtype::oid,
        'uuid'::regtype::oid,
        'timestamptz'::regtype::oid,
        'timestamptz'::regtype::oid,
        'bigint'::regtype::oid,
        'boolean'::regtype::oid
      ]::oid[]
  ) THEN
    RAISE EXCEPTION 'Preflight failed: existing get_chat_overview() return signature is incompatible with CREATE OR REPLACE';
  END IF;

  IF to_regclass('public.scheduled_calls') IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: scheduled_calls already exists; inspect it before reconciling';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM supabase_migrations.schema_migrations
    WHERE version = '20261224203000'
  ) THEN
    RAISE EXCEPTION 'Preflight failed: this forward migration is already recorded';
  END IF;

  IF EXISTS (
      SELECT 1 FROM pg_attribute
      WHERE attrelid = 'public.chats'::regclass
        AND attname = 'disappearing_after_seconds'
        AND attnum > 0 AND NOT attisdropped
    )
    OR EXISTS (
      SELECT 1 FROM pg_attribute
      WHERE attrelid = messages_oid
        AND attname = 'expires_at'
        AND attnum > 0 AND NOT attisdropped
    ) THEN
    RAISE EXCEPTION 'Preflight failed: disappearing-message columns already exist; inspect before reconciling';
  END IF;

  IF to_regprocedure('private.is_active_account(uuid)') IS NULL
    OR to_regprocedure('private.is_chat_member(uuid,uuid)') IS NULL
    OR to_regprocedure('private.is_chat_admin(uuid,uuid)') IS NULL
    OR to_regprocedure('private.is_message_hidden(uuid,uuid)') IS NULL
    OR to_regprocedure('private.chat_history_cleared_at(uuid,uuid)') IS NULL
    OR to_regprocedure('private.is_chat_hidden(uuid,uuid)') IS NULL
    OR to_regprocedure('public.is_chat_callable(uuid)') IS NULL
    OR to_regclass('public.blocked_users') IS NULL THEN
    RAISE EXCEPTION 'Preflight failed: required existing account, membership, history, or call authorization RPCs are missing';
  END IF;

  IF NOT (
    SELECT relrowsecurity FROM pg_class WHERE oid = settings_oid
  ) OR NOT (
    SELECT relrowsecurity FROM pg_class WHERE oid = messages_oid
  ) OR NOT (
    SELECT relrowsecurity FROM pg_class WHERE oid = attachments_oid
  ) OR NOT (
    SELECT relrowsecurity FROM pg_class WHERE oid = storage_objects_oid
  ) THEN
    RAISE EXCEPTION 'Preflight failed: RLS must remain enabled on settings, messages, attachments, and storage.objects';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = settings_oid
      AND polname = 'Users manage their own chat settings'
      AND polcmd = '*'
  ) THEN
    RAISE EXCEPTION 'Preflight failed: expected existing per-user chat settings policy is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = messages_oid AND polcmd IN ('r', '*')
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = attachments_oid AND polcmd IN ('r', '*')
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = storage_objects_oid AND polcmd IN ('r', '*')
  ) THEN
    RAISE EXCEPTION 'Preflight failed: expected existing read policies are missing; refusing to create broader replacements';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = messages_oid
      AND tgname = 'pingchat_enforce_message_expiration'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Preflight failed: expiration trigger name already exists';
  END IF;

  SELECT pg_get_constraintdef(oid)
  INTO theme_constraint
  FROM pg_constraint
  WHERE conrelid = settings_oid
    AND conname = 'chat_member_settings_theme_check';
  IF theme_constraint IS NULL
    OR theme_constraint NOT LIKE '%ocean%'
    OR theme_constraint NOT LIKE '%sunset%' THEN
    RAISE EXCEPTION 'Preflight failed: unexpected chat theme constraint; inspect before changing it';
  END IF;

  SELECT count(*) INTO invalid_theme_count
  FROM public.chat_member_settings
  WHERE theme IS NOT NULL
    AND theme NOT IN (
      'default', 'ocean', 'ocean-blue', 'lavender', 'rose-pink', 'mint-green',
      'royal-purple', 'midnight', 'coral', 'peach', 'emerald', 'neon',
      'forest', 'mountains', 'green-valley', 'tropical', 'waterfall',
      'ocean-waves', 'beach', 'rainforest', 'sunrise', 'sunset',
      'golden-hour', 'starry-night', 'aurora', 'cloudy-sky', 'moonlight',
      'blue-sky', 'cream', 'pure-white', 'soft-gray', 'dark-slate',
      'amoled-black'
    );
  IF invalid_theme_count <> 0 THEN
    RAISE EXCEPTION 'Preflight failed: % chat settings use unsupported theme IDs', invalid_theme_count;
  END IF;

  IF EXISTS (
    SELECT 1 FROM storage.buckets b
    WHERE b.id = 'chat-backgrounds'
      AND (
        b.public
        OR COALESCE(b.file_size_limit, 0) < 20971520
        OR NOT COALESCE(
          b.allowed_mime_types @> ARRAY['image/jpeg', 'image/png', 'image/webp']::text[],
          false
        )
      )
  ) THEN
    RAISE EXCEPTION 'Preflight failed: existing chat-backgrounds bucket settings are incompatible; refusing to change them';
  END IF;
END;
$preflight$;

UPDATE public.chat_member_settings
SET theme = 'ocean-blue'
WHERE theme = 'ocean';

ALTER TABLE public.chat_member_settings
  DROP CONSTRAINT chat_member_settings_theme_check;

ALTER TABLE public.chat_member_settings
  ADD CONSTRAINT chat_member_settings_theme_check CHECK (theme IN (
    'default', 'ocean-blue', 'lavender', 'rose-pink', 'mint-green', 'royal-purple',
    'midnight', 'coral', 'peach', 'emerald', 'neon', 'forest', 'mountains',
    'green-valley', 'tropical', 'waterfall', 'ocean-waves', 'beach', 'rainforest',
    'sunrise', 'sunset', 'golden-hour', 'starry-night', 'aurora', 'cloudy-sky',
    'moonlight', 'blue-sky', 'cream', 'pure-white', 'soft-gray', 'dark-slate',
    'amoled-black'
  ));

ALTER TABLE public.chat_member_settings
  ADD COLUMN IF NOT EXISTS background_image_path text,
  ADD COLUMN IF NOT EXISTS background_position_x integer NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS background_position_y integer NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS background_zoom numeric NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS background_overlay_opacity numeric NOT NULL DEFAULT 0.3;

DO $settings_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.chat_member_settings'::regclass
      AND conname = 'chat_member_settings_background_position_x_check'
  ) THEN
    ALTER TABLE public.chat_member_settings
      ADD CONSTRAINT chat_member_settings_background_position_x_check
      CHECK (background_position_x BETWEEN 0 AND 100);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.chat_member_settings'::regclass
      AND conname = 'chat_member_settings_background_position_y_check'
  ) THEN
    ALTER TABLE public.chat_member_settings
      ADD CONSTRAINT chat_member_settings_background_position_y_check
      CHECK (background_position_y BETWEEN 0 AND 100);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.chat_member_settings'::regclass
      AND conname = 'chat_member_settings_background_zoom_check'
  ) THEN
    ALTER TABLE public.chat_member_settings
      ADD CONSTRAINT chat_member_settings_background_zoom_check
      CHECK (background_zoom BETWEEN 0.5 AND 2);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.chat_member_settings'::regclass
      AND conname = 'chat_member_settings_background_fit_check'
  ) THEN
    ALTER TABLE public.chat_member_settings
      ADD CONSTRAINT chat_member_settings_background_fit_check
      CHECK (background_fit IN ('cover', 'contain'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.chat_member_settings'::regclass
      AND conname = 'chat_member_settings_background_overlay_opacity_check'
  ) THEN
    ALTER TABLE public.chat_member_settings
      ADD CONSTRAINT chat_member_settings_background_overlay_opacity_check
      CHECK (background_overlay_opacity BETWEEN 0 AND 0.8);
  END IF;
END;
$settings_constraints$;

GRANT SELECT, INSERT, UPDATE ON public.chat_member_settings TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-backgrounds',
  'chat-backgrounds',
  false,
  20971520,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.chats
  ADD COLUMN IF NOT EXISTS disappearing_after_seconds integer NOT NULL DEFAULT 0;

DO $chat_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.chats'::regclass
      AND conname = 'chats_disappearing_after_seconds_check'
  ) THEN
    ALTER TABLE public.chats
      ADD CONSTRAINT chats_disappearing_after_seconds_check
      CHECK (disappearing_after_seconds IN (0, 3600, 86400, 604800, 7776000));
  END IF;
END;
$chat_constraints$;

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

CREATE OR REPLACE FUNCTION public.set_chat_disappearing(_chat_id uuid, _seconds integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  caller uuid := auth.uid();
  kind public.chat_type;
BEGIN
  IF caller IS NULL
    OR NOT private.is_active_account(caller)
    OR NOT private.is_chat_member(_chat_id, caller) THEN
    RAISE EXCEPTION 'Active chat membership required' USING ERRCODE = '42501';
  END IF;
  IF _seconds NOT IN (0, 3600, 86400, 604800, 7776000) THEN
    RAISE EXCEPTION 'Unsupported disappearing-message duration' USING ERRCODE = '22023';
  END IF;

  SELECT c.type INTO kind
  FROM public.chats c
  WHERE c.id = _chat_id;
  IF kind = 'group' AND NOT private.is_chat_admin(_chat_id, caller) THEN
    RAISE EXCEPTION 'Only group admins can change this setting' USING ERRCODE = '42501';
  END IF;

  UPDATE public.chats
  SET disappearing_after_seconds = _seconds
  WHERE id = _chat_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_chat_disappearing(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_chat_disappearing(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION private.pingchat_enforce_message_expiration()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  ttl integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := clock_timestamp();
    SELECT c.disappearing_after_seconds
    INTO ttl
    FROM public.chats c
    WHERE c.id = NEW.chat_id;
    NEW.expires_at := CASE
      WHEN COALESCE(ttl, 0) > 0
        THEN NEW.created_at + make_interval(secs => ttl)
      ELSE NULL
    END;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.chat_id IS DISTINCT FROM OLD.chat_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Message identity, chat, and creation time are immutable'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
    RAISE EXCEPTION 'Message expiration is database-managed'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.pingchat_enforce_message_expiration()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER pingchat_enforce_message_expiration
  BEFORE INSERT OR UPDATE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION private.pingchat_enforce_message_expiration();

DO $expiration_policies$
DECLARE
  policy_row record;
  existing_using text;
  new_using text;
BEGIN
  FOR policy_row IN
    SELECT p.polname, pg_get_expr(p.polqual, p.polrelid) AS using_expression
    FROM pg_policy p
    WHERE p.polrelid = 'public.messages'::regclass
      AND p.polcmd IN ('r', '*')
  LOOP
    existing_using := COALESCE(policy_row.using_expression, 'true');
    new_using := format(
      '((%s) AND (expires_at IS NULL OR expires_at > now()))',
      existing_using
    );
    EXECUTE format(
      'ALTER POLICY %I ON public.messages USING (%s)',
      policy_row.polname,
      new_using
    );
  END LOOP;

  FOR policy_row IN
    SELECT p.polname, pg_get_expr(p.polqual, p.polrelid) AS using_expression
    FROM pg_policy p
    WHERE p.polrelid = 'public.attachments'::regclass
      AND p.polcmd IN ('r', '*')
  LOOP
    existing_using := COALESCE(policy_row.using_expression, 'true');
    new_using := format(
      '((%s) AND EXISTS (
        SELECT 1 FROM public.messages m
        WHERE m.id = attachments.message_id
          AND (m.expires_at IS NULL OR m.expires_at > now())
          AND m.created_at > COALESCE(
            private.chat_history_cleared_at(m.chat_id, auth.uid()),
            ''-infinity''::timestamptz
          )
      ))',
      existing_using
    );
    EXECUTE format(
      'ALTER POLICY %I ON public.attachments USING (%s)',
      policy_row.polname,
      new_using
    );
  END LOOP;
END;
$expiration_policies$;

CREATE TABLE public.scheduled_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL,
  user_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  call_type text NOT NULL CHECK (call_type IN ('audio', 'video')),
  time_zone text NOT NULL DEFAULT 'UTC'
    CHECK (char_length(btrim(time_zone)) BETWEEN 1 AND 64),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (chat_id, user_id)
    REFERENCES public.chat_members(chat_id, user_id) ON DELETE CASCADE
);

CREATE INDEX scheduled_calls_user_starts_at_idx
  ON public.scheduled_calls (user_id, starts_at);

ALTER TABLE public.scheduled_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.scheduled_calls FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scheduled_calls TO authenticated;

CREATE POLICY "Users manage their own scheduled calls"
  ON public.scheduled_calls
  FOR ALL TO authenticated
  USING (
    user_id = auth.uid()
    AND private.is_active_account(user_id)
    AND private.is_chat_member(chat_id, user_id)
  )
  WITH CHECK (
    user_id = auth.uid()
    AND private.is_active_account(user_id)
    AND private.is_chat_member(chat_id, user_id)
    AND starts_at > now()
  );

CREATE OR REPLACE FUNCTION public.get_scheduled_call_for_member(_scheduled_call_id uuid)
RETURNS TABLE (
  id uuid,
  chat_id uuid,
  starts_at timestamptz,
  call_type text,
  time_zone text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT sc.id, sc.chat_id, sc.starts_at, sc.call_type, sc.time_zone
  FROM public.scheduled_calls sc
  WHERE sc.id = _scheduled_call_id
    AND private.is_active_account(auth.uid())
    AND private.is_chat_member(sc.chat_id, auth.uid())
    AND sc.starts_at + interval '24 hours' > now()
    AND NOT EXISTS (
      SELECT 1
      FROM public.chat_members cm
      JOIN public.blocked_users bu
        ON (bu.blocker_id = auth.uid() AND bu.blocked_id = cm.user_id)
        OR (bu.blocker_id = cm.user_id AND bu.blocked_id = auth.uid())
      WHERE cm.chat_id = sc.chat_id
        AND cm.user_id <> auth.uid()
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_scheduled_call_for_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_scheduled_call_for_member(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_chat_overview()
RETURNS TABLE (
  chat_id uuid,
  chat_type public.chat_type,
  name text,
  avatar_url text,
  last_message_at timestamptz,
  pinned_at timestamptz,
  other_user_id uuid,
  other_display_name text,
  other_avatar_url text,
  other_last_seen timestamptz,
  last_content text,
  last_type public.message_type,
  last_sender_id uuid,
  last_created_at timestamptz,
  last_deleted_at timestamptz,
  unread_count bigint,
  other_user_available boolean
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $$
  WITH my_chats AS (
    SELECT cm.chat_id, cm.pinned_at
    FROM public.chat_members cm
    WHERE cm.user_id = auth.uid()
      AND NOT private.is_chat_hidden(cm.chat_id, auth.uid())
  ),
  last_msg AS (
    SELECT DISTINCT ON (m.chat_id)
      m.chat_id, m.content, m.type, m.sender_id, m.created_at, m.deleted_at
    FROM public.messages m
    JOIN my_chats mc ON mc.chat_id = m.chat_id
    WHERE m.created_at > COALESCE(
      private.chat_history_cleared_at(m.chat_id, auth.uid()),
      '-infinity'::timestamptz
    )
      AND (m.expires_at IS NULL OR m.expires_at > now())
    ORDER BY m.chat_id, m.created_at DESC
  ),
  unread AS (
    SELECT m.chat_id, count(*)::bigint AS cnt
    FROM public.messages m
    JOIN public.chat_members cm
      ON cm.chat_id = m.chat_id AND cm.user_id = auth.uid()
    WHERE m.created_at > GREATEST(
      COALESCE(cm.last_read_at, '-infinity'::timestamptz),
      COALESCE(
        private.chat_history_cleared_at(m.chat_id, auth.uid()),
        '-infinity'::timestamptz
      )
    )
      AND m.deleted_at IS NULL
      AND m.sender_id IS DISTINCT FROM auth.uid()
      AND (m.expires_at IS NULL OR m.expires_at > now())
    GROUP BY m.chat_id
  ),
  peers AS (
    SELECT
      c.id AS chat_id,
      CASE
        WHEN split_part(c.direct_key, ':', 1)::uuid = auth.uid()
          THEN split_part(c.direct_key, ':', 2)::uuid
        ELSE split_part(c.direct_key, ':', 1)::uuid
      END AS peer_id
    FROM public.chats c
    JOIN my_chats mc ON mc.chat_id = c.id
    WHERE c.type = 'direct' AND c.direct_key IS NOT NULL
  )
  SELECT
    c.id, c.type, c.name, c.avatar_url, c.last_message_at, mc.pinned_at,
    peers.peer_id,
    CASE WHEN private.is_active_account(p.id) THEN p.display_name ELSE NULL END,
    CASE WHEN private.is_active_account(p.id) THEN p.avatar_url ELSE NULL END,
    CASE WHEN private.is_active_account(p.id) THEN p.last_seen ELSE NULL END,
    lm.content, lm.type, lm.sender_id, lm.created_at, lm.deleted_at,
    COALESCE(u.cnt, 0)::bigint,
    COALESCE(private.is_active_account(peers.peer_id), false)
  FROM my_chats mc
  JOIN public.chats c ON c.id = mc.chat_id
  LEFT JOIN last_msg lm ON lm.chat_id = c.id
  LEFT JOIN unread u ON u.chat_id = c.id
  LEFT JOIN peers ON peers.chat_id = c.id
  LEFT JOIN public.profiles p
    ON p.id = peers.peer_id AND c.type = 'direct'
  ORDER BY
    mc.pinned_at IS NULL,
    mc.pinned_at DESC NULLS LAST,
    c.last_message_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_chat_overview() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_chat_overview() TO authenticated;

DO $storage_policies$
DECLARE
  policy_row record;
  existing_using text;
  existing_check text;
  new_using text;
  new_check text;
  background_guard text :=
    '(bucket_id <> ''chat-backgrounds'' OR (
      (storage.foldername(name))[1] = auth.uid()::text
      AND private.is_active_account(auth.uid())
    ))';
  media_guard text :=
    '(bucket_id <> ''chat-media'' OR (
      (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$''
      AND private.is_active_account(auth.uid())
      AND private.is_chat_member(
        CASE
          WHEN (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$''
            THEN ((storage.foldername(name))[1])::uuid
          ELSE NULL
        END,
        auth.uid()
      )
      AND EXISTS (
        SELECT 1 FROM public.chat_members cm
        WHERE cm.chat_id = (
          CASE
            WHEN (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$''
              THEN ((storage.foldername(name))[1])::uuid
            ELSE NULL
          END
        )
          AND cm.user_id = auth.uid()
          AND cm.locked_at IS NULL
      )
      AND (
        name LIKE (storage.foldername(name))[1] || ''/group-avatar-%''
        OR EXISTS (
          SELECT 1
          FROM public.attachments a
          JOIN public.messages m ON m.id = a.message_id
          WHERE a.file_path = storage.objects.name
            AND (m.expires_at IS NULL OR m.expires_at > now())
            AND m.created_at > COALESCE(
              private.chat_history_cleared_at(m.chat_id, auth.uid()),
              ''-infinity''::timestamptz
            )
        )
      )
    ))';
BEGIN
  FOR policy_row IN
    SELECT
      p.polname,
      p.polcmd,
      pg_get_expr(p.polqual, p.polrelid) AS using_expression,
      pg_get_expr(p.polwithcheck, p.polrelid) AS check_expression
    FROM pg_policy p
    WHERE p.polrelid = 'storage.objects'::regclass
  LOOP
    existing_using := COALESCE(policy_row.using_expression, 'true');
    existing_check := COALESCE(
      policy_row.check_expression,
      CASE
        WHEN policy_row.polcmd IN ('w', '*') THEN policy_row.using_expression
        ELSE 'true'
      END,
      'true'
    );
    new_using := existing_using;
    new_check := existing_check;

    IF policy_row.polcmd IN ('r', 'w', 'd', '*') THEN
      new_using := format(
        '((%s) AND %s AND %s)',
        existing_using,
        background_guard,
        media_guard
      );
    END IF;
    IF policy_row.polcmd IN ('a', 'w', '*') THEN
      new_check := format(
        '((%s) AND %s)',
        existing_check,
        background_guard
      );
    END IF;

    IF policy_row.polcmd IN ('r', 'w', 'd', '*')
      AND policy_row.polcmd IN ('a', 'w', '*') THEN
      EXECUTE format(
        'ALTER POLICY %I ON storage.objects USING (%s) WITH CHECK (%s)',
        policy_row.polname, new_using, new_check
      );
    ELSIF policy_row.polcmd IN ('r', 'w', 'd', '*') THEN
      EXECUTE format(
        'ALTER POLICY %I ON storage.objects USING (%s)',
        policy_row.polname, new_using
      );
    ELSIF policy_row.polcmd IN ('a', 'w', '*') THEN
      EXECUTE format(
        'ALTER POLICY %I ON storage.objects WITH CHECK (%s)',
        policy_row.polname, new_check
      );
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'storage.objects'::regclass
      AND polname = 'Users manage their own chat backgrounds'
  ) THEN
    CREATE POLICY "Users manage their own chat backgrounds"
      ON storage.objects
      FOR ALL TO authenticated
      USING (
        bucket_id = 'chat-backgrounds'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND private.is_active_account(auth.uid())
      )
      WITH CHECK (
        bucket_id = 'chat-backgrounds'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND private.is_active_account(auth.uid())
      );
  END IF;
END;
$storage_policies$;

DO $postflight$
DECLARE
  settings_oid regclass := to_regclass('public.chat_member_settings');
  messages_oid regclass := to_regclass('public.messages');
  attachments_oid regclass := to_regclass('public.attachments');
  storage_objects_oid regclass := to_regclass('storage.objects');
BEGIN
  IF to_regclass('public.scheduled_calls') IS NULL
    OR to_regprocedure('public.get_scheduled_call_for_member(uuid)') IS NULL
    OR to_regprocedure('public.set_chat_disappearing(uuid,integer)') IS NULL THEN
    RAISE EXCEPTION 'Postflight failed: scheduled-call or disappearing-message schema/RPC is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = settings_oid
      AND conname = 'chat_member_settings_theme_check'
      AND pg_get_constraintdef(oid) LIKE '%amoled-black%'
      AND pg_get_constraintdef(oid) LIKE '%ocean-blue%'
  ) OR EXISTS (
    SELECT 1 FROM public.chat_member_settings
    WHERE theme NOT IN (
      'default', 'ocean-blue', 'lavender', 'rose-pink', 'mint-green',
      'royal-purple', 'midnight', 'coral', 'peach', 'emerald', 'neon',
      'forest', 'mountains', 'green-valley', 'tropical', 'waterfall',
      'ocean-waves', 'beach', 'rainforest', 'sunrise', 'sunset',
      'golden-hour', 'starry-night', 'aurora', 'cloudy-sky', 'moonlight',
      'blue-sky', 'cream', 'pure-white', 'soft-gray', 'dark-slate',
      'amoled-black'
    )
  ) THEN
    RAISE EXCEPTION 'Postflight failed: chat theme constraint or stored theme IDs are invalid';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.chats'::regclass
      AND attname = 'disappearing_after_seconds'
      AND attnum > 0 AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = messages_oid
      AND attname = 'expires_at'
      AND attnum > 0 AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = messages_oid
      AND tgname = 'pingchat_enforce_message_expiration'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Postflight failed: disappearing-message columns or trigger are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = settings_oid
      AND attname = 'background_image_path'
      AND attnum > 0 AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = settings_oid
      AND attname = 'background_position_x'
      AND attnum > 0 AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = settings_oid
      AND attname = 'background_position_y'
      AND attnum > 0 AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = settings_oid
      AND attname = 'background_zoom'
      AND attnum > 0 AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = settings_oid
      AND attname = 'background_fit'
      AND attnum > 0 AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = settings_oid
      AND attname = 'background_overlay_opacity'
      AND attnum > 0 AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'Postflight failed: one or more chat theme settings columns are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = settings_oid
      AND conname = 'chat_member_settings_background_position_x_check'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = settings_oid
      AND conname = 'chat_member_settings_background_position_y_check'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = settings_oid
      AND conname = 'chat_member_settings_background_zoom_check'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = settings_oid
      AND conname = 'chat_member_settings_background_fit_check'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = settings_oid
      AND conname = 'chat_member_settings_background_overlay_opacity_check'
  ) THEN
    RAISE EXCEPTION 'Postflight failed: one or more chat theme bounds constraints are missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policy p
    WHERE p.polrelid = messages_oid AND p.polcmd IN ('r', '*')
      AND COALESCE(pg_get_expr(p.polqual, p.polrelid), '') NOT LIKE '%expires_at%'
  ) OR EXISTS (
    SELECT 1 FROM pg_policy p
    WHERE p.polrelid = attachments_oid AND p.polcmd IN ('r', '*')
      AND COALESCE(pg_get_expr(p.polqual, p.polrelid), '') NOT LIKE '%expires_at%'
  ) THEN
    RAISE EXCEPTION 'Postflight failed: a message or attachment read policy lacks expiry filtering';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = storage_objects_oid
      AND polname = 'Users manage their own chat backgrounds'
  ) OR EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'chat-backgrounds' AND public
  ) THEN
    RAISE EXCEPTION 'Postflight failed: private chat background storage policy/bucket is missing or public';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policy p
    WHERE p.polrelid = storage_objects_oid AND p.polcmd IN ('r', '*')
      AND p.polname <> 'Users manage their own chat backgrounds'
      AND (
        COALESCE(pg_get_expr(p.polqual, p.polrelid), '') NOT LIKE '%chat-media%'
        OR COALESCE(pg_get_expr(p.polqual, p.polrelid), '') NOT LIKE '%chat-backgrounds%'
      )
  ) THEN
    RAISE EXCEPTION 'Postflight failed: an existing storage read policy was not constrained for these feature buckets';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = to_regclass('public.scheduled_calls')
      AND polname = 'Users manage their own scheduled calls'
      AND polcmd = '*'
  ) OR NOT (
    SELECT relrowsecurity
    FROM pg_class
    WHERE oid = to_regclass('public.scheduled_calls')
  ) OR NOT has_table_privilege('authenticated', 'public.scheduled_calls', 'SELECT')
    OR NOT has_table_privilege('authenticated', 'public.scheduled_calls', 'INSERT')
    OR NOT has_table_privilege('authenticated', 'public.scheduled_calls', 'UPDATE')
    OR NOT has_table_privilege('authenticated', 'public.scheduled_calls', 'DELETE')
    OR NOT has_function_privilege(
      'authenticated',
      'public.get_scheduled_call_for_member(uuid)',
      'EXECUTE'
    ) THEN
    RAISE EXCEPTION 'Postflight failed: scheduled-call RLS policy or update grant is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = settings_oid
      AND polname = 'Users manage their own chat settings'
      AND polcmd = '*'
  ) OR NOT has_table_privilege('authenticated', 'public.chat_member_settings', 'UPDATE') THEN
    RAISE EXCEPTION 'Postflight failed: existing per-user chat settings access was not preserved';
  END IF;

  IF NOT has_function_privilege(
    'authenticated',
    'public.set_chat_disappearing(uuid,integer)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Postflight failed: authenticated users cannot set disappearing-message duration';
  END IF;

  IF position('expires_at' IN pg_get_functiondef('public.get_chat_overview()'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'Postflight failed: chat overview still includes expired messages';
  END IF;
END;
$postflight$;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
VALUES (
  '20261224203000',
  'chat_themes_disappearing_scheduled_calls',
  ARRAY['Applied using the consolidated forward migration in the PingChat repository']::text[]
);

COMMIT;
