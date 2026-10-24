CREATE OR REPLACE FUNCTION public.create_direct_chat(_other_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

  SELECT id INTO _chat_id
  FROM public.chats
  WHERE direct_key = _key
  ORDER BY created_at
  LIMIT 1
  FOR UPDATE;

  IF _chat_id IS NULL THEN
    INSERT INTO public.chats (type, direct_key, created_by)
    VALUES ('direct', _key, _caller)
    RETURNING id INTO _chat_id;
  END IF;

  INSERT INTO public.chat_members (chat_id, user_id, role)
  VALUES
    (_chat_id, _caller, 'admin'),
    (_chat_id, _other_user_id, 'admin')
  ON CONFLICT (chat_id, user_id) DO NOTHING;

  RETURN _chat_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_direct_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_direct_chat(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_group_chat(_name text, _member_ids uuid[])
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller uuid := auth.uid();
  _chat_id uuid;
  _clean_name text := btrim(_name);
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF _clean_name IS NULL OR char_length(_clean_name) = 0 OR char_length(_clean_name) > 60 THEN
    RAISE EXCEPTION 'Group name must be between 1 and 60 characters';
  END IF;
  IF coalesce(array_length(_member_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Choose at least one member';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(_member_ids) member_id
    WHERE member_id IS NULL
       OR member_id = _caller
       OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = member_id)
  ) THEN
    RAISE EXCEPTION 'One or more selected users are invalid';
  END IF;

  INSERT INTO public.chats (type, name, created_by)
  VALUES ('group', _clean_name, _caller)
  RETURNING id INTO _chat_id;

  INSERT INTO public.chat_members (chat_id, user_id, role)
  VALUES (_chat_id, _caller, 'admin');

  INSERT INTO public.chat_members (chat_id, user_id, role)
  SELECT _chat_id, member_id, 'member'::public.group_role
  FROM (SELECT DISTINCT unnest(_member_ids) AS member_id) members;

  RETURN _chat_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_group_chat(text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_group_chat(text, uuid[]) TO authenticated, service_role;