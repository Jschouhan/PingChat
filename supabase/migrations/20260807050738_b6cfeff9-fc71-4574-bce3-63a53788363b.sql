-- Storage RLS: avatars (folder = user id)
CREATE POLICY "Signed-in users can view avatars"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars');
CREATE POLICY "Users can upload their own avatar"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can replace their own avatar"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can remove their own avatar"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Storage RLS: chat-media (first folder segment = chat id)
CREATE POLICY "Chat members can view chat media"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'chat-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_chat_member((storage.foldername(name))[1]::uuid, auth.uid())
  );
CREATE POLICY "Chat members can upload chat media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'chat-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_chat_member((storage.foldername(name))[1]::uuid, auth.uid())
  );

-- Sidebar overview: chats + peer profile + last message + unread count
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
  unread_count bigint
)
LANGUAGE sql STABLE SET search_path = public AS $$
  WITH my_chats AS (
    SELECT cm.chat_id, cm.pinned_at
    FROM public.chat_members cm
    WHERE cm.user_id = auth.uid()
  ),
  last_msg AS (
    SELECT DISTINCT ON (m.chat_id)
      m.chat_id, m.content, m.type, m.sender_id, m.created_at, m.deleted_at
    FROM public.messages m
    WHERE m.chat_id IN (SELECT chat_id FROM my_chats)
    ORDER BY m.chat_id, m.created_at DESC
  ),
  unread AS (
    SELECT m.chat_id, count(*)::bigint AS cnt
    FROM public.messages m
    JOIN public.chat_members cm ON cm.chat_id = m.chat_id AND cm.user_id = auth.uid()
    WHERE m.created_at > cm.last_read_at
      AND m.deleted_at IS NULL
      AND m.sender_id IS DISTINCT FROM auth.uid()
    GROUP BY m.chat_id
  ),
  others AS (
    SELECT cm.chat_id, p.id, p.display_name, p.avatar_url, p.last_seen
    FROM public.chat_members cm
    JOIN public.profiles p ON p.id = cm.user_id
    WHERE cm.user_id <> auth.uid()
  )
  SELECT
    c.id, c.type, c.name, c.avatar_url, c.last_message_at, mc.pinned_at,
    o.id, o.display_name, o.avatar_url, o.last_seen,
    lm.content, lm.type, lm.sender_id, lm.created_at, lm.deleted_at,
    coalesce(u.cnt, 0)::bigint
  FROM my_chats mc
  JOIN public.chats c ON c.id = mc.chat_id
  LEFT JOIN last_msg lm ON lm.chat_id = c.id
  LEFT JOIN unread u ON u.chat_id = c.id
  LEFT JOIN others o ON o.chat_id = c.id AND c.type = 'direct'
  ORDER BY mc.pinned_at IS NULL, mc.pinned_at DESC NULLS LAST, c.last_message_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_chat_overview() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_chat_overview() FROM public, anon;