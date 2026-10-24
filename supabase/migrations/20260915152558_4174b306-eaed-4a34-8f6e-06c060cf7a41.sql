ALTER TABLE public.chat_members
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS locked_at timestamptz;

CREATE TABLE public.call_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  caller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  call_type text NOT NULL CHECK (call_type IN ('audio', 'video')),
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('ringing', 'answered', 'completed', 'missed', 'declined', 'failed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX call_history_chat_created_idx ON public.call_history(chat_id, created_at DESC);
CREATE INDEX call_history_caller_created_idx ON public.call_history(caller_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.call_history TO authenticated;
GRANT ALL ON public.call_history TO service_role;

ALTER TABLE public.call_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view call history"
  ON public.call_history FOR SELECT TO authenticated
  USING (private.is_chat_member(chat_id, auth.uid()));

CREATE POLICY "Members can record calls they start"
  ON public.call_history FOR INSERT TO authenticated
  WITH CHECK (caller_id = auth.uid() AND private.is_chat_member(chat_id, auth.uid()));

CREATE POLICY "Call starters can update their call history"
  ON public.call_history FOR UPDATE TO authenticated
  USING (caller_id = auth.uid() AND private.is_chat_member(chat_id, auth.uid()))
  WITH CHECK (caller_id = auth.uid() AND private.is_chat_member(chat_id, auth.uid()));

ALTER PUBLICATION supabase_realtime ADD TABLE public.call_history;