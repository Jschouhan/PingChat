-- Phone numbers are only exposed through the authenticated user's my_phone()
-- function and the controlled find_profile_by_phone() lookup.
REVOKE SELECT (phone) ON public.profiles FROM authenticated;
