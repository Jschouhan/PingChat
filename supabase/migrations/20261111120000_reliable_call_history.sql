ALTER TABLE public.call_history
  ADD COLUMN IF NOT EXISTS call_id uuid,
  ADD COLUMN IF NOT EXISTS receiver_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS connected_at timestamptz;

UPDATE public.call_history
SET call_id = id
WHERE call_id IS NULL;

ALTER TABLE public.call_history
  ALTER COLUMN call_id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN call_id SET NOT NULL;

ALTER TABLE public.call_history
  DROP CONSTRAINT IF EXISTS call_history_call_id_key,
  ADD CONSTRAINT call_history_call_id_key UNIQUE (call_id);

ALTER TABLE public.call_history
  DROP CONSTRAINT IF EXISTS call_history_status_check,
  ADD CONSTRAINT call_history_status_check
    CHECK (status IN ('ringing', 'answered', 'completed', 'missed', 'declined', 'rejected', 'cancelled', 'failed'));

CREATE INDEX IF NOT EXISTS call_history_call_id_idx ON public.call_history(call_id);
CREATE INDEX IF NOT EXISTS call_history_receiver_created_idx
  ON public.call_history(receiver_id, created_at DESC);

DROP POLICY IF EXISTS "Call starters can update their call history" ON public.call_history;
CREATE POLICY "Call participants can update their call history"
  ON public.call_history FOR UPDATE TO authenticated
  USING (
    private.is_chat_member(chat_id, auth.uid())
    AND (caller_id = auth.uid() OR receiver_id = auth.uid())
  )
  WITH CHECK (
    private.is_chat_member(chat_id, auth.uid())
    AND (caller_id = auth.uid() OR receiver_id = auth.uid())
  );

NOTIFY pgrst, 'reload schema';
