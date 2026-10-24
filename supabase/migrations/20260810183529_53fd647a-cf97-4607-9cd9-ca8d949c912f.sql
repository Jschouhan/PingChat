CREATE POLICY "Participants can find their direct chats"
ON public.chats
FOR SELECT
TO authenticated
USING (
  type = 'direct'::public.chat_type
  AND auth.uid()::text = ANY (string_to_array(direct_key, ':'))
);

CREATE OR REPLACE FUNCTION public.create_direct_chat(_other_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $function$
DECLARE
  _caller uuid := auth.uid();
  _key text;
  _chat_id uuid;
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF _other_user_id IS NULL OR _other_user_id = _caller THEN
    RAISE EXCEPTION 'Choose another user';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _other_user_id) THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  _key := LEAST(_caller::text, _other_user_id::text) || ':' || GREATEST(_caller::text, _other_user_id::text);

  INSERT INTO public.chats (type, direct_key, created_by)
  VALUES ('direct', _key, _caller)
  ON CONFLICT (direct_key) DO NOTHING;

  SELECT id INTO _chat_id
  FROM public.chats
  WHERE direct_key = _key
  LIMIT 1;

  IF _chat_id IS NULL THEN
    RAISE EXCEPTION 'Chat could not be created';
  END IF;

  INSERT INTO public.chat_members (chat_id, user_id, role)
  VALUES (_chat_id, _caller, 'admin')
  ON CONFLICT (chat_id, user_id) DO NOTHING;

  INSERT INTO public.chat_members (chat_id, user_id, role)
  VALUES (_chat_id, _other_user_id, 'admin')
  ON CONFLICT (chat_id, user_id) DO NOTHING;

  RETURN _chat_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_direct_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_direct_chat(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';