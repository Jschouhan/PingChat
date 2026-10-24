REVOKE EXECUTE ON FUNCTION public.is_chat_member(uuid, uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_chat_admin(uuid, uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.bump_chat_last_message() FROM public, anon, authenticated;