
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated, anon, service_role;

-- 1. Membership helpers move out of the exposed API schema.
CREATE OR REPLACE FUNCTION private.is_chat_member(_chat_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.chat_members WHERE chat_id = _chat_id AND user_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION private.is_chat_admin(_chat_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.chat_members WHERE chat_id = _chat_id AND user_id = _user_id AND role = 'admin')
$$;

GRANT EXECUTE ON FUNCTION private.is_chat_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_chat_admin(uuid, uuid) TO authenticated;

-- Recreate every policy that referenced the public helpers.
DROP POLICY IF EXISTS "Members can view their chats" ON public.chats;
CREATE POLICY "Members can view their chats" ON public.chats FOR SELECT TO authenticated
USING (private.is_chat_member(id, auth.uid()) OR created_by = auth.uid());

DROP POLICY IF EXISTS "Group admins can update chats" ON public.chats;
CREATE POLICY "Group admins can update chats" ON public.chats FOR UPDATE TO authenticated
USING (private.is_chat_admin(id, auth.uid()));

DROP POLICY IF EXISTS "Group admins can delete chats" ON public.chats;
CREATE POLICY "Group admins can delete chats" ON public.chats FOR DELETE TO authenticated
USING (private.is_chat_admin(id, auth.uid()));

DROP POLICY IF EXISTS "Members can view chat members" ON public.chat_members;
CREATE POLICY "Members can view chat members" ON public.chat_members FOR SELECT TO authenticated
USING (private.is_chat_member(chat_id, auth.uid()) OR user_id = auth.uid());

DROP POLICY IF EXISTS "Users can add themselves or admins can add members" ON public.chat_members;
CREATE POLICY "Users can add themselves or admins can add members" ON public.chat_members FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() OR private.is_chat_admin(chat_id, auth.uid()));

DROP POLICY IF EXISTS "Users update own membership or admins update any" ON public.chat_members;
CREATE POLICY "Users update own membership or admins update any" ON public.chat_members FOR UPDATE TO authenticated
USING (user_id = auth.uid() OR private.is_chat_admin(chat_id, auth.uid()));

DROP POLICY IF EXISTS "Users can leave or admins can remove members" ON public.chat_members;
CREATE POLICY "Users can leave or admins can remove members" ON public.chat_members FOR DELETE TO authenticated
USING (user_id = auth.uid() OR private.is_chat_admin(chat_id, auth.uid()));

DROP POLICY IF EXISTS "Members can view messages" ON public.messages;
CREATE POLICY "Members can view messages" ON public.messages FOR SELECT TO authenticated
USING (private.is_chat_member(chat_id, auth.uid()));

DROP POLICY IF EXISTS "Members can send messages" ON public.messages;
CREATE POLICY "Members can send messages" ON public.messages FOR INSERT TO authenticated
WITH CHECK (sender_id = auth.uid() AND private.is_chat_member(chat_id, auth.uid()));

DROP POLICY IF EXISTS "Members can view attachments" ON public.attachments;
CREATE POLICY "Members can view attachments" ON public.attachments FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = attachments.message_id AND private.is_chat_member(m.chat_id, auth.uid())));

DROP POLICY IF EXISTS "Senders can add attachments" ON public.attachments;
CREATE POLICY "Senders can add attachments" ON public.attachments FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = attachments.message_id AND m.sender_id = auth.uid() AND private.is_chat_member(m.chat_id, auth.uid())));

DROP POLICY IF EXISTS "Members can view reactions" ON public.reactions;
CREATE POLICY "Members can view reactions" ON public.reactions FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = reactions.message_id AND private.is_chat_member(m.chat_id, auth.uid())));

DROP POLICY IF EXISTS "Members can add their reactions" ON public.reactions;
CREATE POLICY "Members can add their reactions" ON public.reactions FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.messages m WHERE m.id = reactions.message_id AND private.is_chat_member(m.chat_id, auth.uid())));

DROP POLICY IF EXISTS "Members can view receipts" ON public.message_receipts;
CREATE POLICY "Members can view receipts" ON public.message_receipts FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_receipts.message_id AND private.is_chat_member(m.chat_id, auth.uid())));

DROP POLICY IF EXISTS "Users can record their own receipts" ON public.message_receipts;
CREATE POLICY "Users can record their own receipts" ON public.message_receipts FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_receipts.message_id AND private.is_chat_member(m.chat_id, auth.uid())));

DROP POLICY IF EXISTS "Chat members can upload chat media" ON storage.objects;
CREATE POLICY "Chat members can upload chat media" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'chat-media' AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' AND private.is_chat_member(((storage.foldername(name))[1])::uuid, auth.uid()));

