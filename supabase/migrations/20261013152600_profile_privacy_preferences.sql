-- Private, per-user profile visibility preferences.
CREATE TABLE public.privacy_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  online_status_visible boolean NOT NULL DEFAULT true,
  last_seen_visible boolean NOT NULL DEFAULT true,
  profile_photo_visibility text NOT NULL DEFAULT 'everyone'
    CHECK (profile_photo_visibility IN ('everyone', 'contacts', 'nobody')),
  read_receipts_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.privacy_preferences ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.privacy_preferences TO authenticated;
GRANT ALL ON public.privacy_preferences TO service_role;

CREATE POLICY "Users can view their own privacy preferences"
  ON public.privacy_preferences FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can create their own privacy preferences"
  ON public.privacy_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own privacy preferences"
  ON public.privacy_preferences FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TRIGGER privacy_preferences_touch
  BEFORE UPDATE ON public.privacy_preferences
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