DROP POLICY IF EXISTS "Chat members can view chat media" ON storage.objects;
CREATE POLICY "Chat members can view chat media" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'chat-media' AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' AND private.is_chat_member(((storage.foldername(name))[1])::uuid, auth.uid()));

-- 2. Notifications: only for yourself or people you share a chat with.
DROP POLICY IF EXISTS "Signed-in users can create notifications" ON public.notifications;
CREATE POLICY "Notify yourself or chat members" ON public.notifications FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  OR (
    chat_id IS NOT NULL
    AND private.is_chat_member(chat_id, auth.uid())
    AND private.is_chat_member(chat_id, user_id)
  )
);

-- 3. Availability checks: definer logic lives in private, public wrappers are invoker.
CREATE OR REPLACE FUNCTION private.is_username_available(_username text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = lower(btrim(_username)))
$$;

CREATE OR REPLACE FUNCTION private.is_phone_available(_phone text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles WHERE phone = btrim(_phone))
$$;

CREATE OR REPLACE FUNCTION private.my_phone()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT phone FROM public.profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION private.find_profile_by_phone(_phone text)
RETURNS TABLE(id uuid, username text, display_name text, avatar_url text, bio text, last_seen timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.id, p.username, p.display_name, p.avatar_url, p.bio, p.last_seen
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.phone IS NOT NULL
    AND regexp_replace(p.phone, '[^0-9]', '', 'g') = regexp_replace(btrim(_phone), '[^0-9]', '', 'g')
    AND length(regexp_replace(btrim(_phone), '[^0-9]', '', 'g')) >= 6
    AND p.id <> auth.uid()
  LIMIT 5
$$;

GRANT EXECUTE ON FUNCTION private.is_username_available(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_phone_available(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.my_phone() TO authenticated;
GRANT EXECUTE ON FUNCTION private.find_profile_by_phone(text) TO authenticated;

DROP FUNCTION IF EXISTS public.is_username_available(text);
CREATE FUNCTION public.is_username_available(_username text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO 'public' AS $$
  SELECT private.is_username_available(_username)
$$;

DROP FUNCTION IF EXISTS public.is_phone_available(text);
CREATE FUNCTION public.is_phone_available(_phone text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO 'public' AS $$
  SELECT private.is_phone_available(_phone)
$$;

CREATE OR REPLACE FUNCTION public.my_phone()
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO 'public' AS $$
  SELECT private.my_phone()
$$;

CREATE OR REPLACE FUNCTION public.find_profile_by_phone(_phone text)
RETURNS TABLE(id uuid, username text, display_name text, avatar_url text, bio text, last_seen timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO 'public' AS $$
  SELECT * FROM private.find_profile_by_phone(_phone)
$$;

GRANT EXECUTE ON FUNCTION public.is_username_available(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_phone_available(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_phone() TO authenticated;
GRANT EXECUTE ON FUNCTION public.find_profile_by_phone(text) TO authenticated;

-- 4. Trigger helper also leaves the exposed schema.
CREATE OR REPLACE FUNCTION private.bump_chat_last_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE public.chats SET last_message_at = NEW.created_at WHERE id = NEW.chat_id;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS messages_bump_chat ON public.messages;
CREATE TRIGGER messages_bump_chat AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION private.bump_chat_last_message();

DROP FUNCTION IF EXISTS public.bump_chat_last_message();
DROP FUNCTION IF EXISTS public.is_chat_member(uuid, uuid);
DROP FUNCTION IF EXISTS public.is_chat_admin(uuid, uuid);

-- 5. Phone numbers are no longer readable through general profile reads.
REVOKE SELECT ON public.profiles FROM authenticated, anon;
GRANT SELECT (id, username, display_name, avatar_url, bio, last_seen, created_at, updated_at) ON public.profiles TO authenticated;
GRANT INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

-- 6. Call signalling is restricted to chat members (private realtime channels).
DROP POLICY IF EXISTS "Members can use their call channel" ON realtime.messages;
CREATE POLICY "Members can use their call channel" ON realtime.messages FOR ALL TO authenticated
USING (
  realtime.topic() LIKE 'call:%'
  AND private.is_chat_member(NULLIF(substring(realtime.topic() FROM 6), '')::uuid, auth.uid())
)
WITH CHECK (
  realtime.topic() LIKE 'call:%'
  AND private.is_chat_member(NULLIF(substring(realtime.topic() FROM 6), '')::uuid, auth.uid())
);
